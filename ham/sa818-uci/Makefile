include $(TOPDIR)/rules.mk

PKG_NAME:=sa818-uci
PKG_VERSION:=0.1.0
PKG_RELEASE:=1

PKG_LICENSE:=GPL-2.0-or-later

# The tests run with the host ucode
PKG_BUILD_DEPENDS:=ucode/host

include $(INCLUDE_DIR)/package.mk

define Package/sa818-uci
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=UCI configuration for SA818 radio modules
  DEPENDS:=+sa818 +ucode +ucode-mod-fs +ucode-mod-uci
  PKGARCH:=all
endef

define Package/sa818-uci/description
  Programs SA818 radio modules from /etc/config/sa818: at boot, when the
  config changes and when a module's USB serial adapter is plugged in.
  The serial port of each radio is found by USB port, USB vendor/product
  ID or device name. sa818-scan lists the serial ports (also as JSON),
  sa818-apply programs the modules.
endef

define Build/Compile
	UCODE=$(STAGING_DIR_HOSTPKG)/bin/ucode ./tests/run.sh
endef

define Package/sa818-uci/install
	$(CP) ./files/* $(1)/
endef

$(eval $(call BuildPackage,sa818-uci))
