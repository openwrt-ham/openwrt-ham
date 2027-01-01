#!/bin/sh
#
# Runs the ham-support package tests against the files in this source tree.
#
# Needs ucode with the fs module; $UCODE overrides the ucode binary (the
# package build uses the target's ucode, see ../run-target-tests.sh).

TESTS="$(cd "$(dirname "$0")" && pwd)"
FILES="$(cd "$TESTS/../files" && pwd)"
UCODE="${UCODE:-ucode}"

if ! command -v "$UCODE" > /dev/null
then
  echo "tests: $UCODE not found, skipping the ham-support tests" >&2
  exit 0
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
export WORK FILES HAM_SUPPORT_ROOT="$WORK/plugin"

failed=0
passed=0

for t in "$TESTS"/*.uc
do
  if $UCODE -L "$TESTS/lib" -L "$FILES/usr/share/ucode" "$t" > "$WORK/out" 2>&1
  then
    passed=$((passed + 1))
  else
    echo "FAIL $(basename "$t")"
    sed 's/^/  /' "$WORK/out"
    failed=$((failed + 1))
  fi
done

echo "ham-support tests: $passed passed, $failed failed"
[ $failed -eq 0 ]
