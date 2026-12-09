/*
 * sa818 - configure and query a NiceRF SA818 radio module over its serial port.
 *
 * The module talks AT commands at 9600 8N1. Commands end with CR LF and every
 * command gets a one-line response. Channel settings (the "group") can be read
 * back on firmware that supports AT+DMOREADGROUP; volume, filter and tail tone
 * settings are write-only.
 *
 * Error handling: functions return 0 on success. On failure they return a
 * positive errno value when the caller needs to know the reason (e.g.
 * ETIMEDOUT or ENOTSUP from the module transactions), otherwise -1. Errors are
 * printed (to stderr) where they are detected; main() turns any failure into
 * EXIT_FAILURE.
 */

#define _DEFAULT_SOURCE

#include <errno.h>
#include <fcntl.h>
#include <getopt.h>
#include <poll.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/file.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

#define DEFAULT_DEVICE "/dev/ttyUSB0"
#define DEFAULT_TIMEOUT_MS 1000
#define LINE_MAX_LEN 256

#define ARRAY_SIZE(a) ((int) (sizeof(a) / sizeof((a)[0])))

static const char *prog = "sa818";
static int verbose;
static int dry_run;
static int timeout_ms = DEFAULT_TIMEOUT_MS;

/* The 38 CTCSS tones in module code order (code 1 = 67.0 Hz), in 0.1 Hz. */
static const int ctcss_tones[] = {
  670, 719, 744, 770, 797, 825, 854, 885, 915, 948,
  974, 1000, 1035, 1072, 1109, 1148, 1188, 1230, 1273, 1318,
  1365, 1413, 1462, 1514, 1567, 1622, 1679, 1738, 1799, 1862,
  1928, 2035, 2107, 2181, 2257, 2336, 2418, 2503,
};

/*
 * The 83 DCS codes the module supports (octal), from the code table in the
 * SA818S manual ("166 CDCSS": 83 codes, normal and inverted). The module
 * takes them as nnnN or nnnI.
 */
static const char *const dcs_codes[] = {
  "023", "025", "026", "031", "032", "043", "047", "051", "054", "065",
  "071", "072", "073", "074", "114", "115", "116", "125", "131", "132",
  "134", "143", "152", "155", "156", "162", "165", "172", "174", "205",
  "223", "226", "243", "244", "245", "251", "261", "263", "265", "271",
  "306", "311", "315", "331", "343", "346", "351", "364", "365", "371",
  "411", "412", "413", "423", "431", "432", "445", "464", "465", "466",
  "503", "506", "516", "532", "546", "565", "606", "612", "624", "627",
  "631", "632", "654", "662", "664", "703", "712", "723", "731", "732",
  "734", "743", "754",
};

static const struct {
  long rate;
  speed_t speed;
} bauds[] = {
  { 1200, B1200 },
  { 2400, B2400 },
  { 4800, B4800 },
  { 9600, B9600 },
  { 19200, B19200 },
  { 38400, B38400 },
  { 57600, B57600 },
  { 115200, B115200 },
};

/* Channel settings, as used by AT+DMOSETGROUP and AT+DMOREADGROUP. */
struct group {
  int bandwidth;   /* 0 = 12.5 kHz, 1 = 25 kHz */
  long tx;         /* in 100 Hz */
  long rx;         /* in 100 Hz */
  char tx_tone[5]; /* module code: "0000", "0001".."0038", "023N", "023I" */
  int squelch;     /* 0..8 */
  char rx_tone[5];
};

/* Channel setting keys, in the order of the module's group fields. */
enum key {
  KEY_BANDWIDTH,
  KEY_TX,
  KEY_RX,
  KEY_TX_TONE,
  KEY_SQUELCH,
  KEY_RX_TONE,
  KEY_COUNT,
};

static const char *const key_names[KEY_COUNT] = {
  "bandwidth", "tx", "rx", "tx-tone", "squelch", "rx-tone",
};

#define HAVE(key) (1 << (key))
#define HAVE_ALL ((1 << KEY_COUNT) - 1)

/* A command's arguments, checked before the module is contacted. */
struct request {
  enum key key;       /* get KEY */
  int have_key;
  struct group group; /* set */
  int have;           /* set: HAVE() bits of the keys given */
  int volume;
  int filter[3];      /* emphasis, high-pass, low-pass; 1 = on */
  int tail;
  const char *raw;
};

__attribute__((format(printf, 1, 2)))
static int error(const char *fmt, ...)
{
  va_list ap;

  fprintf(stderr, "%s: ", prog);
  va_start(ap, fmt);
  vfprintf(stderr, fmt, ap);
  va_end(ap);
  fputc('\n', stderr);
  return -1;
}

