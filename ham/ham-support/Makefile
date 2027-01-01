include $(TOPDIR)/rules.mk

PKG_NAME:=ham-support

PKG_VERSION:=0.1.0
PKG_RELEASE:=1

PKG_LICENSE:=MIT

include $(INCLUDE_DIR)/package.mk
include $(CURDIR)/../tests.mk

define Package/ham-support
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=Hardware detection shared by the ham radio packages
  DEPENDS:=+ucode +ucode-mod-fs +rpcd-mod-ucode
  PKGARCH:=all
endef

define Package/ham-support/description
  Finds the serial ports of the system, with the USB device each belongs to.
  Used by other packages as a ucode module (ham.serial), over ubus
  (ham) and in LuCI (ham.serial).
endef

define Build/Compile
	$(call RunTargetTests,./tests/run.sh)
endef

define Package/ham-support/install
	$(CP) ./files/* $(1)/
endef

define Package/ham-support/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || /etc/init.d/rpcd reload
exit 0
endef

$(eval $(call BuildPackage,ham-support))
