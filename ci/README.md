# Continuous integration

## Packages

`.github/workflows/package-build.yml` builds the packages with OpenWrt's
[SDK action](https://github.com/openwrt/gh-action-sdk). The OpenWrt release and
the targets are set at the top of the file.

A push to `main` or a pull request builds the packages whose `ham/*/Makefile` it
changes. The pre-commit hook in [BUILDING.md](../BUILDING.md) changes it for each
change to a package. Starting the workflow by hand builds all the packages.

Each package is built in a job of its own for each target. The packages are
artifacts of the workflow run; they are not signed or published.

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
