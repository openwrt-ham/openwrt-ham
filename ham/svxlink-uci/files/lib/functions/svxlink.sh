# Shared shell functions for luci-app-svxlink. Source this file.
#
# A USB radio interface (e.g. CM108) is one USB device with a sound card
# and a HID part. Both sit under the same USB device in sysfs:
#
#   /sys/devices/.../1-1                                     USB device
#   /sys/devices/.../1-1/1-1:1.0/sound/card1                 ALSA card
#   /sys/devices/.../1-1/1-1:1.3/0003:0D8C:013C.0001/hidraw/hidraw0

# For testing: a fake root containing sys/, dev/ and proc/
SVXLINK_ROOT="${SVXLINK_ROOT:-}"

# svxlink_usb_device <sysfs path>: print the USB device that <sysfs path>
# is part of. Fails if it is not part of a USB device.
svxlink_usb_device() {
  local dev="$1"

  while [ -n "$dev" ] && [ "$dev" != "$SVXLINK_ROOT/sys" ]
  do
    if [ -f "$dev/idVendor" ]
    then
      echo "$dev"
      return 0
    fi
    dev="${dev%/*}"
  done
  return 1
}

# svxlink_usb_describe <usb device dir>: "0d8c:013c C-Media USB Audio Device (1-1)"
svxlink_usb_describe() {
  local vendor product manufacturer name

  vendor="$(cat "$1/idVendor" 2>/dev/null)"
  product="$(cat "$1/idProduct" 2>/dev/null)"
  manufacturer="$(cat "$1/manufacturer" 2>/dev/null)"
  name="$(cat "$1/product" 2>/dev/null)"
  echo "$vendor:$product${manufacturer:+ $manufacturer}${name:+ $name} (${1##*/})"
}

# svxlink_usb_sound_card <usb device dir>: print the sysfs dir of the sound
# card on the USB device. Fails if there is none.
svxlink_usb_sound_card() {
  local card

  card="$(ls -d "$1"/*/sound/card[0-9]* 2>/dev/null | head -n 1)"
  [ -n "$card" ] || return 1
  echo "$card"
}

# svxlink_usb_hidraws <usb device dir>: print the sysfs dirs of the hidraw
# devices on the USB device, one per line
svxlink_usb_hidraws() {
  local h

  for h in "$1"/*/*/hidraw/hidraw[0-9]*
  do
    [ -e "$h" ] && echo "$h"
  done
}

# svxlink_card_id <card dir or number>: print the ALSA id of the card
svxlink_card_id() {
  cat "$SVXLINK_ROOT/proc/asound/card${1##*/card}/id" 2>/dev/null
}

# svxlink_card_describe <card dir>: "card 1 (Device)"
svxlink_card_describe() {
  local n="${1##*/card}" id

  id="$(svxlink_card_id "$n")"
  echo "card $n${id:+ ($id)}"
}
