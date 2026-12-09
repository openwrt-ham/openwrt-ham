#!/bin/sh
#
# Tests sa818-apply and sa818-scan end to end: a fake sys/, dev/ and proc/
# tree (tests/lib/fake_sys.uc), the uci stub with a JSON config, and a fake
# sa818 that records its arguments. Run by tests/run.sh, which sets UCODE,
# TESTS, FILES and WORK.

set -u

root="$WORK/scripts"
calls="$WORK/calls"
failed=0

fail() {
  echo "FAIL $1"
  failed=1
}

# check <name> <expected file> <actual file>
check() {
  if ! diff -u "$2" "$3" > "$WORK/diff"
  then
    fail "$1"
    sed 's/^/  /' "$WORK/diff"
  fi
}

$UCODE -e "import { build } from 'fake_sys'; build('$root');" || exit 1

# Fake sa818: records the arguments; fails if one of them is "fail"
cat > "$WORK/sa818" <<EOF
#!/bin/sh
echo "\$*" >> "$calls"
for a in "\$@"
do
  if [ "\$a" = fail ]
  then
    echo "sa818: AT+DMOSETVOLUME=fail: the module rejected the command" >&2
    exit 1
  fi
done
case " \$* " in
  *" --dry-run "*) echo "AT for \$*" ;;
esac
exit 0
EOF
chmod +x "$WORK/sa818"

cat > "$WORK/config.json" <<'EOF'
{
  "radio0": { ".type": "radio", ".index": 0, "usb_port": "1-6", "bandwidth": "12.5",
              "tx": "433.5000", "rx": "433.5000", "squelch": "4", "volume": "6" },
  "radio1": { ".type": "radio", ".index": 1, "usb_id": "1a86:7523", "bandwidth": "25",
              "tx": "145.6500", "rx": "145.0500", "squelch": "2" },
  "aioc":   { ".type": "radio", ".index": 2, "usb_port": "1-4", "bandwidth": "25",
              "tx": "145.5000", "rx": "145.5000", "squelch": "0", "volume": "fail" },
  "off":    { ".type": "radio", ".index": 3, "enabled": "0", "usb_port": "1-1.3",
              "bandwidth": "25", "tx": "145.5000", "rx": "145.5000", "squelch": "0" }
}
EOF

export SA818="$WORK/sa818" SA818_ROOT="$root" SA818_TEST_CONFIG="$WORK/config.json"

# apply <args...>: runs sa818-apply; output in $WORK/stdout, $WORK/stderr,
# exit code in $rc, sa818 calls in $calls
apply() {
  rm -f "$calls"
  touch "$calls"
  $UCODE "$FILES/usr/sbin/sa818-apply" "$@" > "$WORK/stdout" 2> "$WORK/stderr"
  rc=$?
}

# expect_rc <name> <expected exit code>
expect_rc() {
  [ "$rc" = "$2" ] || fail "$1: exit code $rc, expected $2: $(cat "$WORK/stderr")"
}

# All radios
apply
expect_rc "apply all" 1
cat > "$WORK/expected" <<'EOF'
-d /dev/ttyUSB0 set bandwidth=12.5 tx=433.5000 rx=433.5000 tx-tone=none squelch=4 rx-tone=none
-d /dev/ttyUSB0 --no-connect volume 6
-d /dev/ttyACM0 set bandwidth=25 tx=145.5000 rx=145.5000 tx-tone=none squelch=0 rx-tone=none
-d /dev/ttyACM0 --no-connect volume fail
EOF
check "apply all: sa818 calls" "$WORK/expected" "$calls"
cat > "$WORK/expected" <<'EOF'
sa818-apply: radio0: programming the module on /dev/ttyUSB0
sa818-apply: radio0: done
sa818-apply: radio1: usb_id 1a86:7523 matches several ports: ttyUSB0 (usb_port 1-6), ttyUSB1 (usb_port 1-1.3)
sa818-apply: aioc: programming the module on /dev/ttyACM0
sa818-apply: aioc: sa818: AT+DMOSETVOLUME=fail: the module rejected the command
sa818-apply: off: disabled
EOF
check "apply all: messages" "$WORK/expected" "$WORK/stderr"
[ -f "$root/var/lock/sa818-apply.lock" ] || fail "apply all: no lock file"

