# openwrt-ham packages

The OpenWrt packages of [openwrt-ham](https://openwrt-ham.github.io/), amateur
radio software for OpenWrt. See the home page for what the project is about, and
for how to install and use the packages.

## Packages

| Package | Description |
|---|---|
| `svxlink` | [SvxLink](https://openwrt-ham.github.io/docs/svxlink/) repeater software |
| `svxlink-uci` | UCI configuration, init script and tools for SvxLink |
| `luci-app-svxlink` | SvxLink in the web interface |
| `sa818` | Command line tool for [SA818](https://openwrt-ham.github.io/docs/sa818/) radio modules |
| `sa818-uci` | UCI configuration for SA818 radio modules |
| `luci-app-sa818` | SA818 in the web interface |
| `luci-app-rigctld` | Hamlib's `rigctld` in the web interface |
| `ham-support` | Hardware detection shared by the packages above |
| `vardefm` | [VardeFM](https://openwrt-ham.github.io/docs/vardefm/) data modem for FM radios |
| `libgsm`, `libpopt`, `libsigcxx` | Libraries for SvxLink |

The packages are in `ham/`, which is an OpenWrt feed.

## Development

- [BUILDING.md](BUILDING.md): building the packages with the OpenWrt SDK
- [OPENWRT_IN_VM.md](OPENWRT_IN_VM.md): running OpenWrt in a virtual machine, with
  the radio's USB devices passed through
- [ci/README.md](ci/README.md): automatic builds and publishing

Report problems and ideas in the
[issue tracker](https://github.com/openwrt-ham/packages/issues).

## License

The code in this repository is licensed under the MIT license. The packaged
software, such as SvxLink and VardeFM, keeps its own license.
