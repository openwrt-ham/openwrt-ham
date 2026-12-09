#!/bin/sh
#
# Runs the svxlink-uci package tests against the files in this source tree.
#
# Usage: tests/run.sh [-h]
#
# Needs ucode with the uci module (/usr/bin/ucode on OpenWrt).

usage() {
  cat <<USAGE
Usage: run.sh [-h]

Runs the svxlink-uci package tests against the files in the source tree.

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
FILES="$TESTS/../files"
UCODE="ucode -L $FILES/usr/share/ucode"

if ! command -v ucode > /dev/null
then
  echo "tests: ucode not found, skipping the svxlink-uci tests" >&2
  exit 0
fi

# The tests need ucode's uci module
if ! ucode -e 'import { cursor } from "uci";' > /dev/null 2>&1
then
  echo "tests: ucode has no uci module, skipping the svxlink-uci tests" >&2
  exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# The scripts run with OpenWrt's sh (busybox ash). jshn.sh needs "export -n",
# which e.g. dash doesn't have; then bash is used as sh.
if ! sh -c 'export -n x' 2> /dev/null && command -v bash > /dev/null
then
  mkdir "$work/bin"
  ln -s "$(command -v bash)" "$work/bin/sh"
  PATH="$work/bin:$PATH"
fi

failed=0
passed=0

fail() {
  echo "FAIL $1"
  failed=$((failed + 1))
}

# Generator cases: tests/cases/<name>/svxlink is a UCI config, with either
# expected.conf (the generated svxlink.conf) or expected.err (the error)
for dir in "$TESTS"/cases/*/
do
  name="$(basename "$dir")"
  rm -rf "$work/uci"
  mkdir "$work/uci"
  cp "$dir/svxlink" "$work/uci/svxlink"

  UCI_CONFIG_DIR="$work/uci" $UCODE "$FILES/usr/sbin/svxlink-uci2conf" \
    > "$work/out" 2> "$work/err"
  rc=$?

  if [ -f "$dir/expected.conf" ]
  then
    if [ $rc -ne 0 ]
    then
      fail "$name: exit code $rc: $(cat "$work/err")"
    elif ! cmp -s "$dir/expected.conf" "$work/out"
    then
      fail "$name: output differs from expected.conf"
      awk 'NR==FNR { a[FNR]=$0; n=FNR; next }
           a[FNR] != $0 { print "  line " FNR ": expected [" a[FNR] "] got [" $0 "]" }
           { m=FNR }
           END { if (n != m) print "  expected " n " lines, got " m }' \
        "$dir/expected.conf" "$work/out"
    else
      passed=$((passed + 1))
    fi
  else
    expected="svxlink-uci2conf: $(cat "$dir/expected.err")"
    if [ $rc -eq 0 ]
    then
      fail "$name: expected an error, got exit code 0"
    elif [ "$(cat "$work/err")" != "$expected" ]
    then
      fail "$name: expected error [$expected], got [$(cat "$work/err")]"
    else
      passed=$((passed + 1))
    fi
  fi
done

# Shell tests
for t in "$TESTS"/*.sh
do
  [ "$(basename "$t")" = run.sh ] && continue
  if sh "$t" > "$work/out" 2>&1
  then
    passed=$((passed + 1))
  else
    fail "$(basename "$t")"
    sed "s/^/  /" "$work/out"
  fi
done

# Unit tests
for t in "$TESTS"/*.uc
do
  if $UCODE "$t" > "$work/out" 2>&1
  then
    passed=$((passed + 1))
  else
    fail "$(basename "$t")"
    sed 's/^/  /' "$work/out"
  fi
done

echo "svxlink-uci tests: $passed passed, $failed failed"
[ $failed -eq 0 ]