static void usage(FILE *f)
{
  fprintf(f,
    "Usage: %s [options] <command> [arguments]\n"
    "\n"
    "Options:\n"
    "  -d, --device DEV    serial device (default " DEFAULT_DEVICE ")\n"
    "  -b, --baud RATE     baud rate (default 9600, the only rate the SA818 supports)\n"
    "  -t, --timeout MS    response timeout in milliseconds (default %d)\n"
    "  -v, --verbose       print the serial traffic to stderr\n"
    "  -n, --dry-run       print the AT commands instead of sending them; only\n"
    "                      for commands that don't need a response from the module\n"
    "  -C, --no-connect    don't send AT+DMOCONNECT before the command\n"
    "  -h, --help          show this help\n"
    "\n"
    "Commands:\n"
    "  connect                  send AT+DMOCONNECT and check the response\n"
    "  info                     print version, RSSI and channel settings\n"
    "  version                  print the firmware version\n"
    "  rssi                     print the received signal strength (0-255)\n"
    "  get [KEY]                print the channel settings, or one of them\n"
    "  set KEY=VALUE...         change channel settings; keys not given keep\n"
    "                           their current value (needs AT+DMOREADGROUP\n"
    "                           unless all six are given)\n"
    "  volume 1-8               set the audio output volume\n"
    "  filter EMPH HIGH LOW     enable (on) or bypass (off) pre/de-emphasis,\n"
    "                           the high-pass and the low-pass filter\n"
    "  tail on|off              enable or disable the tail tone\n"
    "  raw COMMAND              send COMMAND and print the response line\n"
    "  tones                    list the CTCSS and DCS tones\n"
    "\n"
    "Channel settings (keys for get/set):\n"
    "  bandwidth   12.5 or 25 (kHz)\n"
    "  tx, rx      frequency in MHz, e.g. 145.5000\n"
    "  freq        set only: sets both tx and rx\n"
    "  tx-tone,    none, a CTCSS tone in Hz (e.g. 88.5), a CTCSS code (0001-0038)\n"
    "  rx-tone     or a DCS code (e.g. 023N, 023I); see the tones command\n"
    "  tone        set only: sets both tx-tone and rx-tone\n"
    "  squelch     0-8 (0 = open)\n"
    "\n"
    "Volume, filter and tail settings can't be read back from the module.\n",
    prog, DEFAULT_TIMEOUT_MS);
}

/* --- value parsing and formatting --- */

/* Parse a decimal integer in [min, max]; only digits, no sign or spaces. */
static int parse_int(const char *s, int min, int max, int *out)
{
  long v = 0;

  if (*s == '\0')
  {
    return -1;
  }
  for (; *s != '\0'; s++)
  {
    if (*s < '0' || *s > '9')
    {
      return -1;
    }
    v = v * 10 + (*s - '0');
    if (v > max)
    {
      return -1;
    }
  }
  if (v < min)
  {
    return -1;
  }
  *out = (int) v;
  return 0;
}

/*
 * Parse an unsigned decimal number with at most int_max integer digits and
 * at most frac_max decimals, scaled by 10^frac_max. "88.5" with frac_max 1
 * gives 885.
 */
static int parse_fixed(const char *s, int int_max, int frac_max, long *out)
{
  long v = 0;
  int int_digits = 0, frac_digits = 0;

  for (; *s >= '0' && *s <= '9'; s++)
  {
    if (++int_digits > int_max)
    {
      return -1;
    }
    v = v * 10 + (*s - '0');
  }
  if (int_digits == 0)
  {
    return -1;
  }
  if (*s == '.')
  {
    for (s++; *s >= '0' && *s <= '9'; s++)
    {
      if (++frac_digits > frac_max)
      {
        return -1;
      }
      v = v * 10 + (*s - '0');
    }
  }
  if (*s != '\0')
  {
    return -1;
  }
  for (; frac_digits < frac_max; frac_digits++)
  {
    v *= 10;
  }
  *out = v;
  return 0;
}

static int parse_on_off(const char *s, int *out)
{
  if (strcasecmp(s, "on") == 0 || strcmp(s, "1") == 0)
  {
    *out = 1;
    return 0;
  }
  if (strcasecmp(s, "off") == 0 || strcmp(s, "0") == 0)
  {
    *out = 0;
    return 0;
  }
  return -1;
}

/* 0 = 12.5 kHz, 1 = 25 kHz */
static int parse_bandwidth(const char *s, int *out)
{
  if (strcmp(s, "12.5") == 0 || strcasecmp(s, "narrow") == 0)
  {
    *out = 0;
    return 0;
  }
  if (strcmp(s, "25") == 0 || strcasecmp(s, "wide") == 0)
  {
    *out = 1;
    return 0;
  }
  return -1;
}

