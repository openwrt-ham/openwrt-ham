/*
 * sa818 - configure and query a NiceRF SA818 radio module over its serial port.
 *
 * The module talks AT commands at 9600 8N1. Commands end with CR LF and every
 * command gets a one-line response. Channel settings (the "group") can be read
 * back on firmware that supports AT+DMOREADGROUP; volume, filter and tail tone
 * settings are write-only.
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
#include <termios.h>
#include <time.h>
#include <unistd.h>

#define DEFAULT_DEVICE "/dev/ttyUSB0"
#define DEFAULT_BAUD 9600
#define DEFAULT_TIMEOUT_MS 1000
#define LINE_MAX_LEN 256

static const char *prog = "sa818";
static int verbose;
static int skip_connect;
static int timeout_ms = DEFAULT_TIMEOUT_MS;

/* The 38 CTCSS tones in module code order (code 1 = 67.0 Hz), in 0.1 Hz. */
static const int ctcss_tones[] = {
  670, 719, 744, 770, 797, 825, 854, 885, 915, 948,
  974, 1000, 1035, 1072, 1109, 1148, 1188, 1230, 1273, 1318,
  1365, 1413, 1462, 1514, 1567, 1622, 1679, 1738, 1799, 1862,
  1928, 2035, 2107, 2181, 2257, 2336, 2418, 2503,
};
#define CTCSS_COUNT ((int) (sizeof(ctcss_tones) / sizeof(ctcss_tones[0])))

/* The 104 standard DCS codes (octal). The module takes them as nnnN or nnnI. */
static const char *const dcs_codes[] = {
  "023", "025", "026", "031", "032", "036", "043", "047", "051", "053",
  "054", "065", "071", "072", "073", "074", "114", "115", "116", "122",
  "125", "131", "132", "134", "143", "145", "152", "155", "156", "162",
  "165", "172", "174", "205", "212", "223", "225", "226", "243", "244",
  "245", "246", "251", "252", "255", "261", "263", "265", "266", "271",
  "274", "306", "311", "315", "325", "331", "332", "343", "346", "351",
  "356", "364", "365", "371", "411", "412", "413", "423", "431", "432",
  "445", "446", "452", "454", "455", "462", "464", "465", "466", "503",
  "506", "516", "523", "526", "532", "546", "565", "606", "612", "624",
  "627", "631", "632", "654", "662", "664", "703", "712", "723", "731",
  "732", "734", "743", "754",
};
#define DCS_COUNT ((int) (sizeof(dcs_codes) / sizeof(dcs_codes[0])))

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

