# Continuous integration

## Packages

`.github/workflows/package-build.yml` builds the packages with OpenWrt's
[SDK action](https://github.com/openwrt/gh-action-sdk). The OpenWrt release and
the targets are set at the top of the file.

A push to `main` or a pull request builds the packages whose `ham/*/Makefile` it
changes. The pre-commit hook in [BUILDING.md](../BUILDING.md) changes it for each
change to a package. Starting the workflow by hand builds all the packages.

Each package is built in a job of its own for each target. The packages are
artifacts of the workflow run; they are not signed.

Builds of `main` are also uploaded to `ghcr.io/openwrt-ham/packages`, with the
tag `<release>-<arch>-<package>-<version>`. List and download them with
[oras](https://oras.land):

    oras repo tags ghcr.io/openwrt-ham/packages
    oras pull ghcr.io/openwrt-ham/packages:25.12-x86_64-libpopt-1.19-r4

## Rust images

The SDK compiles Rust from source, which takes one to three hours. The packages
in `RUST_PACKAGES` in `package-build.yml` are therefore built in an image that
has the SDK and the compiled Rust toolchain,
`ghcr.io/openwrt-ham/sdk-rust:<target>-<release>`.

`.github/workflows/sdk-rust.yml` builds these images from `ci/rust/Dockerfile`.
It is only started by hand.

## A new OpenWrt release

1. Start the `sdk-rust.yml` workflow with the new release and all the targets.
2. Change `RELEASE` in `package-build.yml` and push it.
3. Start the `package-build.yml` workflow by hand.
