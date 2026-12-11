include $(TOPDIR)/rules.mk

PKG_NAME:=sa818

PKG_VERSION:=0.1.0
PKG_RELEASE:=1

PKG_LICENSE:=GPL-2.0-or-later

include $(INCLUDE_DIR)/package.mk

define Package/sa818
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=Command line tool for SA818 radio modules
endef

define Package/sa818/description
  Configures and queries a NiceRF SA818 VHF/UHF radio module over its
  serial port: frequencies, bandwidth, CTCSS/DCS tones, squelch, volume,
  filters and tail tone, plus firmware version and RSSI.
endef

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
	$(CP) ./src/* $(PKG_BUILD_DIR)/
endef

define Package/sa818/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/sa818 $(1)/usr/bin/
endef

$(eval $(call BuildPackage,sa818))
