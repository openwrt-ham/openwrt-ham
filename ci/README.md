# Continuous integration

## Packages

`.github/workflows/package-build.yml` builds the packages with OpenWrt's
[SDK action](https://github.com/openwrt/gh-action-sdk). The OpenWrt release and
the architectures are set at the top of the file.

A push to `main` or a pull request builds the packages whose `ham/*/Makefile` it
changes. The pre-commit hook in [BUILDING.md](../BUILDING.md) changes it for each
change to a package. Starting the workflow by hand builds all the packages.

Each package is built in a job of its own for each architecture. The packages are
artifacts of the workflow run, e.g. `libpopt-25.12-x86_64-1.19-r5.apk`, which
GitHub keeps for 90 days.

## Package repository

Packages built from `main` are also pushed to `ghcr.io/openwrt-ham/packages` by
`ci/push-package`. Pull requests don't push anything.

The repository is the source for publishing the packages, but routers can't
install from it. The packages are not signed and there is no index.

### Tags

Each package has two tags for each architecture:

| Tag | |
|---|---|
| `<package>-<branch>-<arch>-<version>` | one build, e.g. `libpopt-25.12-x86_64-1.19-r5` |
| `<package>-<branch>-<arch>-latest` | the last build, e.g. `libpopt-25.12-x86_64-latest` |

Building a version again moves its tag to the new build.

### Content

A tag has one file, the package with the name OpenWrt gave it, without any
directories. The annotations of the manifest tell how it was built:

| Annotation | Example |
|---|---|
| `org.opencontainers.image.source` | `https://github.com/openwrt-ham/packages` |
| `org.opencontainers.image.revision` | the commit it was built from |
| `org.opencontainers.image.created` | `2026-12-29T10:23:40Z` |
| `io.github.openwrt-ham.release` | `25.12.7` |
| `io.github.openwrt-ham.run` | the workflow run that built it |

Packages that run on all architectures are also pushed once for each of them.

Publishing uses the tags and the file names. The annotations are for information.

### Using it

With [oras](https://oras.land):

```
# List the latest builds
oras repo tags ghcr.io/openwrt-ham/packages | grep -e '-latest$'

# Show the metadata
oras manifest fetch ghcr.io/openwrt-ham/packages:libpopt-25.12-x86_64-latest | jq .annotations

# Download the package
oras pull ghcr.io/openwrt-ham/packages:libpopt-25.12-x86_64-latest
```

To withdraw a build, move the `-latest` tag to an older one. This needs write
access to the repository:

```
oras tag ghcr.io/openwrt-ham/packages:libpopt-25.12-x86_64-1.19-r5 libpopt-25.12-x86_64-latest
```

A package that is removed from `ham/` stays in the repository until its tags are
deleted.

## Publishing

`.github/workflows/publish.yml` publishes the packages to
<https://openwrt-ham.github.io/packages/>, the GitHub Pages site of this
repository. The rest of <https://openwrt-ham.github.io/> is in the
[openwrt-ham.github.io](https://github.com/openwrt-ham/openwrt-ham.github.io)
repository.

`ci/collect-packages` collects the latest build of each package into
`<branch>/<arch>/`, and creates and signs the index of each directory. The
private key is the secret `OPENWRT_HAM_KEY` in the `github-pages` environment.
The public key is `ci/openwrt-ham.pem`. Nothing is published if they don't match.

The workflow runs after each successful build of `main`. Start it by hand after
moving or deleting tags in the package repository.

## Rust images

The SDK compiles Rust from source, which takes one to three hours. The packages
in `RUST_PACKAGES` in `package-build.yml` are therefore built in an image that
has the SDK and the compiled Rust toolchain,
`ghcr.io/openwrt-ham/sdk-rust:<arch>-<release>`.

`.github/workflows/sdk-rust.yml` builds these images from `ci/rust/Dockerfile`.
It is only started by hand.

## New upstream versions

`.github/workflows/check-versions.yml` runs `ci/check-versions` every Monday. It
looks for new versions of the packages with
[nvchecker](https://github.com/lilydjwg/nvchecker), and creates an issue for each
one, e.g. "svxlink: 26.05.2 is available". Close the issue to skip a version, it
is not created again.

`ci/nvchecker.toml` tells where to look. Add new packages there, except those
with their source in this repository.

## A new OpenWrt release

1. Start the `sdk-rust.yml` workflow with the new release and all the architectures.
2. Change `RELEASE` in `package-build.yml` and push it.
3. Start the `package-build.yml` workflow by hand.
