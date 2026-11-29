include $(TOPDIR)/rules.mk

LUCI_TITLE:=LuCI support for SvxLink
LUCI_DEPENDS:=+luci-base
# Runtime-only dependency: avoids building svxlink (and alsa/kernel) first.
# svxlink-uci depends on svxlink.
LUCI_EXTRA_DEPENDS:=svxlink-uci (>=0)
LUCI_PKGARCH:=all

PKG_LICENSE:=GPL-2.0-or-later

# Run the tests after compiling. Must be set before luci.mk, which calls
# BuildPackage. tests/run.sh skips them if ucode isn't available.
define Build/Compile/luci-app-svxlink-tests
	./tests/run.sh
endef
Hooks/Compile/Post += Build/Compile/luci-app-svxlink-tests

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
