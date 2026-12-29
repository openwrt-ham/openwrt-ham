include $(TOPDIR)/rules.mk

PKG_NAME:=libsigcxx
PKG_VERSION:=2.12.1
PKG_RELEASE:=2

PKG_SOURCE:=libsigc++-$(PKG_VERSION).tar.xz
PKG_SOURCE_URL:=https://download.gnome.org/sources/libsigc++/2.12/
PKG_HASH:=a9dbee323351d109b7aee074a9cb89ca3e7bcf8ad8edef1851f4cf359bd50843
PKG_BUILD_DIR:=$(BUILD_DIR)/libsigc++-$(PKG_VERSION)

PKG_LICENSE:=LGPL-2.1-or-later
PKG_LICENSE_FILES:=COPYING
PKG_INSTALL:=1

include $(INCLUDE_DIR)/package.mk
include $(INCLUDE_DIR)/meson.mk

define Package/libsigcxx
  SECTION:=libs
  CATEGORY:=Libraries
  TITLE:=libsigc++ 2.x callback library
  URL:=https://libsigcplusplus.github.io/libsigcplusplus/
  DEPENDS:=+libstdcpp
endef

MESON_ARGS += \
	-Ddefault_library=shared \
	-Dlibdir=lib \
	-Dmaintainer-mode=false \
	-Dbuild-documentation=false \
	-Dbuild-examples=false \
	-Dbuild-tests=false \
	-Dbenchmark=false

define Build/InstallDev
	$(INSTALL_DIR) $(1)/usr/include $(1)/usr/lib/pkgconfig
	$(CP) $(PKG_INSTALL_DIR)/usr/include/sigc++-2.0 $(1)/usr/include/
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/sigc++-2.0 $(1)/usr/lib/
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/libsigc-2.0.so* $(1)/usr/lib/
	$(INSTALL_DATA) $(PKG_INSTALL_DIR)/usr/lib/pkgconfig/sigc++-2.0.pc $(1)/usr/lib/pkgconfig/
endef

define Package/libsigcxx/install
	$(INSTALL_DIR) $(1)/usr/lib
	$(CP) $(PKG_INSTALL_DIR)/usr/lib/libsigc-2.0.so.* $(1)/usr/lib/
endef

$(eval $(call BuildPackage,libsigcxx))
