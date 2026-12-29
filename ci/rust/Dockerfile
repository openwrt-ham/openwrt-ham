# check=skip=InvalidDefaultArgInFrom

# OpenWrt's SDK image for an architecture, with the Rust toolchain compiled. See
# ../README.md.

# Tag of the SDK image, e.g. x86_64-25.12.6
ARG TAG
FROM ghcr.io/openwrt/sdk:$TAG

LABEL org.opencontainers.image.source=https://github.com/openwrt-ham/openwrt-ham

# The SDK action would run setup.sh to download the SDK again
RUN rm -f setup.sh && \
  sed 's,https://git.openwrt.org/[a-z]*/,https://github.com/openwrt/,' \
    feeds.conf.default > feeds.conf && \
  ./scripts/feeds update -a && \
  ./scripts/feeds install rust && \
  make defconfig

# With the settings of the SDK action, which makes it reuse the result. In one
# layer, so that the sources are not in the image.
RUN make -j"$(nproc)" CONFIG_AUTOREMOVE=y BUILD_LOG=1 \
    package/feeds/packages/rust/host/compile && \
  test -x "$(echo staging_dir/target-*/host/bin/rustc)" && \
  rm -rf dl/rustc* logs