/* Parse "MHz[.fraction]" with up to 4 decimals into units of 100 Hz. */
static int parse_freq(const char *s, long *out)
{
  return parse_fixed(s, 3, 4, out);
}

static void format_freq(long f, char *buf, size_t size)
{
  snprintf(buf, size, "%ld.%04ld", f / 10000, f % 10000);
}

/* Parse a tone given by the user into the module's 4 character code. */
static int parse_tone(const char *s, char out[5])
{
  size_t len = strlen(s);
  long tenths;

  if (strcasecmp(s, "none") == 0 || strcasecmp(s, "off") == 0 || strcmp(s, "0") == 0)
  {
    strcpy(out, "0000");
    return 0;
  }

  /* CTCSS code: 0000-0038 */
  if (len == 4 && strspn(s, "0123456789") == 4)
  {
    if (atoi(s) > ARRAY_SIZE(ctcss_tones))
    {
      return -1;
    }
    memcpy(out, s, 5);
    return 0;
  }

  /* DCS code: [D]nnnN or [D]nnnI */
  if (len == 5 && (s[0] == 'D' || s[0] == 'd'))
  {
    s++;
    len--;
  }
  if (len == 4 && strchr("NnIi", s[3]) != NULL)
  {
    for (int i = 0; i < ARRAY_SIZE(dcs_codes); i++)
    {
      if (strncmp(s, dcs_codes[i], 3) == 0)
      {
        snprintf(out, 5, "%s%c", dcs_codes[i], s[3] == 'n' || s[3] == 'N' ? 'N' : 'I');
        return 0;
      }
    }
    return -1;
  }

  /* CTCSS frequency in Hz, e.g. 67, 67.0 or 88.5 */
  if (parse_fixed(s, 3, 1, &tenths) == 0)
  {
    for (int i = 0; i < ARRAY_SIZE(ctcss_tones); i++)
    {
      if (ctcss_tones[i] == tenths)
      {
        snprintf(out, 5, "%04d", i + 1);
        return 0;
      }
    }
  }

  return -1;
}

static void format_tone(const char *code, char *buf, size_t size)
{
  int n;

  if (strcmp(code, "0000") == 0)
  {
    snprintf(buf, size, "none");
  }
  else if (strspn(code, "0123456789") == 4 && (n = atoi(code)) <= ARRAY_SIZE(ctcss_tones))
  {
    snprintf(buf, size, "%d.%d", ctcss_tones[n - 1] / 10, ctcss_tones[n - 1] % 10);
  }
  else
  {
    snprintf(buf, size, "%s", code);
  }
}

static void format_group_value(const struct group *g, enum key key, char *buf, size_t size)
{
  switch (key)
  {
  case KEY_BANDWIDTH:
    snprintf(buf, size, "%s", g->bandwidth ? "25" : "12.5");
    break;
  case KEY_TX:
    format_freq(g->tx, buf, size);
    break;
  case KEY_RX:
    format_freq(g->rx, buf, size);
    break;
  case KEY_TX_TONE:
    format_tone(g->tx_tone, buf, size);
    break;
  case KEY_SQUELCH:
    snprintf(buf, size, "%d", g->squelch);
    break;
  case KEY_RX_TONE:
  case KEY_COUNT:
    format_tone(g->rx_tone, buf, size);
    break;
  }
}

static void print_group(const struct group *g)
{
  char value[32];

  for (int i = 0; i < KEY_COUNT; i++)
  {
    format_group_value(g, (enum key) i, value, sizeof(value));
    printf("%s=%s\n", key_names[i], value);
  }
}

static void trim(char *s)
{
  size_t len;
  char *p = s;

  while (*p == ' ')
  {
    p++;
  }
  memmove(s, p, strlen(p) + 1);
  len = strlen(s);
  while (len > 0 && s[len - 1] == ' ')
  {
    s[--len] = '\0';
  }
}

/* Parse "bandwidth,tx,rx,tx-tone,squelch,rx-tone" from AT+DMOREADGROUP. */
static int parse_group_response(const char *text, struct group *g)
{
  char buf[LINE_MAX_LEN];
  char *fields[KEY_COUNT];
  char *p = buf;
  int n = 0;

  snprintf(buf, sizeof(buf), "%s", text);
  while (n < KEY_COUNT)
  {
    fields[n++] = p;
    p = strchr(p, ',');
    if (p == NULL)
    {
      break;
    }
    *p++ = '\0';
  }
  if (n != KEY_COUNT || p != NULL)
  {
    return -1;
  }
  for (int i = 0; i < KEY_COUNT; i++)
  {
    trim(fields[i]);
  }

  if (parse_int(fields[KEY_BANDWIDTH], 0, 1, &g->bandwidth)
    || parse_freq(fields[KEY_TX], &g->tx)
    || parse_freq(fields[KEY_RX], &g->rx)
    || parse_tone(fields[KEY_TX_TONE], g->tx_tone)
    || parse_int(fields[KEY_SQUELCH], 0, 8, &g->squelch)
    || parse_tone(fields[KEY_RX_TONE], g->rx_tone))
  {
    return -1;
  }
  return 0;
}

