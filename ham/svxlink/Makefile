include $(TOPDIR)/rules.mk

PKG_NAME:=svxlink
include $(CURDIR)/../version.mk

PKG_VERSION:=$(SVXLINK_VERSION)
PKG_RELEASE:=$(SVXLINK_RELEASE)
PKG_FILE_DEPENDS += $(CURDIR)/../version.mk

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/sm0svx/svxlink/tar.gz/$(PKG_VERSION)?
PKG_HASH:=skip

PKG_LICENSE:=GPL-2.0-or-later

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/cmake.mk

CMAKE_SOURCE_SUBDIR:=src

CMAKE_OPTIONS += \
	-DUSE_QT=OFF \
	-DSYSCONF_INSTALL_DIR=/etc \
	-DLOCAL_STATE_DIR=/var \
	-DLIB_INSTALL_DIR=/usr/lib

define Package/svxlink
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=SvxLink amateur radio repeater software
  USERID:=svxlink:svxlink:audio=29
  DEPENDS:=+libstdcpp +libpopt +tcl +libgcrypt +jsoncpp +alsa-lib +libopenssl +alsa-lib +libcurl +libgsm +libsigcxx +libspeex +libogg +libopus
endef

define Package/svxlink/install
	$(INSTALL_DIR) $(1)/usr
	$(CP) $(PKG_INSTALL_DIR)/usr/* $(1)/usr/
	$(INSTALL_DIR) $(1)/etc
	$(CP) $(PKG_INSTALL_DIR)/etc/* $(1)/etc/
endef

$(eval $(call BuildPackage,svxlink))
