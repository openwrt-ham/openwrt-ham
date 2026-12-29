include $(TOPDIR)/rules.mk

PKG_NAME:=libgsm
PKG_VERSION:=1.0.24
PKG_RELEASE:=2

PKG_SOURCE:=gsm-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://www.quut.com/gsm/
PKG_HASH:=a3c40c6471928383f4abfcb2e8f24012a1f562be2f17b8d672145d5986681a92
PKG_BUILD_DIR:=$(BUILD_DIR)/gsm-1.0-pl24

PKG_LICENSE:=TU-Berlin-2.0
PKG_LICENSE_FILES:=COPYRIGHT
PKG_INSTALL:=1

include $(INCLUDE_DIR)/package.mk

define Package/libgsm
  SECTION:=libs
  CATEGORY:=Libraries
  TITLE:=GSM 06.10 speech codec library
  URL:=https://www.quut.com/gsm/
endef

# The upstream Makefile only builds a static archive. Build its objects as
# position-independent code, then wrap the archive into a shared library.
define Build/Compile
	+$(MAKE) -C $(PKG_BUILD_DIR) lib/libgsm.a \
		CC="$(TARGET_CC)" \
		AR="$(TARGET_AR)" \
		RANLIB="$(TARGET_RANLIB)" \
		CCFLAGS="-c $(TARGET_CFLAGS) $(FPIC) -DNeedFunctionPrototypes=1 -Wall -Wno-comment"
	$(TARGET_CC) $(TARGET_LDFLAGS) -shared \
		-Wl,-soname,libgsm.so.1 \
		-o $(PKG_BUILD_DIR)/lib/libgsm.so.1.0.24 \
		-Wl,--whole-archive $(PKG_BUILD_DIR)/lib/libgsm.a -Wl,--no-whole-archive
	ln -sf libgsm.so.1.0.24 $(PKG_BUILD_DIR)/lib/libgsm.so.1
	ln -sf libgsm.so.1 $(PKG_BUILD_DIR)/lib/libgsm.so
endef

define Build/Install
	$(INSTALL_DIR) $(PKG_INSTALL_DIR)/usr/include/gsm $(PKG_INSTALL_DIR)/usr/lib
	$(INSTALL_DATA) $(PKG_BUILD_DIR)/inc/gsm.h $(PKG_INSTALL_DIR)/usr/include/gsm/
	$(CP) $(PKG_BUILD_DIR)/lib/libgsm.so* $(PKG_INSTALL_DIR)/usr/lib/
endef

define Build/InstallDev
	$(INSTALL_DIR) $(1)/usr/include $(1)/usr/lib
	$(CP) $(PKG_INSTALL_DIR)/usr/include/gsm $(1)/usr/include/
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/libgsm.so* $(1)/usr/lib/
endef

define Package/libgsm/install
	$(INSTALL_DIR) $(1)/usr/lib
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/libgsm.so.* $(1)/usr/lib/
endef

$(eval $(call BuildPackage,libgsm))
