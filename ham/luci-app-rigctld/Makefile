include $(TOPDIR)/rules.mk

PKG_VERSION:=0.1.0
PKG_RELEASE:=1

LUCI_TITLE:=LuCI support for rigctld, Hamlib's radio control daemon
LUCI_DEPENDS:=+luci-base
LUCI_EXTRA_DEPENDS:=ham-support (>=0.1.0), hamlib (>=0)
LUCI_PKGARCH:=all

PKG_LICENSE:=MIT

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
