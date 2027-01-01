include $(TOPDIR)/rules.mk

PKG_VERSION:=26.05.2
PKG_RELEASE:=7

LUCI_TITLE:=LuCI support for SvxLink
LUCI_DEPENDS:=+luci-base
# Runtime-only dependency: avoids building svxlink (and alsa/kernel) first.
# The rpcd plugin uses svxlink-uci's generator.
LUCI_EXTRA_DEPENDS:=ham-support (>=0.1.0), svxlink-uci (>=26.05.2)
LUCI_PKGARCH:=all

PKG_LICENSE:=MIT

include $(CURDIR)/../tests.mk

# Must be set before luci.mk, which calls BuildPackage.
define Build/Compile/luci-app-svxlink-tests
	$(call RunTargetTests,./tests/run.sh)
endef
Hooks/Compile/Post += Build/Compile/luci-app-svxlink-tests

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