/* --- serial port --- */

static int baud_to_speed(long rate, speed_t *speed)
{
  for (int i = 0; i < ARRAY_SIZE(bauds); i++)
  {
    if (bauds[i].rate == rate)
    {
      *speed = bauds[i].speed;
      return 0;
    }
  }
  return -1;
}

static int open_port(const char *device, speed_t speed, int *out)
{
  struct termios tio;
  int fd;

  fd = open(device, O_RDWR | O_NOCTTY | O_CLOEXEC);
  if (fd < 0)
  {
    return error("%s: %s", device, strerror(errno));
  }

  if (flock(fd, LOCK_EX | LOCK_NB) < 0)
  {
    int err = errno;

    close(fd);
    if (err == EWOULDBLOCK)
    {
      return error("%s: in use by another process", device);
    }
    return error("%s: can't lock: %s", device, strerror(err));
  }

  if (tcgetattr(fd, &tio) < 0)
  {
    goto fail;
  }

  /* 8N1, no flow control, raw */
  cfmakeraw(&tio);
  tio.c_cflag &= ~(tcflag_t) (CSIZE | PARENB | CSTOPB);
#ifdef CRTSCTS
  tio.c_cflag &= ~(tcflag_t) CRTSCTS;
#endif
  tio.c_cflag |= CS8 | CLOCAL | CREAD;
  tio.c_iflag &= ~(tcflag_t) (IXON | IXOFF | IXANY);
  tio.c_cc[VMIN] = 0;
  tio.c_cc[VTIME] = 0;
  if (cfsetispeed(&tio, speed) < 0 || cfsetospeed(&tio, speed) < 0
    || tcsetattr(fd, TCSANOW, &tio) < 0 || tcflush(fd, TCIOFLUSH) < 0)
  {
    goto fail;
  }

  *out = fd;
  return 0;

fail:
  error("%s: %s", device, strerror(errno));
  close(fd);
  return -1;
}

static long now_ms(void)
{
  struct timespec ts;

  /* CLOCK_MONOTONIC is always available on Linux */
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return ts.tv_sec * 1000L + ts.tv_nsec / 1000000L;
}

/*
 * Read one non-empty line, without the line ending. Returns 0 on success,
 * ETIMEDOUT on timeout or another errno value on error. Doesn't print anything.
 */
static int read_line(int fd, char *buf, size_t size, long deadline)
{
  size_t len = 0;

  for (;;)
  {
    struct pollfd pfd = { .fd = fd, .events = POLLIN };
    long left = deadline - now_ms();
    ssize_t n;
    char c;
    int r;

    if (left <= 0)
    {
      return ETIMEDOUT;
    }

    r = poll(&pfd, 1, (int) left);
    if (r < 0)
    {
      if (errno == EINTR)
      {
        continue;
      }
      return errno;
    }
    if (r == 0)
    {
      return ETIMEDOUT;
    }
    if (pfd.revents & (POLLERR | POLLHUP | POLLNVAL))
    {
      return EIO;
    }

    n = read(fd, &c, 1);
    if (n < 0)
    {
      if (errno == EINTR || errno == EAGAIN)
      {
        continue;
      }
      return errno;
    }
    if (n == 0)
    {
      /* readable but no data: the device is gone */
      return EIO;
    }

    if (c == '\r' || c == '\n')
    {
      if (len > 0)
      {
        buf[len] = '\0';
        return 0;
      }
      continue;
    }
    if (len + 1 < size)
    {
      buf[len++] = c;
    }
  }
}

static int write_all(int fd, const char *buf, size_t len)
{
  while (len > 0)
  {
    ssize_t n = write(fd, buf, len);

    if (n < 0)
    {
      if (errno == EINTR)
      {
        continue;
      }
      return errno;
    }
    buf += n;
    len -= (size_t) n;
  }
  return 0;
}

/*
 * Send a command and wait for a response line starting with expect (any line
 * if expect is NULL). Other lines are skipped. Returns 0 on success,
 * ETIMEDOUT if the module doesn't answer, ENOTSUP if it answers +DMOERROR (it
 * does that for commands it doesn't know), or another errno value on errors.
 * Doesn't print errors.
 *
 * With --dry-run the command is printed to stdout instead, and the response is
 * "<expect>0" (success for setting commands), or empty if expect is NULL.
 */
