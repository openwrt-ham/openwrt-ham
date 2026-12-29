# Building

Download the OpenWrt SDK, e.g. `openwrt-sdk-25.12.7-x86-64_*.tar.zst` from
[downloads.openwrt.org](https://downloads.openwrt.org/releases/25.12.7/targets/x86/64/),
unpack it and link to it as `sdk` in this directory. Then:

```
ham_feed=$(pwd)/ham

cd sdk
cp feeds.conf.default feeds.conf
printf '%s\n' "src-link ham $ham_feed" >> feeds.conf

./scripts/feeds update -a
./scripts/feeds install -p ham -a

make menuconfig # disable "build all packages"
make package/feeds/ham/svxlink/compile V=sc
```

Add `NO_DEPS=1` to skip the dependencies once they are built.

## Continuous integration

GitHub Actions builds the packages a commit changes, and pushes the ones built
from `main` to `ghcr.io/openwrt-ham/packages`. They are then published to
<https://openwrt-ham.github.io/packages/>. See [ci/README.md](ci/README.md).

## Automatic PKG_RELEASE maintenance

A git hook gives each commit that changes a package a new `PKG_RELEASE`.
Install it once in each clone:

```
ln -s ../../bin/pre-commit-pkg_version .git/hooks/pre-commit
```

Then commit as usual. The hook updates the release of the packages the
commit changes and includes it in the commit:

```
$ git commit -m "luci: Better HTML generation"
luci-app-sa818: PKG_RELEASE 2 -> 3
```

A new `PKG_VERSION` starts at release 1. Amending a commit bumps the release
again; use `git commit --amend --no-verify` to keep it. To commit without the
hook, use `git commit --no-verify` or set `OPENWRT_HAM_NO_RELEASE_BUMP=1`. The hook's
tests run with `bin/test-pre-commit-pkg_version`.

See [pkg_release_update.md](pkg_release_update.md) for the details.
