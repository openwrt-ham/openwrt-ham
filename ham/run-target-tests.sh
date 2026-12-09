#!/bin/sh
#
# Runs a package's tests with the target's ucode, uci and jshn from the SDK's
# target root, started through the toolchain's musl loader. That only works
# when the build host has the target's architecture; otherwise the tests are
# skipped.
#
# Usage: run-target-tests.sh <command> [<argument>...]
#
# Environment (set by tests.mk):
#   TARGET_ARCH, HOST_ARCH  architectures of the target and the build host
#   TARGET_ROOT             the target root with the built packages
#   TOOLCHAIN_DIR           the toolchain, with the musl loader and libc

if [ "$HOST_ARCH" != "$TARGET_ARCH" ]
then
  echo "tests: can't run $TARGET_ARCH programs on this $HOST_ARCH host, skipping $*" >&2
  exit 0
fi

loader="$(ls "$TOOLCHAIN_DIR"/lib/ld-musl-*.so.1 2> /dev/null | head -n 1)"
if [ -z "$loader" ]
then
  echo "tests: no musl loader in $TOOLCHAIN_DIR, skipping $*" >&2
  exit 0
fi

bin="$(mktemp -d)"
trap 'rm -rf "$bin"' EXIT

libs="$TOOLCHAIN_DIR/lib:$TARGET_ROOT/lib:$TARGET_ROOT/usr/lib"

# wrap <name> <program in the target root>
wrap() {
  [ -x "$TARGET_ROOT$2" ] || return 0
  cat > "$bin/$1" <<EOF
#!/bin/sh
exec "$loader" --library-path "$libs" "$TARGET_ROOT$2" "\$@"
EOF
  chmod +x "$bin/$1"
}

wrap uci /sbin/uci
wrap jshn /usr/bin/jshn

# The target's ucode modules are searched after the caller's -L directories,
# so the tests can replace modules
if [ -x "$TARGET_ROOT/usr/bin/ucode" ]
then
  cat > "$bin/ucode" <<EOF
#!/usr/bin/env bash
paths=()
while [ "\$1" = -L ]
do
  paths+=("\$1" "\$2")
  shift 2
done
exec "$loader" --library-path "$libs" "$TARGET_ROOT/usr/bin/ucode" "\${paths[@]}" -L "$TARGET_ROOT/usr/lib/ucode" "\$@"
EOF
  chmod +x "$bin/ucode"
fi

if [ -f "$TARGET_ROOT/usr/share/libubox/jshn.sh" ]
then
  export SVXLINK_JSHN="$TARGET_ROOT/usr/share/libubox/jshn.sh"
fi

PATH="$bin:$PATH" "$@"