static int transact(int fd, const char *cmd, const char *expect, char *resp, size_t size)
{
  long deadline;
  int ret;

  if (dry_run)
  {
    printf("%s\n", cmd);
    snprintf(resp, size, "%s%s", expect ? expect : "", expect ? "0" : "");
    return 0;
  }

  if (verbose)
  {
    fprintf(stderr, "> %s\n", cmd);
  }

  if (tcflush(fd, TCIFLUSH) < 0)
  {
    return errno;
  }
  if ((ret = write_all(fd, cmd, strlen(cmd))) || (ret = write_all(fd, "\r\n", 2)))
  {
    return ret;
  }
  if (tcdrain(fd) < 0)
  {
    return errno;
  }

  deadline = now_ms() + timeout_ms;
  for (;;)
  {
    if ((ret = read_line(fd, resp, size, deadline)))
    {
      return ret;
    }
    if (verbose)
    {
      fprintf(stderr, "< %s\n", resp);
    }
    if (expect == NULL || strncmp(resp, expect, strlen(expect)) == 0)
    {
      return 0;
    }
    if (strcmp(resp, "+DMOERROR") == 0)
    {
      return ENOTSUP;
    }
  }
}

/* Print an error from transact(). Returns -1. */
static int transact_error(const char *cmd, int err)
{
  if (err == ETIMEDOUT)
  {
    return error("%s: no response from the module", cmd);
  }
  if (err == ENOTSUP)
  {
    return error("%s: the module doesn't know this command (+DMOERROR)", cmd);
  }
  return error("%s: %s", cmd, strerror(err));
}

/*
 * Like transact(), but prints errors and returns -1 on failure. On success,
 * *value points to the text after expect in resp.
 */
static int query(int fd, const char *cmd, const char *expect, char *resp, size_t size,
  const char **value)
{
  const char *p;
  int ret;

  if ((ret = transact(fd, cmd, expect, resp, size)))
  {
    return transact_error(cmd, ret);
  }

  p = resp + strlen(expect);
  while (*p == ' ')
  {
    p++;
  }
  *value = p;
  return 0;
}

/* Send a setting command whose response is "<expect>0" on success. */
static int set_command(int fd, const char *cmd, const char *expect)
{
  char resp[LINE_MAX_LEN];
  const char *result;

  if (query(fd, cmd, expect, resp, sizeof(resp), &result))
  {
    return -1;
  }
  if (strcmp(result, "0") != 0)
  {
    return error("%s: the module rejected the command (response: %s)", cmd, resp);
  }
  return 0;
}

/* --- module operations --- */

static int module_connect(int fd)
{
  return set_command(fd, "AT+DMOCONNECT", "+DMOCONNECT:");
}

/*
 * Returns 0 on success, ENOTSUP if the module doesn't support AT+DMOREADGROUP
 * (older firmware; it answers +DMOERROR or nothing; not printed), and -1 on
 * other errors (printed).
 */
static int read_group(int fd, struct group *g)
{
  static const char cmd[] = "AT+DMOREADGROUP", expect[] = "+DMOREADGROUP:";
  char resp[LINE_MAX_LEN];
  int ret;

  if ((ret = transact(fd, cmd, expect, resp, sizeof(resp))))
  {
    if (ret == ETIMEDOUT || ret == ENOTSUP)
    {
      return ENOTSUP;
    }
    return transact_error(cmd, ret);
  }
  if (parse_group_response(resp + strlen(expect), g))
  {
    return error("%s: can't parse the response: %s", cmd, resp);
  }
  return 0;
}

static int write_group(int fd, const struct group *g)
{
  char cmd[LINE_MAX_LEN], tx[24], rx[24];

  format_freq(g->tx, tx, sizeof(tx));
  format_freq(g->rx, rx, sizeof(rx));
  snprintf(cmd, sizeof(cmd), "AT+DMOSETGROUP=%d,%s,%s,%s,%d,%s",
    g->bandwidth, tx, rx, g->tx_tone, g->squelch, g->rx_tone);
  return set_command(fd, cmd, "+DMOSETGROUP:");
}

/* --- commands: argument parsing (no module access) --- */

static int parse_get(int argc, char **argv, struct request *r)
{
  if (argc > 1)
  {
    return error("get: too many arguments");
  }
  if (argc == 0)
  {
    return 0;
  }
  for (int i = 0; i < KEY_COUNT; i++)
  {
    if (strcmp(argv[0], key_names[i]) == 0)
    {
      r->key = (enum key) i;
      r->have_key = 1;
      return 0;
    }
  }
  return error("get: unknown key: %s", argv[0]);
}

/* Does "KEY=..." have the key name? */
static int key_is(const char *arg, size_t key_len, const char *name)
{
  return strlen(name) == key_len && strncmp(arg, name, key_len) == 0;
}

