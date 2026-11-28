#!/bin/sh
#
# Tests svxlink-sysinfo against a fake sysfs/proc/dev tree with a CM108
# style USB radio interface (sound card + hidraw on the same USB device),
# a USB keyboard (hidraw without sound card), and installed sounds.

FILES="$(cd "$(dirname "$0")/../files" && pwd)"
R="$(mktemp -d)"
trap 'rm -rf "${R:?}"' EXIT

export SVXLINK_ROOT="$R" SVXLINK_LIB="$FILES/lib/functions/svxlink.sh"

usb="$R/sys/devices/pci0000:00/0000:00:14.0/usb1"
mkdir -p "$usb/1-1/1-1:1.3/0003:0D8C:013C.0001/hidraw/hidraw0" \
  "$usb/1-1/1-1:1.0/sound/card1" \
  "$usb/1-2/1-2:1.0/0003:046D:C31C.0003/hidraw/hidraw2" \
  "$R/sys/class/hidraw" "$R/dev" "$R/proc/asound/card1" \
  "$R/usr/share/svxlink/sounds/en_US-heather-16k"
echo 0d8c > "$usb/1-1/idVendor"
echo 013c > "$usb/1-1/idProduct"
echo C-Media > "$usb/1-1/manufacturer"
echo "USB PnP Sound Device" > "$usb/1-1/product"
echo 046d > "$usb/1-2/idVendor"
echo c31c > "$usb/1-2/idProduct"
echo Device > "$R/proc/asound/card1/id"
ln -s ../../devices/pci0000:00/0000:00:14.0/usb1/1-1/1-1:1.3/0003:0D8C:013C.0001/hidraw/hidraw0 "$R/sys/class/hidraw/hidraw0"
ln -s ../../devices/pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.0/0003:046D:C31C.0003/hidraw/hidraw2 "$R/sys/class/hidraw/hidraw2"
ln -s en_US-heather-16k "$R/usr/share/svxlink/sounds/en_US"
touch "$R/dev/ttyS0" "$R/dev/ttyUSB0" "$R/dev/gpiochip0"
cat > "$R/proc/asound/cards" <<CARDS
 0 [I82801AAICH     ]: ICH - Intel 82801AA-ICH
                      Intel 82801AA-ICH with AD1980 at irq 21
 1 [Device         ]: USB-Audio - USB PnP Sound Device
                      C-Media Electronics Inc. USB PnP Sound Device at usb-0000:00:14.0-1, full speed
CARDS

expected='{ "cards": [ { "number": "0", "id": "I82801AAICH", "description": "ICH - Intel 82801AA-ICH" }, { "number": "1", "id": "Device", "description": "USB-Audio - USB PnP Sound Device" } ], "hidraw": [ { "device": "\/dev\/hidraw0", "card": "Device", "usb": "0d8c:013c C-Media USB PnP Sound Device (1-1)" }, { "device": "\/dev\/hidraw2", "card": "", "usb": "046d:c31c (1-2)" } ], "serial": [ "\/dev\/ttyS0", "\/dev\/ttyUSB0" ], "gpiochips": [ "\/dev\/gpiochip0" ], "languages": [ { "name": "en_US", "target": "en_US-heather-16k" }, { "name": "en_US-heather-16k" } ], "sound_packages": [ ] }'

got="$(sh "$FILES/usr/sbin/svxlink-sysinfo" -j)"
if [ "$got" != "$expected" ]
then
  echo "svxlink-sysinfo -j output differs"
  echo "  expected: $expected"
  echo "  got:      $got"
  exit 1
fi

# The readable output must contain the HID device paired with its card
if ! sh "$FILES/usr/sbin/svxlink-sysinfo" | grep -q "/dev/hidraw0  sound card: Device"
then
  echo "svxlink-sysinfo readable output lacks the hidraw0/Device pairing"
  exit 1
fi

echo "svxlink-sysinfo: ok"
