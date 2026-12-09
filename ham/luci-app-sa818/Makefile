include $(TOPDIR)/rules.mk

PKG_VERSION:=0.1.0
PKG_RELEASE:=1

LUCI_TITLE:=LuCI support for SA818 radio modules
LUCI_DEPENDS:=+luci-base
# Runtime-only dependency; the rpcd plugin uses sa818-uci's ucode modules
LUCI_EXTRA_DEPENDS:=sa818-uci (>=0.1.0)
LUCI_PKGARCH:=all

PKG_LICENSE:=GPL-2.0-or-later

# The tests run with the host ucode
PKG_BUILD_DEPENDS:=ucode/host

# Must be set before luci.mk, which calls BuildPackage.
define Build/Compile/luci-app-sa818-tests
	UCODE=$(STAGING_DIR_HOSTPKG)/bin/ucode ./tests/run.sh
endef
Hooks/Compile/Post += Build/Compile/luci-app-sa818-tests

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
