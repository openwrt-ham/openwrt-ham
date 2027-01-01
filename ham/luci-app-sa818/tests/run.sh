#!/bin/sh
#
# Runs the luci-app-sa818 tests. The rpcd plugin uses the ucode modules of
# the sa818-uci and ham-support packages next to this one; their tests/
# provide the uci stub and the fake sys/ tree.
#
# Needs ucode with the fs module; $UCODE overrides the ucode binary (the
# package build uses the target's ucode, see ../run-target-tests.sh).

usage() {
  cat <<USAGE
Usage: run.sh [-h]

Runs the luci-app-sa818 tests against the files in the source tree.

  -h  Show this help
USAGE
}

while getopts h opt
do
  case "$opt" in
    h) usage; exit 0 ;;
    *) usage >&2; exit 1 ;;
  esac
done

TESTS="$(cd "$(dirname "$0")" && pwd)"
APP="$(cd "$TESTS/.." && pwd)"
UCI_PKG="$(cd "$APP/../sa818-uci" 2>/dev/null && pwd)"
SUPPORT="$(cd "$APP/../ham-support" 2>/dev/null && pwd)"
UCODE="${UCODE:-ucode}"

if ! command -v "$UCODE" > /dev/null
then
  echo "tests: $UCODE not found, skipping the luci-app-sa818 tests" >&2
  exit 0
fi

if [ -z "$UCI_PKG" ] || [ -z "$SUPPORT" ]
then
  echo "tests: ../sa818-uci or ../ham-support not found, skipping the luci-app-sa818 tests" >&2
  exit 0
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Fake sa818: tones, and info (for probe) that works on every device but /dev/ttyFAIL
cat > "$WORK/sa818" <<'SCRIPT'
#!/bin/sh
if [ "$1" = tones ]
then
  printf 'CTCSS (Hz, code; the codes are the SA818'"'"'s own numbering):\n'
  printf '     67.0  0001\n     71.9  0002\n    250.3  0038\n\n'
  printf 'DCS (add N for normal or I for inverted, e.g. 023N):\n'
  printf '  023 025\n  754\n'
  exit 0
fi
if [ "$2" = /dev/ttyFAIL ]
then
  echo "sa818: AT+DMOCONNECT: no response from the module" >&2
  exit 1
fi
printf 'version=SA818_V4.0\nrssi=58\nbandwidth=25\ntx=145.5000\ntx-tone=88.5\n'
SCRIPT

# Fake sa818-apply: records the arguments; the radio "broken" fails
cat > "$WORK/sa818-apply" <<SCRIPT
#!/bin/sh
echo "\$*" >> "$WORK/apply-calls"
if [ "\$1" = broken ]
then
  echo "sa818-apply: broken: missing option: squelch" >&2
  exit 1
fi
echo "sa818-apply: radio0: done" >&2
SCRIPT

chmod +x "$WORK/sa818" "$WORK/sa818-apply"

cat > "$WORK/config.json" <<'JSON'
{ "radio0": { ".type": "radio", ".index": 0, "usb_port": "1-6", "bandwidth": "25",
              "tx": "145.5000", "rx": "145.5000", "squelch": "4" } }
JSON

export WORK
export SA818="$WORK/sa818" SA818_APPLY="$WORK/sa818-apply"
export SA818_ROOT="$WORK/root" SA818_TEST_CONFIG="$WORK/config.json"

if $UCODE -L "$UCI_PKG/tests/stub" -L "$SUPPORT/tests/lib" -L "$UCI_PKG/files/usr/share/ucode" \
  -L "$SUPPORT/files/usr/share/ucode" \
  "$TESTS/plugin.uc" "$APP/root/usr/share/rpcd/ucode/sa818.uc"
then
  echo "luci-app-sa818 tests: passed"
else
  echo "luci-app-sa818 tests: FAILED"
  exit 1
fi
