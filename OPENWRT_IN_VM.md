# Download OpenWrt image

Run this:

```
VERSION=25.12.7
BASE=https://downloads.openwrt.org/releases/$VERSION/targets/x86/64

wget "$BASE/openwrt-$VERSION-x86-64-generic-ext4-combined.img.gz"

gunzip openwrt-*.img.gz

qemu-img convert -f raw -O qcow2 \
  openwrt-*.img \
  openwrt.qcow2

sudo mv openwrt.qcow2 /var/lib/libvirt/images/
```

# Create new VM

Use these instructions if you're using Virtual Machine Manager
(`virt-manager`):

* Create a new VM.
* Use "Manual Install"
* Select "Generic Linux 2024"
* Give an appropriate amount of RAM and cores. For example 8192 and 4
  cores.
* Make a decently sized root disk. 20G should be ok for development
  and select the imported disk image.
* Boot!

In order to be able to connect to the VM, it is useful to connect the
interface directly to your LAN. This means that the NAT interface
should not be used, and it should bridge to the host's interface that
has a physical cable.

# Initial configuration

## Configure network

Disable the static IP configuration and built-in DHCP/DNS server:

```
uci set network.lan.proto='dhcp'
uci -q delete network.lan.ipaddr
uci set dhcp.lan.ignore='1'

uci changes
uci commit

/etc/init.d/network restart
/etc/init.d/dnsmasq restart
```

## Configure hostname

This is useful if you have multiple instances:

```
uci set system.@system[0].hostname='buildwrt'
uci commit system
/etc/init.d/system reload
```

## Update packages

Run `apk update` to refresh the package indexes and `apk upgrade` to
upgrade all of them.

## Install useful packages

```
apk add shadow-useradd
apk add bash

apk add kmod-fs-nfs-v4
modprobe nfsv4

apk add kmod-usb-audio
```