# Dry run: sa818 --dry-run output on stdout
apply -n radio0
expect_rc "dry run" 0
cat > "$WORK/expected" <<'EOF'
# radio0: /dev/ttyUSB0
AT for -d /dev/ttyUSB0 --dry-run set bandwidth=12.5 tx=433.5000 rx=433.5000 tx-tone=none squelch=4 rx-tone=none
AT for -d /dev/ttyUSB0 --dry-run --no-connect volume 6
EOF
check "dry run: output" "$WORK/expected" "$WORK/stdout"

# Hotplug: only the radio on that tty
apply --tty ttyUSB0
expect_rc "tty" 0
cat > "$WORK/expected" <<'EOF'
-d /dev/ttyUSB0 set bandwidth=12.5 tx=433.5000 rx=433.5000 tx-tone=none squelch=4 rx-tone=none
-d /dev/ttyUSB0 --no-connect volume 6
EOF
check "tty: sa818 calls" "$WORK/expected" "$calls"

apply -t /dev/ttyUSB1
expect_rc "tty, only a disabled radio" 0
[ -s "$calls" ] && fail "tty, only a disabled radio: sa818 was called"
[ -s "$WORK/stderr" ] && fail "tty, only a disabled radio: messages: $(cat "$WORK/stderr")"

apply --tty ttyS5
expect_rc "tty, nothing configured" 0
[ -s "$calls" ] && fail "tty, nothing configured: sa818 was called"

# Named radios
apply nope
expect_rc "unknown radio" 1
grep -qx 'sa818-apply: nope: no such radio' "$WORK/stderr" || fail "unknown radio: $(cat "$WORK/stderr")"

# Options
apply -h
expect_rc "-h" 0
grep -q '^Usage: sa818-apply' "$WORK/stdout" || fail "-h: no usage"
apply -x
expect_rc "bad option" 1
apply -t
expect_rc "-t without a tty" 1

# sa818-scan
$UCODE "$FILES/usr/sbin/sa818-scan" > "$WORK/stdout" 2> "$WORK/stderr" || fail "scan: $(cat "$WORK/stderr")"
head -n 1 "$WORK/stdout" | grep -q '^DEVICE  *AGE  *USB_PORT  *USB_ID  *PRODUCT  *NOTE$' || fail "scan: header"
grep -q '^/dev/ttyUSB0 .* 1-6  *1a86:7523  *USB Serial  *radio radio0$' "$WORK/stdout" || fail "scan: ttyUSB0"
grep -q '^/dev/ttyUSB1 .* 1-1\.3  *1a86:7523  *USB Serial  *radio radio1, off$' "$WORK/stdout" \
  && fail "scan: ttyUSB1 claimed by radio1, which is ambiguous"
grep -q '^/dev/ttyUSB1 .* radio off$' "$WORK/stdout" || fail "scan: ttyUSB1"
grep -q '^/dev/ttyACM0 .* radio aioc; in use by picocom (1234)$' "$WORK/stdout" || fail "scan: ttyACM0"
grep -q '^/dev/ttyS0 .* console$' "$WORK/stdout" || fail "scan: ttyS0"
grep -q 'ttyS1\|tty1 ' "$WORK/stdout" && fail "scan: lists ports it should leave out"
[ "$(wc -l < "$WORK/stdout")" -eq 5 ] || fail "scan: expected 5 lines"
[ $failed -eq 0 ] || sed 's/^/  /' "$WORK/stdout"

$UCODE "$FILES/usr/sbin/sa818-scan" -j > "$WORK/stdout" 2> "$WORK/stderr" || fail "scan -j: $(cat "$WORK/stderr")"
$UCODE -e "
  import { readfile } from 'fs';
  let l = json(readfile('$WORK/stdout'));
  let u = filter(l, (p) => p.name == 'ttyUSB0')[0];
  exit(length(l) == 4 && u.usb_port == '1-6' && u.usb_id == '1a86:7523'
    && u.radios[0] == 'radio0' && type(u.ctime) == 'int' ? 0 : 1);
" || fail "scan -j: $(cat "$WORK/stdout")"

exit $failed
