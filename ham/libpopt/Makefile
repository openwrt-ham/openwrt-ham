include $(TOPDIR)/rules.mk

PKG_NAME:=libpopt
PKG_VERSION:=1.19
PKG_RELEASE:=2

PKG_SOURCE:=popt-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://ftp.osuosl.org/pub/rpm/popt/releases/popt-1.x/
PKG_HASH:=c25a4838fc8e4c1c8aacb8bd620edb3084a3d63bf8987fdad3ca2758c63240f9
PKG_BUILD_DIR:=$(BUILD_DIR)/popt-$(PKG_VERSION)

PKG_LICENSE:=MIT
PKG_LICENSE_FILES:=COPYING
PKG_INSTALL:=1

include $(INCLUDE_DIR)/package.mk

define Package/libpopt
  SECTION:=libs
  CATEGORY:=Libraries
  TITLE:=popt command-line option parser
  URL:=https://github.com/rpm-software-management/popt
endef

CONFIGURE_ARGS += --disable-nls

define Build/InstallDev
	$(INSTALL_DIR) $(1)/usr/include $(1)/usr/lib
	$(INSTALL_DATA) $(PKG_INSTALL_DIR)/usr/include/popt.h $(1)/usr/include/
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/libpopt.so* $(1)/usr/lib/
endef

define Package/libpopt/install
	$(INSTALL_DIR) $(1)/usr/lib
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/libpopt.so.* $(1)/usr/lib/
endef

$(eval $(call BuildPackage,libpopt))
