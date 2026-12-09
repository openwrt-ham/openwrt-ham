include $(TOPDIR)/rules.mk

include $(CURDIR)/../version.mk

PKG_VERSION:=$(SVXLINK_VERSION)
PKG_RELEASE:=$(SVXLINK_RELEASE)
PKG_FILE_DEPENDS += $(CURDIR)/../version.mk

LUCI_TITLE:=LuCI support for SvxLink
LUCI_DEPENDS:=+luci-base
# Runtime-only dependency: avoids building svxlink (and alsa/kernel) first.
# The rpcd plugin uses svxlink-uci's generator, so it must be the same release.
LUCI_EXTRA_DEPENDS:=svxlink-uci (=$(SVXLINK_VERSION)-r$(SVXLINK_RELEASE))
LUCI_PKGARCH:=all

PKG_LICENSE:=GPL-2.0-or-later

include $(CURDIR)/../tests.mk

# Must be set before luci.mk, which calls BuildPackage.
define Build/Compile/luci-app-svxlink-tests
	$(call RunTargetTests,./tests/run.sh)
endef
Hooks/Compile/Post += Build/Compile/luci-app-svxlink-tests

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
