include $(TOPDIR)/rules.mk

PKG_NAME:=svxlink-uci

PKG_VERSION:=26.05.2
PKG_RELEASE:=5

PKG_LICENSE:=MIT

# The tests also use the uci command
PKG_BUILD_DEPENDS:=uci

include $(INCLUDE_DIR)/package.mk
include $(CURDIR)/../tests.mk

define Package/svxlink-uci
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=UCI configuration, init script and tools for SvxLink
  DEPENDS:=+ham-support +ucode +ucode-mod-fs +ucode-mod-uci +jshn
  # Runtime-only dependency: building this package must not build svxlink
  EXTRA_DEPENDS:=svxlink (>=26.05.2)
  PKGARCH:=all
endef

define Package/svxlink-uci/description
  OpenWrt integration for SvxLink: a procd init script, /etc/config/svxlink,
  a generator that writes svxlink.conf from UCI, hotplug support for the HID
  part of USB radio interfaces, and the tools svxlink-sysinfo,
  svxlink-import (converts a svxlink.conf to the UCI config) and
  svxlink-install-sounds.
endef

define Build/Compile
	$(call RunTargetTests,./tests/run.sh)
endef

define Package/svxlink-uci/install
	$(CP) ./files/* $(1)/
endef

$(eval $(call BuildPackage,svxlink-uci))
