#!/bin/sh
#
# Tests svxlink-import with svxlink's stock configuration (tests/stock,
# copied from svxlink 26.05.2: svxlink.conf and the svxlink.d it uses as
# CFG_DIR):
#
# - the UCI output matches tests/import-expected.uci
# - uci import accepts it
# - the svxlink.conf generated from it matches tests/import-expected.conf

TESTS="$(cd "$(dirname "$0")" && pwd)"
FILES="$TESTS/../files"
UCODE="ucode -L $FILES/usr/share/ucode"
W="$(mktemp -d)"
trap 'rm -rf "${W:?}"' EXIT

if ! command -v uci > /dev/null
then
  echo "import: uci not found, skipping"
  exit 0
fi

fail() {
  echo "FAIL: $*"
  exit 1
}

# compare <expected> <got>
compare() {
  cmp -s "$1" "$2" && return 0
  echo "FAIL: $2 differs from $(basename "$1")"
  awk 'NR==FNR { a[FNR]=$0; n=FNR; next }
       a[FNR] != $0 { print "  line " FNR ": expected [" a[FNR] "] got [" $0 "]" }
       { m=FNR }
       END { if (n != m) print "  expected " n " lines, got " m }' "$1" "$2" | head -20
  exit 1
}

$UCODE "$FILES/usr/sbin/svxlink-import" "$TESTS/stock/svxlink.conf" > "$W/svxlink.uci" 2> "$W/notes" ||
  fail "import failed: $(cat "$W/notes")"
compare "$TESTS/import-expected.uci" "$W/svxlink.uci"

grep -q "CFG_DIR" "$W/svxlink.uci" && fail "CFG_DIR must not be imported"

mkdir "$W/uci" "$W/save"
# Without a config name, like in the usage: the output names it
uci -c "$W/uci" -t "$W/save" import < "$W/svxlink.uci" || fail "uci import failed"

UCI_CONFIG_DIR="$W/uci" $UCODE "$FILES/usr/sbin/svxlink-uci2conf" > "$W/svxlink.conf" ||
  fail "generating failed"
compare "$TESTS/import-expected.conf" "$W/svxlink.conf"

echo "svxlink-import: ok"