static int parse_set(int argc, char **argv, struct request *r)
{
  struct group *g = &r->group;

  if (argc == 0)
  {
    return error("set: no settings given");
  }

  for (int i = 0; i < argc; i++)
  {
    const char *arg = argv[i];
    const char *eq = strchr(arg, '=');
    const char *value;
    size_t len;
    int tx = 0, rx = 0;

    if (eq == NULL)
    {
      return error("set: expected KEY=VALUE: %s", arg);
    }
    len = (size_t) (eq - arg);
    value = eq + 1;

    if (key_is(arg, len, "bandwidth") || key_is(arg, len, "bw"))
    {
      if (parse_bandwidth(value, &g->bandwidth))
      {
        return error("set: bad bandwidth (12.5 or 25): %s", value);
      }
      r->have |= HAVE(KEY_BANDWIDTH);
    }
    else if ((tx = key_is(arg, len, "tx")) || (rx = key_is(arg, len, "rx")) || key_is(arg, len, "freq"))
    {
      long f;

      if (parse_freq(value, &f))
      {
        return error("set: bad frequency (MHz, up to 4 decimals): %s", value);
      }
      if (!rx)
      {
        g->tx = f;
        r->have |= HAVE(KEY_TX);
      }
      if (!tx)
      {
        g->rx = f;
        r->have |= HAVE(KEY_RX);
      }
    }
    else if ((tx = key_is(arg, len, "tx-tone")) || (rx = key_is(arg, len, "rx-tone")) || key_is(arg, len, "tone"))
    {
      char code[5];

      if (parse_tone(value, code))
      {
        return error("set: bad tone (none, CTCSS Hz, 0001-0038 or DCS like 023N): %s", value);
      }
      if (!rx)
      {
        memcpy(g->tx_tone, code, sizeof(code));
        r->have |= HAVE(KEY_TX_TONE);
      }
      if (!tx)
      {
        memcpy(g->rx_tone, code, sizeof(code));
        r->have |= HAVE(KEY_RX_TONE);
      }
    }
    else if (key_is(arg, len, "squelch"))
    {
      if (parse_int(value, 0, 8, &g->squelch))
      {
        return error("set: bad squelch (0-8): %s", value);
      }
      r->have |= HAVE(KEY_SQUELCH);
    }
    else
    {
      return error("set: unknown key: %.*s", (int) len, arg);
    }
  }
  if (dry_run && r->have != HAVE_ALL)
  {
    return error("set: --dry-run can't read the current settings, "
      "so all of bandwidth, tx, rx, tx-tone, squelch and rx-tone must be given");
  }
  return 0;
}

static int parse_volume(int argc, char **argv, struct request *r)
{
  if (argc != 1 || parse_int(argv[0], 1, 8, &r->volume))
  {
    return error("volume: expected a volume from 1 to 8");
  }
  return 0;
}

static int parse_filter(int argc, char **argv, struct request *r)
{
  if (argc != 3)
  {
    return error("filter: expected three on/off values: emphasis, high-pass, low-pass");
  }
  for (int i = 0; i < 3; i++)
  {
    if (parse_on_off(argv[i], &r->filter[i]))
    {
      return error("filter: expected on or off: %s", argv[i]);
    }
  }
  return 0;
}

static int parse_tail(int argc, char **argv, struct request *r)
{
  if (argc != 1 || parse_on_off(argv[0], &r->tail))
  {
    return error("tail: expected on or off");
  }
  return 0;
}

static int parse_raw(int argc, char **argv, struct request *r)
{
  if (argc != 1)
  {
    return error("raw: expected one command");
  }
  r->raw = argv[0];
  return 0;
}

/* --- commands: execution --- */

static int run_connect(int fd, const struct request *r)
{
  (void) r;
  return module_connect(fd);
}

static int print_version(int fd, int with_key)
{
  char resp[LINE_MAX_LEN];
  const char *v;

  if (query(fd, "AT+VERSION", "+VERSION:", resp, sizeof(resp), &v))
  {
    return -1;
  }
  printf(with_key ? "version=%s\n" : "%s\n", v);
  return 0;
}

static int print_rssi(int fd, int with_key)
{
  char resp[LINE_MAX_LEN];
  const char *p;
  int rssi;

  if (query(fd, "RSSI?", "RSSI", resp, sizeof(resp), &p))
  {
    return -1;
  }
  while (*p == '=' || *p == ':' || *p == ' ')
  {
    p++;
  }
  if (parse_int(p, 0, 255, &rssi))
  {
    return error("RSSI?: can't parse the response: %s", resp);
  }
  printf(with_key ? "rssi=%d\n" : "%d\n", rssi);
  return 0;
}

static int run_version(int fd, const struct request *r)
{
  (void) r;
  return print_version(fd, 0);
}

