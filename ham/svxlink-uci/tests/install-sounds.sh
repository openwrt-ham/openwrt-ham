#!/bin/sh
#
# Tests svxlink-install-sounds with a small fake voice archive served from
# a file:// URL: foreground install, reinstall, background job and status,
# and a failing download that must leave the old installation in place.

FILES="$(cd "$(dirname "$0")/../files" && pwd)"
S="$FILES/usr/sbin/svxlink-install-sounds"
W="$(mktemp -d)"
trap 'rm -rf "${W:?}"' EXIT

for tool in curl bzip2
do
  if ! command -v $tool > /dev/null
  then
    echo "install-sounds: $tool not found, skipping"
    exit 0
  fi
done

fail() {
  echo "FAIL: $*"
  [ -f "$W/state.log" ] && sed 's/^/  log: /' "$W/state.log"
  exit 1
}

# wait_job: wait for the background job to finish, print its state line
wait_job() {
  local i=0
  while [ "$(sh "$S" -S | head -n 1)" = running ] && [ $i -lt 30 ]
  do
    sleep 1
    i=$((i + 1))
  done
  sh "$S" -S | head -n 1
}

mkdir -p "$W/src/en_US-heather-16k/Core"
echo "fake" > "$W/src/en_US-heather-16k/Core/test.wav"
(cd "$W/src" && tar -cf - en_US-heather-16k) | bzip2 > "$W/voice.tar.bz2"

export SVXLINK_SOUNDS_DIR="$W/sounds"
export SVXLINK_INSTALL_STATE="$W/state"
export SVXLINK_SOUNDS_URL="file://$W/voice.tar.bz2"

# Foreground install
sh "$S" > /dev/null 2>&1 || fail "foreground install failed"
[ -f "$W/sounds/en_US-heather-16k/Core/test.wav" ] || fail "voice not installed"
[ "$(readlink "$W/sounds/en_US")" = en_US-heather-16k ] || fail "en_US link missing"

# No background job yet
[ "$(sh "$S" -S | head -n 1)" = none ] || fail "status should be none"

# Background reinstall replaces the old installation
touch "$W/sounds/en_US-heather-16k/OLD"
sh "$S" -b > /dev/null || fail "background start failed"
state="$(wait_job)"
[ "$state" = "finished 0" ] || fail "background job: $state"
[ ! -e "$W/sounds/en_US-heather-16k/OLD" ] || fail "old installation not replaced"

# A failing download keeps the old installation
touch "$W/sounds/en_US-heather-16k/OLD"
export SVXLINK_SOUNDS_URL="file://$W/missing.tar.bz2"
sh "$S" -b > /dev/null || fail "background start failed"
state="$(wait_job)"
case "$state" in
  "finished 0") fail "failing download reported success" ;;
  finished*) ;;
  *) fail "unexpected state: $state" ;;
esac
[ -e "$W/sounds/en_US-heather-16k/OLD" ] || fail "old installation lost on failed download"
[ -z "$(ls -A "$W/sounds" | grep '^\.install-')" ] || fail "staging directory left behind"

echo "svxlink-install-sounds: ok"
