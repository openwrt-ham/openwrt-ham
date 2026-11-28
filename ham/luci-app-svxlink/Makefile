include $(TOPDIR)/rules.mk

LUCI_TITLE:=LuCI support for SvxLink
LUCI_DEPENDS:=+luci-base
# Runtime-only dependency: avoids building svxlink (and alsa/kernel) first
LUCI_EXTRA_DEPENDS:=svxlink (>=0)
LUCI_PKGARCH:=all

PKG_LICENSE:=GPL-2.0-or-later

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