static int run_rssi(int fd, const struct request *r)
{
  (void) r;
  return print_rssi(fd, 0);
}

static int run_info(int fd, const struct request *r)
{
  struct group g;
  int ret;

  (void) r;
  if (print_version(fd, 1) || print_rssi(fd, 1))
  {
    return -1;
  }
  /* Channel settings are only shown if the firmware can report them. */
  ret = read_group(fd, &g);
  if (ret == 0)
  {
    print_group(&g);
  }
  return ret == ENOTSUP ? 0 : ret;
}

static int run_get(int fd, const struct request *r)
{
  struct group g;
  char value[32];
  int ret;

  if ((ret = read_group(fd, &g)))
  {
    if (ret == ENOTSUP)
    {
      return error("get: the module doesn't support reading channel settings (AT+DMOREADGROUP)");
    }
    return ret;
  }

  if (r->have_key)
  {
    format_group_value(&g, r->key, value, sizeof(value));
    printf("%s\n", value);
  }
  else
  {
    print_group(&g);
  }
  return 0;
}

static int run_set(int fd, const struct request *r)
{
  struct group g = r->group, cur;
  int ret;

  if (r->have != HAVE_ALL)
  {
    if ((ret = read_group(fd, &cur)))
    {
      if (ret == ENOTSUP)
      {
        return error("set: the module can't report its current settings (AT+DMOREADGROUP), "
          "so all of bandwidth, tx, rx, tx-tone, squelch and rx-tone must be given");
      }
      return ret;
    }
    if (!(r->have & HAVE(KEY_BANDWIDTH)))
    {
      g.bandwidth = cur.bandwidth;
    }
    if (!(r->have & HAVE(KEY_TX)))
    {
      g.tx = cur.tx;
    }
    if (!(r->have & HAVE(KEY_RX)))
    {
      g.rx = cur.rx;
    }
    if (!(r->have & HAVE(KEY_TX_TONE)))
    {
      memcpy(g.tx_tone, cur.tx_tone, sizeof(g.tx_tone));
    }
    if (!(r->have & HAVE(KEY_SQUELCH)))
    {
      g.squelch = cur.squelch;
    }
    if (!(r->have & HAVE(KEY_RX_TONE)))
    {
      memcpy(g.rx_tone, cur.rx_tone, sizeof(g.rx_tone));
    }
  }

  return write_group(fd, &g);
}

static int run_volume(int fd, const struct request *r)
{
  char cmd[32];

  snprintf(cmd, sizeof(cmd), "AT+DMOSETVOLUME=%d", r->volume);
  return set_command(fd, cmd, "+DMOSETVOLUME:");
}

static int run_filter(int fd, const struct request *r)
{
  char cmd[32];

  /* The module takes 0 for "filter enabled" and 1 for "bypass". */
  snprintf(cmd, sizeof(cmd), "AT+SETFILTER=%d,%d,%d", !r->filter[0], !r->filter[1], !r->filter[2]);
  return set_command(fd, cmd, "+DMOSETFILTER:");
}

static int run_tail(int fd, const struct request *r)
{
  char cmd[32];

  snprintf(cmd, sizeof(cmd), "AT+SETTAIL=%d", r->tail);
  return set_command(fd, cmd, "+DMOSETTAIL:");
}

static int run_raw(int fd, const struct request *r)
{
  char resp[LINE_MAX_LEN];
  int ret;

  if ((ret = transact(fd, r->raw, NULL, resp, sizeof(resp))))
  {
    return transact_error(r->raw, ret);
  }
  if (!dry_run)
  {
    printf("%s\n", resp);
  }
  return 0;
}

static int run_tones(int fd, const struct request *r)
{
  (void) fd;
  (void) r;

  printf("CTCSS (Hz, code; the codes are the SA818's own numbering):\n");
  for (int i = 0; i < ARRAY_SIZE(ctcss_tones); i++)
  {
    printf("  %5d.%d  %04d\n", ctcss_tones[i] / 10, ctcss_tones[i] % 10, i + 1);
  }

  printf("\nDCS (add N for normal or I for inverted, e.g. 023N):\n");
  for (int i = 0; i < ARRAY_SIZE(dcs_codes); i++)
  {
    printf("%s%s", i % 13 == 0 ? "  " : " ", dcs_codes[i]);
    if (i % 13 == 12 || i == ARRAY_SIZE(dcs_codes) - 1)
    {
      printf("\n");
    }
  }
  return 0;
}

/* How a command uses the module. */
enum access {
  NO_MODULE,    /* doesn't open the serial port */
  RAW_ACCESS,   /* opens the port, never sends AT+DMOCONNECT first */
  CONNECTED,    /* sends AT+DMOCONNECT first, unless --no-connect */
};

