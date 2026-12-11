# openwrt-ham

Amateur radio software for [OpenWrt](https://openwrt.org/): voice
repeaters and links, radio module control and digital modes. Packaged for
x86 and ARM, from desktop PCs and NUCs to single-board computers like the
Raspberry Pi, with web interfaces in LuCI.

**Status:** work in progress. The packages are in use, but expect changes.

## Packages

- **[SvxLink](packages/svxlink/README.md):** repeater and simplex voice
  services, EchoLink and SvxReflector links.
- **[SA818](packages/sa818/README.md):** configuration of SA818 and SA818S
  radio modules.
- **[VardeFM](packages/vardefm/README.md):** a VARA FM compatible data
  modem for Winlink and BBS programs.

## Why OpenWrt?

Linux distributions made for amateur radio tend to build a lot of their own
code: setup scripts, configuration formats and even their own web
interfaces. That is a lot to maintain, and it makes them inflexible: doing
something the distribution didn't plan for often means working against it.

OpenWrt already has the general parts, maintained by a large project:

- **A web interface**, LuCI, for the whole system: network, Wi-Fi, VPN,
  firewall, services.
- **x86 and ARM:** the same system on desktop PCs, NUCs and single-board
  computers like the Raspberry Pi, besides the routers it is known for.
- **One configuration system**, UCI. Every service is configured the same
  way, from the web interface, the command line or scripts.
- **Easy backup and restore:** the whole configuration is one archive, and
  it is kept when the system is upgraded.
- **Whole-system upgrades:** an upgrade replaces the entire system in one
  step, instead of updating hundreds of packages one by one.
- **Robust storage:** the system is a read-only image with a small writable
  part for the configuration. It copes well with power cuts, and a factory
  reset is a single command. That suits unattended sites like repeaters.
- **Small and low-power:** it boots fast and needs little memory and disk,
  so cheap, low-power hardware is enough.
- **Networking built in:** Wi-Fi, VPN (WireGuard), LTE modems and failover
  between uplinks, useful at remote sites.
- **Basic services built in:** time synchronization (NTP), DHCP, DNS and
  SSH, configured from the web interface like everything else. Accurate time
  matters for logs and digital modes, and the device can serve it to the
  rest of the station.
- **Security updates** for the base system, from a large project.

This project builds on that. The radio software comes as ordinary OpenWrt
packages, configured through UCI and LuCI like the rest of the system,
instead of replacing them.

### Limitations

OpenWrt is not the right choice for everything:

- **No desktop.** It runs services, not graphical programs like WSJT-X or
  Fldigi.
- **Porting takes work.** OpenWrt uses the musl C library and is
  cross-compiled, so some software needs changes before it builds and runs.
- **It is different from Debian.** UCI, the procd service manager and the
  apk package manager take some getting used to for people coming from
  Debian or Raspberry Pi OS.
- **Raspberry Pi extras are less supported.** HATs, device tree overlays
  and I2S audio are less documented than on Raspberry Pi OS.

## Installation

Binary packages are provided for OpenWrt 25.12 on:

- `x86_64`: desktop PCs, NUCs and other x86 computers
- `aarch64`: single-board computers like the Raspberry Pi

They are in a package repository with one directory per OpenWrt release and
architecture. Run these commands on the OpenWrt device.

Add the key the repository is signed with:

```sh
wget -O /etc/apk/keys/openwrt-ham.pem https://openwrt-ham.github.io/packages/openwrt-ham.pem
```

Add the repository for the device's release and architecture:

```sh
. /etc/openwrt_release
echo "https://openwrt-ham.github.io/packages/${DISTRIB_RELEASE%.*}/$DISTRIB_ARCH/packages.adb" \
  > /etc/apk/repositories.d/openwrt-ham.list
apk update
```

Then install the packages you need, as described on their pages. Updates
come with the normal `apk upgrade`.

OpenWrt can also run in a virtual machine, with the radio's USB devices
passed through; see [OPENWRT_IN_VM.md](OPENWRT_IN_VM.md).

## Building

See [BUILDING.md](BUILDING.md).

## Source and issues

The source is at
[github.com/openwrt-ham/openwrt-ham](https://github.com/openwrt-ham/openwrt-ham).
Report problems and ideas in its issue tracker.

## License

The code in this repository is licensed under the MIT license. The packaged
software, such as SvxLink and VardeFM, keeps its own license.
