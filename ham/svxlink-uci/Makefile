include $(TOPDIR)/rules.mk

PKG_NAME:=svxlink-uci
include $(CURDIR)/../version.mk

PKG_VERSION:=$(SVXLINK_VERSION)
PKG_RELEASE:=$(SVXLINK_RELEASE)
PKG_FILE_DEPENDS += $(CURDIR)/../version.mk

PKG_LICENSE:=GPL-2.0-or-later

# The tests also use the uci command
PKG_BUILD_DEPENDS:=uci

include $(INCLUDE_DIR)/package.mk
include $(CURDIR)/../tests.mk

define Package/svxlink-uci
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=UCI configuration, init script and tools for SvxLink
  DEPENDS:=+ucode +ucode-mod-fs +ucode-mod-uci +jshn
  # Runtime-only dependency: building this package must not build svxlink
  EXTRA_DEPENDS:=svxlink (=$(SVXLINK_VERSION)-r$(SVXLINK_RELEASE))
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
