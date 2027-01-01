include $(TOPDIR)/rules.mk

PKG_VERSION:=0.1.0
PKG_RELEASE:=6

LUCI_TITLE:=LuCI support for SA818 radio modules
LUCI_DEPENDS:=+luci-base
# Runtime-only dependency; the rpcd plugin uses sa818-uci's ucode modules
LUCI_EXTRA_DEPENDS:=ham-support (>=0.1.0), sa818-uci (>=0.1.0)
LUCI_PKGARCH:=all

PKG_LICENSE:=MIT

include $(CURDIR)/../tests.mk

# Must be set before luci.mk, which calls BuildPackage.
define Build/Compile/luci-app-sa818-tests
	$(call RunTargetTests,./tests/run.sh)
endef
Hooks/Compile/Post += Build/Compile/luci-app-sa818-tests

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
