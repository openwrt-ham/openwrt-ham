#!/bin/sh
#
# Copies the ham packages built in the SDK to the package repository site,
# as packages/<release>/<arch>/, with the public key the index is signed
# with as packages/openwrt-ham.pem.

usage() {
  cat <<EOF
Usage: publish-packages.sh [-h] [-f] [-s SDK] [SITE]

Copies the packages and the signed index (packages.adb) from
SDK/bin/packages/<arch>/ham to SITE/packages/<release>/<arch>/, replacing the
packages that were there, and the SDK's public key to
SITE/packages/openwrt-ham.pem. <release> is the SDK's OpenWrt release without
the service release, e.g. 25.12.

The index must be signed with the SDK's public-key.pem. A different key than
the one already published is only accepted with -f: devices only trust the
key they have installed.

  -s SDK  the OpenWrt SDK (default: sdk in the repository)
  -f      replace a published key with a different one
  -h      show this help

SITE defaults to openwrt-ham.github.io next to the repository.
EOF
}

die() {
  echo "publish-packages: $*" >&2
  exit 1
}

repo="$(cd "$(dirname "$0")/.." && pwd)"
sdk="$repo/sdk"
force=0

while getopts hfs: opt
do
  case "$opt" in
    h) usage; exit 0 ;;
    f) force=1 ;;
    s) sdk="$OPTARG" ;;
    *) usage >&2; exit 1 ;;
  esac
done
shift $((OPTIND - 1))

[ $# -le 1 ] || {
  usage >&2
  exit 1
}
site="${1:-$(dirname "$repo")/openwrt-ham.github.io}"

[ -f "$sdk/include/version.mk" ] && [ -f "$sdk/.config" ] || die "$sdk is not a configured OpenWrt SDK"
[ -d "$site/.git" ] || die "$site is not a git repository"

version="$(sed -n 's/^CONFIG_VERSION_NUMBER="\(.*\)"$/\1/p' "$sdk/.config")"
if [ -z "$version" ]
then
  version="$(sed -n 's/^VERSION_NUMBER:=$(if $(VERSION_NUMBER),$(VERSION_NUMBER),\(.*\))$/\1/p' "$sdk/include/version.mk")"
fi
release="${version%.*}"
echo "$release" | grep -qE '^[0-9]+\.[0-9]+$' || die "can't find the OpenWrt release of the SDK (version: '$version')"

arch="$(sed -n 's/^CONFIG_TARGET_ARCH_PACKAGES="\(.*\)"$/\1/p' "$sdk/.config")"
[ -n "$arch" ] || die "can't find the package architecture in $sdk/.config"

src="$sdk/bin/packages/$arch/ham"
[ -f "$src/packages.adb" ] || die "no $src/packages.adb, build package/index first"

key="$sdk/public-key.pem"
[ -f "$key" ] || die "no $key"

keys="$(mktemp -d)"
trap 'rm -rf "$keys"' EXIT
cp "$key" "$keys/openwrt-ham.pem"
"$sdk/staging_dir/host/bin/apk" --keys-dir "$keys" verify "$src/packages.adb" > /dev/null ||
  die "$src/packages.adb is not signed with $key"

published="$site/packages/openwrt-ham.pem"
if [ -f "$published" ] && ! cmp -s "$key" "$published" && [ $force = 0 ]
then
  die "$key differs from the published $published; use -f to replace it"
fi

dest="$site/packages/$release/$arch"
mkdir -p "$dest" || exit 1
rm -f "$dest"/*.apk "$dest/packages.adb" "$dest/index.json"
cp "$src"/*.apk "$src/packages.adb" "$src/index.json" "$dest/" || exit 1
cp "$key" "$published" || exit 1

echo "Published $(ls "$dest"/*.apk | wc -l) packages to $dest"
