#!/bin/sh
#
# Runs the luci-app-svxlink tests. The rpcd plugin uses the generator
# library and svxlink-sysinfo from the svxlink-uci package next to this one.

usage() {
  cat <<USAGE
Usage: run.sh [-h]

Runs the luci-app-svxlink tests against the files in the source tree.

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
APP="$TESTS/.."
SVXLINK="$(cd "$APP/../svxlink-uci/files" 2>/dev/null && pwd)"

if ! command -v ucode > /dev/null
then
  echo "tests: ucode not found, skipping the luci-app-svxlink tests" >&2
  exit 0
fi

# The tests need ucode's uci module
if ! ucode -e 'import { cursor } from "uci";' > /dev/null 2>&1
then
  echo "tests: ucode has no uci module, skipping the luci-app-svxlink tests" >&2
  exit 0
fi

if [ -z "$SVXLINK" ]
then
  echo "tests: ../svxlink-uci/files not found, skipping the luci-app-svxlink tests" >&2
  exit 0
fi

export SVXLINK_SYSINFO="sh $SVXLINK/usr/sbin/svxlink-sysinfo"
export SVXLINK_LIB="$SVXLINK/lib/functions/svxlink.sh"
export UCODE="ucode -L $APP/../ham-support/files/usr/share/ucode"

# install_sounds: a small fake voice archive, installed into a temp dir
work="$(mktemp -d)"
trap 'rm -rf "${work:?}"' EXIT

# The scripts run with OpenWrt's sh (busybox ash). jshn.sh needs "export -n",
# which e.g. dash doesn't have; then bash is used as sh.
if ! sh -c 'export -n x' 2> /dev/null && command -v bash > /dev/null
then
  mkdir "$work/bin"
  ln -s "$(command -v bash)" "$work/bin/sh"
  PATH="$work/bin:$PATH"
fi

if command -v curl > /dev/null && command -v bzip2 > /dev/null
then
  mkdir -p "$work/src/en_US-heather-16k"
  echo fake > "$work/src/en_US-heather-16k/test.wav"
  (cd "$work/src" && tar -cf - en_US-heather-16k) | bzip2 > "$work/voice.tar.bz2"
  export SVXLINK_TEST_INSTALL=1
fi

export SVXLINK_INSTALL_SOUNDS="sh $SVXLINK/usr/sbin/svxlink-install-sounds"
export SVXLINK_SOUNDS_DIR="$work/sounds"
export SVXLINK_INSTALL_STATE="$work/state"
export SVXLINK_SOUNDS_URL="file://$work/voice.tar.bz2"

if ucode -L "$SVXLINK/usr/share/ucode" "$TESTS/plugin.uc" \
  "$APP/root/usr/share/rpcd/ucode/svxlink.uc"
then
  echo "luci-app-svxlink tests: passed"
else
  echo "luci-app-svxlink tests: FAILED"
  exit 1
fi
