include $(TOPDIR)/rules.mk

PKG_NAME:=svxlink-uci
# Same version as svxlink. PKG_RELEASE counts changes to this package.
include $(CURDIR)/../svxlink/version.mk

PKG_VERSION:=$(SVXLINK_VERSION)
PKG_RELEASE:=1

PKG_LICENSE:=GPL-2.0-or-later

include $(INCLUDE_DIR)/package.mk

define Package/svxlink-uci
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=UCI configuration, init script and tools for SvxLink
  DEPENDS:=+ucode +ucode-mod-fs +ucode-mod-uci +jshn
  # Runtime-only dependency: building this package must not build svxlink
  EXTRA_DEPENDS:=svxlink (>=$(SVXLINK_VERSION))
  PKGARCH:=all
endef

define Package/svxlink-uci/description
  OpenWrt integration for SvxLink: a procd init script, /etc/config/svxlink,
  a generator that writes svxlink.conf from UCI, hotplug support for the HID
  part of USB radio interfaces, and the tools svxlink-sysinfo and
  svxlink-install-sounds.
endef

# Nothing to compile, the package is made of scripts. Run the tests instead;
# tests/run.sh skips them if ucode isn't available on the build host.
define Build/Compile
	./tests/run.sh
endef

define Package/svxlink-uci/install
	$(CP) ./files/* $(1)/
endef

$(eval $(call BuildPackage,svxlink-uci))
