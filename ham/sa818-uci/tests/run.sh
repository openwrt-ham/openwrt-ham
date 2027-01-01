#!/bin/sh
#
# Runs the sa818-uci package tests against the files in this source tree.
#
# Usage: tests/run.sh [-h]
#
# Needs ucode with the fs module; $UCODE overrides the ucode binary (the
# package build uses the target's ucode, see ../run-target-tests.sh). The uci
# module is replaced by tests/stub/uci.uc.

usage() {
  cat <<USAGE
Usage: run.sh [-h]

Runs the sa818-uci package tests against the files in the source tree.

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
FILES="$(cd "$TESTS/../files" && pwd)"
UCODE="${UCODE:-ucode}"

if ! command -v "$UCODE" > /dev/null
then
  echo "tests: $UCODE not found, skipping the sa818-uci tests" >&2
  exit 0
fi

SUPPORT="$(cd "$TESTS/../../ham-support" && pwd)"
UCODE="$UCODE -L $TESTS/stub -L $SUPPORT/tests/lib -L $FILES/usr/share/ucode -L $SUPPORT/files/usr/share/ucode"
export UCODE TESTS FILES

# glibc's getopt would let ucode take the scripts' options (-t, -n) as its
# own; stop at the script name, like musl on OpenWrt does
POSIXLY_CORRECT=1
export POSIXLY_CORRECT

WORK="$(mktemp -d)"
export WORK
trap 'rm -rf "$WORK"' EXIT

failed=0
passed=0

fail() {
  echo "FAIL $1"
  failed=$((failed + 1))
}

# Unit tests
for t in "$TESTS"/*.uc
do
  if $UCODE "$t" > "$WORK/out" 2>&1
  then
    passed=$((passed + 1))
  else
    fail "$(basename "$t")"
    sed 's/^/  /' "$WORK/out"
  fi
done

# Script tests
for t in "$TESTS"/*.sh
do
  [ "$(basename "$t")" = run.sh ] && continue
  if sh "$t" > "$WORK/out" 2>&1
  then
    passed=$((passed + 1))
  else
    fail "$(basename "$t")"
    sed 's/^/  /' "$WORK/out"
  fi
done

echo "sa818-uci tests: $passed passed, $failed failed"
[ $failed -eq 0 ]