static void die(const char *fmt, ...)
{
  va_list ap;

  fprintf(stderr, "%s: ", prog);
  va_start(ap, fmt);
  vfprintf(stderr, fmt, ap);
  va_end(ap);
  fputc('\n', stderr);
  exit(1);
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
    "      --skip-connect  don't send AT+DMOCONNECT before the command\n"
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

/* --- serial port --- */

static speed_t baud_to_speed(long rate)
{
  for (size_t i = 0; i < sizeof(bauds) / sizeof(bauds[0]); i++)
  {
    if (bauds[i].rate == rate)
    {
      return bauds[i].speed;
    }
  }
  die("unsupported baud rate: %ld", rate);
  return B0;
}

static int open_port(const char *device, long baud)
{
  struct termios tio;
  speed_t speed = baud_to_speed(baud);
  int fd;

  fd = open(device, O_RDWR | O_NOCTTY | O_CLOEXEC);
  if (fd < 0)
  {
    die("%s: %s", device, strerror(errno));
  }

  if (tcgetattr(fd, &tio) < 0)
  {
    die("%s: %s", device, strerror(errno));
  }

  /* 8N1, no flow control, raw */
  cfmakeraw(&tio);
  tio.c_cflag &= ~(CSIZE | PARENB | CSTOPB);
#ifdef CRTSCTS
  tio.c_cflag &= ~CRTSCTS;
#endif
  tio.c_cflag |= CS8 | CLOCAL | CREAD;
  tio.c_iflag &= ~(IXON | IXOFF | IXANY);
  tio.c_cc[VMIN] = 0;
  tio.c_cc[VTIME] = 0;
  cfsetispeed(&tio, speed);
  cfsetospeed(&tio, speed);

  if (tcsetattr(fd, TCSANOW, &tio) < 0)
  {
    die("%s: %s", device, strerror(errno));
  }
  tcflush(fd, TCIOFLUSH);

  return fd;
}

static long now_ms(void)
{
  struct timespec ts;

  clock_gettime(CLOCK_MONOTONIC, &ts);
  return ts.tv_sec * 1000L + ts.tv_nsec / 1000000L;
}

/*
 * Read one non-empty line, without the line ending. Returns 0 on success and
 * -1 on timeout (errno = ETIMEDOUT) or error.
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
      errno = ETIMEDOUT;
      return -1;
    }

    r = poll(&pfd, 1, (int) left);
    if (r < 0)
    {
      if (errno == EINTR)
      {
        continue;
      }
      return -1;
    }
    if (r == 0)
    {
      errno = ETIMEDOUT;
      return -1;
    }
    if (pfd.revents & (POLLERR | POLLHUP | POLLNVAL))
    {
      errno = EIO;
      return -1;
    }

    n = read(fd, &c, 1);
    if (n < 0)
    {
      if (errno == EINTR || errno == EAGAIN)
      {
        continue;
      }
      return -1;
    }
    if (n == 0)
    {
      continue;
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

static void write_all(int fd, const char *buf, size_t len)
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
      die("write: %s", strerror(errno));
    }
    buf += n;
    len -= (size_t) n;
  }
}

/*
 * Send a command and wait for a response line starting with expect (any line
 * if expect is NULL). Other lines are skipped. Returns 0 on success, -1 on
 * timeout or error.
 */
static int transact(int fd, const char *cmd, const char *expect, char *resp, size_t size)
{
  long deadline;

  if (verbose)
  {
    fprintf(stderr, "> %s\n", cmd);
  }

  tcflush(fd, TCIFLUSH);
  write_all(fd, cmd, strlen(cmd));
  write_all(fd, "\r\n", 2);
  tcdrain(fd);

  deadline = now_ms() + timeout_ms;
  for (;;)
  {
    if (read_line(fd, resp, size, deadline) < 0)
    {
      return -1;
    }
    if (verbose)
    {
      fprintf(stderr, "< %s\n", resp);
    }
    if (expect == NULL || strncmp(resp, expect, strlen(expect)) == 0)
    {
      return 0;
    }
  }
}

/* Like transact(), but exits on failure. Returns the text after expect. */
static const char *query(int fd, const char *cmd, const char *expect, char *resp, size_t size)
{
  const char *p;

  if (transact(fd, cmd, expect, resp, size) < 0)
  {
    die("%s: no response from module: %s", cmd, strerror(errno));
  }

  p = resp + strlen(expect);
  while (*p == ' ')
  {
    p++;
  }
  return p;
}

/* Send a setting command whose response is "<expect>0" on success. */
static void set_command(int fd, const char *cmd, const char *expect)
{
  char resp[LINE_MAX_LEN];
  const char *result = query(fd, cmd, expect, resp, sizeof(resp));

  if (strcmp(result, "0") != 0)
  {
    die("%s: module rejected the command (response: %s)", cmd, resp);
  }
}

/* --- value parsing and formatting --- */

static int parse_int(const char *s, int min, int max, int *out)
{
  char *end;
  long v;

  errno = 0;
  v = strtol(s, &end, 10);
  if (errno != 0 || end == s || *end != '\0' || v < min || v > max)
  {
    return -1;
  }
  *out = (int) v;
  return 0;
}

static int parse_on_off(const char *s)
{
  if (strcasecmp(s, "on") == 0 || strcmp(s, "1") == 0)
  {
    return 1;
  }
  if (strcasecmp(s, "off") == 0 || strcmp(s, "0") == 0)
  {
    return 0;
  }
  return -1;
}

static int parse_bandwidth(const char *s)
{
  if (strcmp(s, "12.5") == 0 || strcasecmp(s, "narrow") == 0)
  {
    return 0;
  }
  if (strcmp(s, "25") == 0 || strcasecmp(s, "wide") == 0)
  {
    return 1;
  }
  return -1;
}

static const char *format_bandwidth(int bw)
{
  return bw ? "25" : "12.5";
}

/* Parse "MHz[.fraction]" with up to 4 decimals into units of 100 Hz. */
static int parse_freq(const char *s, long *out)
{
  long mhz = 0, frac = 0;
  int int_digits = 0, frac_digits = 0;
  const char *p = s;

  for (; *p >= '0' && *p <= '9'; p++)
  {
    mhz = mhz * 10 + (*p - '0');
    int_digits++;
  }
  if (int_digits == 0 || int_digits > 3)
  {
    return -1;
  }
  if (*p == '.')
  {
    for (p++; *p >= '0' && *p <= '9'; p++)
    {
      if (++frac_digits > 4)
      {
        return -1;
      }
      frac = frac * 10 + (*p - '0');
    }
  }
  if (*p != '\0')
  {
    return -1;
  }
  for (; frac_digits < 4; frac_digits++)
  {
    frac *= 10;
  }
  *out = mhz * 10000 + frac;
  return 0;
}

static void format_freq(long f, char *buf, size_t size)
{
  snprintf(buf, size, "%ld.%04ld", f / 10000, f % 10000);
}

/* Parse a tone given by the user into the module's 4 character code. */
static int parse_tone(const char *s, char out[5])
{
  size_t len = strlen(s);

  if (strcasecmp(s, "none") == 0 || strcasecmp(s, "off") == 0 || strcmp(s, "0") == 0)
  {
    strcpy(out, "0000");
    return 0;
  }

  /* CTCSS code: 0000-0038 */
  if (len == 4 && strspn(s, "0123456789") == 4)
  {
    if (atoi(s) > CTCSS_COUNT)
    {
      return -1;
    }
    memcpy(out, s, 5);
    return 0;
  }

  /* DCS code: [D]nnnN or [D]nnnI, nnn octal */
  if (len >= 1 && (s[0] == 'D' || s[0] == 'd') && len == 5)
  {
    s++;
    len--;
  }
  if (len == 4 && strspn(s, "01234567") == 3 && strchr("NnIi", s[3]) != NULL)
  {
    int known = 0;

    for (int i = 0; i < DCS_COUNT; i++)
    {
      known |= strncmp(s, dcs_codes[i], 3) == 0;
    }
    if (!known)
    {
      return -1;
    }
    snprintf(out, 5, "%.3s%c", s, s[3] == 'n' || s[3] == 'N' ? 'N' : 'I');
    return 0;
  }

  /* CTCSS frequency in Hz, e.g. 67, 67.0 or 88.5 */
  {
    char *end;
    double hz = strtod(s, &end);

    if (end != s && *end == '\0')
    {
      int tenths = (int) (hz * 10 + 0.5);

      for (int i = 0; i < CTCSS_COUNT; i++)
      {
        if (ctcss_tones[i] == tenths)
        {
          snprintf(out, 5, "%04d", i + 1);
          return 0;
        }
      }
    }
  }

  return -1;
}

static void format_tone(const char *code, char *buf, size_t size)
{
  if (strspn(code, "0123456789") == 4)
  {
    int n = atoi(code);

    if (n == 0)
    {
      snprintf(buf, size, "none");
    }
    else if (n <= CTCSS_COUNT)
    {
      snprintf(buf, size, "%d.%d", ctcss_tones[n - 1] / 10, ctcss_tones[n - 1] % 10);
    }
    else
    {
      snprintf(buf, size, "%s", code);
    }
    return;
  }
  snprintf(buf, size, "%s", code);
}

/* --- module operations --- */

static void connect(int fd)
{
  set_command(fd, "AT+DMOCONNECT", "+DMOCONNECT:");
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
  char *fields[6];
  char *p = buf;
  int n = 0;

  snprintf(buf, sizeof(buf), "%s", text);
  while (n < 6)
  {
    fields[n++] = p;
    p = strchr(p, ',');
    if (p == NULL)
    {
      break;
    }
    *p++ = '\0';
  }
  if (n != 6 || p != NULL)
  {
    return -1;
  }
  for (int i = 0; i < 6; i++)
  {
    trim(fields[i]);
  }

  if (parse_int(fields[0], 0, 1, &g->bandwidth) < 0
    || parse_freq(fields[1], &g->tx) < 0
    || parse_freq(fields[2], &g->rx) < 0
    || parse_tone(fields[3], g->tx_tone) < 0
    || parse_int(fields[4], 0, 8, &g->squelch) < 0
    || parse_tone(fields[5], g->rx_tone) < 0)
  {
    return -1;
  }
  return 0;
}

/* Returns 0 on success, -1 if the module doesn't answer AT+DMOREADGROUP. */
static int read_group(int fd, struct group *g)
{
  char resp[LINE_MAX_LEN];

  if (transact(fd, "AT+DMOREADGROUP", "+DMOREADGROUP:", resp, sizeof(resp)) < 0)
  {
    return -1;
  }
  if (parse_group_response(resp + strlen("+DMOREADGROUP:"), g) < 0)
  {
    die("can't parse the module's response: %s", resp);
  }
  return 0;
}

static void write_group(int fd, const struct group *g)
{
  char cmd[LINE_MAX_LEN], tx[24], rx[24];

  format_freq(g->tx, tx, sizeof(tx));
  format_freq(g->rx, rx, sizeof(rx));
  snprintf(cmd, sizeof(cmd), "AT+DMOSETGROUP=%d,%s,%s,%s,%d,%s",
    g->bandwidth, tx, rx, g->tx_tone, g->squelch, g->rx_tone);
  set_command(fd, cmd, "+DMOSETGROUP:");
}

static const char *group_keys[] = { "bandwidth", "tx", "rx", "tx-tone", "squelch", "rx-tone" };

static void format_group_value(const struct group *g, const char *key, char *buf, size_t size)
{
  if (strcmp(key, "bandwidth") == 0)
  {
    snprintf(buf, size, "%s", format_bandwidth(g->bandwidth));
  }
  else if (strcmp(key, "tx") == 0)
  {
    format_freq(g->tx, buf, size);
  }
  else if (strcmp(key, "rx") == 0)
  {
    format_freq(g->rx, buf, size);
  }
  else if (strcmp(key, "tx-tone") == 0)
  {
    format_tone(g->tx_tone, buf, size);
  }
  else if (strcmp(key, "squelch") == 0)
  {
    snprintf(buf, size, "%d", g->squelch);
  }
  else
  {
    format_tone(g->rx_tone, buf, size);
  }
}

static void print_group(const struct group *g)
{
  char value[32];

  for (size_t i = 0; i < sizeof(group_keys) / sizeof(group_keys[0]); i++)
  {
    format_group_value(g, group_keys[i], value, sizeof(value));
    printf("%s=%s\n", group_keys[i], value);
  }
}

/* --- commands --- */

static void cmd_version(int fd, int with_key)
{
  char resp[LINE_MAX_LEN];
  const char *v = query(fd, "AT+VERSION", "+VERSION:", resp, sizeof(resp));

  printf(with_key ? "version=%s\n" : "%s\n", v);
}

static void cmd_rssi(int fd, int with_key)
{
  char resp[LINE_MAX_LEN];
  const char *p = query(fd, "RSSI?", "RSSI", resp, sizeof(resp));
  int rssi;

  while (*p == '=' || *p == ':' || *p == ' ')
  {
    p++;
  }
  if (parse_int(p, 0, 255, &rssi) < 0)
  {
    die("can't parse the module's response: %s", resp);
  }
  printf(with_key ? "rssi=%d\n" : "%d\n", rssi);
}

static void cmd_get(int fd, int argc, char **argv)
{
  struct group g;
  char value[32];

  if (argc > 1)
  {
    die("get: too many arguments");
  }
  if (argc == 1)
  {
    int found = 0;

    for (size_t i = 0; i < sizeof(group_keys) / sizeof(group_keys[0]); i++)
    {
      found |= strcmp(argv[0], group_keys[i]) == 0;
    }
    if (!found)
    {
      die("get: unknown key: %s", argv[0]);
    }
  }

  if (read_group(fd, &g) < 0)
  {
    die("the module doesn't support reading channel settings (AT+DMOREADGROUP)");
  }

  if (argc == 1)
  {
    format_group_value(&g, argv[0], value, sizeof(value));
    printf("%s\n", value);
  }
  else
  {
    print_group(&g);
  }
}

enum {
  HAVE_BANDWIDTH = 1 << 0,
  HAVE_TX = 1 << 1,
  HAVE_RX = 1 << 2,
  HAVE_TX_TONE = 1 << 3,
  HAVE_SQUELCH = 1 << 4,
  HAVE_RX_TONE = 1 << 5,
  HAVE_ALL = (1 << 6) - 1,
};

static void cmd_set(int fd, int argc, char **argv)
{
  struct group g, cur;
  int have = 0;

  memset(&g, 0, sizeof(g));
  if (argc == 0)
  {
    die("set: no settings given");
  }

  for (int i = 0; i < argc; i++)
  {
    char *eq = strchr(argv[i], '=');
    const char *key = argv[i], *value;

    if (eq == NULL)
    {
      die("set: expected KEY=VALUE: %s", argv[i]);
    }
    *eq = '\0';
    value = eq + 1;

    if (strcmp(key, "bandwidth") == 0 || strcmp(key, "bw") == 0)
    {
      if ((g.bandwidth = parse_bandwidth(value)) < 0)
      {
        die("set: bad bandwidth (12.5 or 25): %s", value);
      }
      have |= HAVE_BANDWIDTH;
    }
    else if (strcmp(key, "tx") == 0 || strcmp(key, "rx") == 0 || strcmp(key, "freq") == 0)
    {
      long f;

      if (parse_freq(value, &f) < 0)
      {
        die("set: bad frequency (MHz, up to 4 decimals): %s", value);
      }
      if (key[0] != 'r')
      {
        g.tx = f;
        have |= HAVE_TX;
      }
      if (key[0] != 't')
      {
        g.rx = f;
        have |= HAVE_RX;
      }
    }
    else if (strcmp(key, "tx-tone") == 0 || strcmp(key, "rx-tone") == 0 || strcmp(key, "tone") == 0)
    {
      char code[5];

      if (parse_tone(value, code) < 0)
      {
        die("set: bad tone (none, CTCSS Hz, 0001-0038 or DCS like 023N): %s", value);
      }
      if (key[0] != 'r')
      {
        memcpy(g.tx_tone, code, sizeof(code));
        have |= HAVE_TX_TONE;
      }
      if (key[0] != 't' || key[1] == 'o')
      {
        memcpy(g.rx_tone, code, sizeof(code));
        have |= HAVE_RX_TONE;
      }
    }
    else if (strcmp(key, "squelch") == 0)
    {
      if (parse_int(value, 0, 8, &g.squelch) < 0)
      {
        die("set: bad squelch (0-8): %s", value);
      }
      have |= HAVE_SQUELCH;
    }
    else
    {
      die("set: unknown key: %s", key);
    }
  }

  if (have != HAVE_ALL)
  {
    if (read_group(fd, &cur) < 0)
    {
      die("set: the module can't report its current settings (AT+DMOREADGROUP), "
        "so all of bandwidth, tx, rx, tx-tone, squelch and rx-tone must be given");
    }
    if (!(have & HAVE_BANDWIDTH))
    {
      g.bandwidth = cur.bandwidth;
    }
    if (!(have & HAVE_TX))
    {
      g.tx = cur.tx;
    }
    if (!(have & HAVE_RX))
    {
      g.rx = cur.rx;
    }
    if (!(have & HAVE_TX_TONE))
    {
      memcpy(g.tx_tone, cur.tx_tone, sizeof(g.tx_tone));
    }
    if (!(have & HAVE_SQUELCH))
    {
      g.squelch = cur.squelch;
    }
    if (!(have & HAVE_RX_TONE))
    {
      memcpy(g.rx_tone, cur.rx_tone, sizeof(g.rx_tone));
    }
  }

  write_group(fd, &g);
}

static void cmd_volume(int fd, int argc, char **argv)
{
  char cmd[32];
  int volume;

  if (argc != 1 || parse_int(argv[0], 1, 8, &volume) < 0)
  {
    die("volume: expected a volume from 1 to 8");
  }
  snprintf(cmd, sizeof(cmd), "AT+DMOSETVOLUME=%d", volume);
  set_command(fd, cmd, "+DMOSETVOLUME:");
}

static void cmd_filter(int fd, int argc, char **argv)
{
  char cmd[32];
  int on[3];

  if (argc != 3)
  {
    die("filter: expected three on/off values: emphasis, high-pass, low-pass");
  }
  for (int i = 0; i < 3; i++)
  {
    if ((on[i] = parse_on_off(argv[i])) < 0)
    {
      die("filter: expected on or off: %s", argv[i]);
    }
  }
  /* The module takes 0 for "filter enabled" and 1 for "bypass". */
  snprintf(cmd, sizeof(cmd), "AT+SETFILTER=%d,%d,%d", !on[0], !on[1], !on[2]);
  set_command(fd, cmd, "+DMOSETFILTER:");
}

static void cmd_tail(int fd, int argc, char **argv)
{
  char cmd[32];
  int on;

  if (argc != 1 || (on = parse_on_off(argv[0])) < 0)
  {
    die("tail: expected on or off");
  }
  snprintf(cmd, sizeof(cmd), "AT+SETTAIL=%d", on);
  set_command(fd, cmd, "+DMOSETTAIL:");
}

static void cmd_raw(int fd, int argc, char **argv)
{
  char resp[LINE_MAX_LEN];

  if (argc != 1)
  {
    die("raw: expected one command");
  }
  if (transact(fd, argv[0], NULL, resp, sizeof(resp)) < 0)
  {
    die("%s: no response from module: %s", argv[0], strerror(errno));
  }
  printf("%s\n", resp);
}

static void cmd_tones(int argc)
{
  if (argc != 0)
  {
    die("tones: too many arguments");
  }

  printf("CTCSS (Hz, code; the codes are the SA818's own numbering):\n");
  for (int i = 0; i < CTCSS_COUNT; i++)
  {
    printf("  %5d.%d  %04d\n", ctcss_tones[i] / 10, ctcss_tones[i] % 10, i + 1);
  }

  printf("\nDCS (add N for normal or I for inverted, e.g. 023N):\n");
  for (int i = 0; i < DCS_COUNT; i++)
  {
    printf("%s%s", i % 13 == 0 ? "  " : " ", dcs_codes[i]);
    if (i % 13 == 12 || i == DCS_COUNT - 1)
    {
      printf("\n");
    }
  }
}

static void cmd_info(int fd)
{
  struct group g;

  cmd_version(fd, 1);
  cmd_rssi(fd, 1);
  if (read_group(fd, &g) == 0)
  {
    print_group(&g);
  }
}

int main(int argc, char **argv)
{
  static const struct option options[] = {
    { "device", required_argument, NULL, 'd' },
    { "baud", required_argument, NULL, 'b' },
    { "timeout", required_argument, NULL, 't' },
    { "verbose", no_argument, NULL, 'v' },
    { "skip-connect", no_argument, NULL, 'C' },
    { "help", no_argument, NULL, 'h' },
    { NULL, 0, NULL, 0 },
  };
  const char *device = DEFAULT_DEVICE;
  long baud = DEFAULT_BAUD;
  const char *command;
  int opt, fd;

  if (argv[0] != NULL && argv[0][0] != '\0')
  {
    const char *slash = strrchr(argv[0], '/');

    prog = slash ? slash + 1 : argv[0];
  }

  while ((opt = getopt_long(argc, argv, "+d:b:t:vh?", options, NULL)) != -1)
  {
    switch (opt)
    {
    case 'd':
      device = optarg;
      break;
    case 'b':
      {
        int b;

        if (parse_int(optarg, 1, 4000000, &b) < 0)
        {
          die("bad baud rate: %s", optarg);
        }
        baud = b;
        break;
      }
    case 't':
      if (parse_int(optarg, 1, 600000, &timeout_ms) < 0)
      {
        die("bad timeout: %s", optarg);
      }
      break;
    case 'v':
      verbose = 1;
      break;
    case 'C':
      skip_connect = 1;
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
      return 2;
    }
  }

  if (optind >= argc)
  {
    usage(stderr);
    return 2;
  }
  command = argv[optind];
  argc -= optind + 1;
  argv += optind + 1;

  if (strcmp(command, "connect") != 0
    && strcmp(command, "info") != 0 && strcmp(command, "version") != 0
    && strcmp(command, "rssi") != 0 && strcmp(command, "get") != 0
    && strcmp(command, "set") != 0 && strcmp(command, "volume") != 0
    && strcmp(command, "filter") != 0 && strcmp(command, "tail") != 0
    && strcmp(command, "raw") != 0 && strcmp(command, "tones") != 0)
  {
    fprintf(stderr, "%s: unknown command: %s\n", prog, command);
    usage(stderr);
    return 2;
  }
  if ((strcmp(command, "connect") == 0
    || strcmp(command, "info") == 0 || strcmp(command, "version") == 0
    || strcmp(command, "rssi") == 0) && argc != 0)
  {
    die("%s: too many arguments", command);
  }

  /* tones doesn't talk to the module */
  if (strcmp(command, "tones") == 0)
  {
    cmd_tones(argc);
    return 0;
  }

  fd = open_port(device, baud);

  if (strcmp(command, "raw") == 0)
  {
    cmd_raw(fd, argc, argv);
    return 0;
  }

  /* The connect command always connects, even with --skip-connect. */
  if (strcmp(command, "connect") == 0)
  {
    connect(fd);
    close(fd);
    return 0;
  }

  if (!skip_connect)
  {
    connect(fd);
  }

  if (strcmp(command, "info") == 0)
  {
    cmd_info(fd);
  }
  else if (strcmp(command, "version") == 0)
  {
    cmd_version(fd, 0);
  }
  else if (strcmp(command, "rssi") == 0)
  {
    cmd_rssi(fd, 0);
  }
  else if (strcmp(command, "get") == 0)
  {
    cmd_get(fd, argc, argv);
  }
  else if (strcmp(command, "set") == 0)
  {
    cmd_set(fd, argc, argv);
  }
  else if (strcmp(command, "volume") == 0)
  {
    cmd_volume(fd, argc, argv);
  }
  else if (strcmp(command, "filter") == 0)
  {
    cmd_filter(fd, argc, argv);
  }
  else
  {
    cmd_tail(fd, argc, argv);
  }

  close(fd);
  return 0;
}