static const struct command {
  const char *name;
  enum access access;
  /* NULL means the command takes no arguments */
  int (*parse)(int argc, char **argv, struct request *r);
  int (*run)(int fd, const struct request *r);
  /* works with --dry-run, i.e. doesn't need data from the module */
  int dry_run_ok;
} commands[] = {
  { "connect", RAW_ACCESS, NULL, run_connect, 1 },
  { "info", CONNECTED, NULL, run_info, 0 },
  { "version", CONNECTED, NULL, run_version, 0 },
  { "rssi", CONNECTED, NULL, run_rssi, 0 },
  { "get", CONNECTED, parse_get, run_get, 0 },
  { "set", CONNECTED, parse_set, run_set, 1 },
  { "volume", CONNECTED, parse_volume, run_volume, 1 },
  { "filter", CONNECTED, parse_filter, run_filter, 1 },
  { "tail", CONNECTED, parse_tail, run_tail, 1 },
  { "raw", RAW_ACCESS, parse_raw, run_raw, 1 },
  { "tones", NO_MODULE, NULL, run_tones, 1 },
};

static int run(int argc, char **argv)
{
  static const struct option options[] = {
    { "device", required_argument, NULL, 'd' },
    { "baud", required_argument, NULL, 'b' },
    { "timeout", required_argument, NULL, 't' },
    { "verbose", no_argument, NULL, 'v' },
    { "no-connect", no_argument, NULL, 'C' },
    { "dry-run", no_argument, NULL, 'n' },
    { "help", no_argument, NULL, 'h' },
    { NULL, 0, NULL, 0 },
  };
  const char *device = DEFAULT_DEVICE;
  speed_t speed = B9600; /* the only rate the SA818 supports */
  int no_connect = 0;
  const struct command *cmd = NULL;
  struct request req;
  int opt, fd, ret;

  while ((opt = getopt_long(argc, argv, "+d:b:t:vnCh?", options, NULL)) != -1)
  {
    switch (opt)
    {
    case 'd':
      device = optarg;
      break;
    case 'b':
      {
        int baud;

        if (parse_int(optarg, 1, 4000000, &baud) || baud_to_speed(baud, &speed))
        {
          return error("unsupported baud rate: %s", optarg);
        }
        break;
      }
    case 't':
      if (parse_int(optarg, 1, 600000, &timeout_ms))
      {
        return error("bad timeout: %s", optarg);
      }
      break;
    case 'v':
      verbose = 1;
      break;
    case 'C':
      no_connect = 1;
      break;
    case 'n':
      dry_run = 1;
      break;
    case 'h':
      usage(stdout);
      return 0;
    default:
      /* getopt returns '?' both for -? (in optstring, so no error message) and for errors */
      if (opt == '?' && strcmp(argv[optind - 1], "-?") == 0)
      {
        usage(stdout);
        return 0;
      }
      usage(stderr);
      return -1;
    }
  }

  if (optind >= argc)
  {
    usage(stderr);
    return -1;
  }
  for (int i = 0; i < ARRAY_SIZE(commands); i++)
  {
    if (strcmp(argv[optind], commands[i].name) == 0)
    {
      cmd = &commands[i];
    }
  }
  if (cmd == NULL)
  {
    error("unknown command: %s", argv[optind]);
    usage(stderr);
    return -1;
  }
  argc -= optind + 1;
  argv += optind + 1;

  /* Check all arguments before touching the module. */
  memset(&req, 0, sizeof(req));
  if (cmd->parse == NULL && argc != 0)
  {
    return error("%s: too many arguments", cmd->name);
  }
  if (cmd->parse != NULL && cmd->parse(argc, argv, &req))
  {
    return -1;
  }

  if (dry_run && !cmd->dry_run_ok)
  {
    return error("%s: not possible with --dry-run, it needs the module's response", cmd->name);
  }

  if (cmd->access == NO_MODULE)
  {
    return cmd->run(-1, &req);
  }

  if (dry_run)
  {
    fd = -1;
  }
  else if (open_port(device, speed, &fd))
  {
    return -1;
  }
  ret = 0;
  if (cmd->access == CONNECTED && !no_connect)
  {
    ret = module_connect(fd);
  }
  if (ret == 0)
  {
    ret = cmd->run(fd, &req);
  }
  if (fd >= 0)
  {
    close(fd);
  }
  return ret;
}

int main(int argc, char **argv)
{
  int ret;

  if (argv[0] != NULL && argv[0][0] != '\0')
  {
    const char *slash = strrchr(argv[0], '/');

    prog = slash ? slash + 1 : argv[0];
  }

  ret = run(argc, argv);

  if (fflush(stdout) == EOF || ferror(stdout))
  {
    ret = error("can't write output: %s", strerror(errno));
  }

  return ret == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
