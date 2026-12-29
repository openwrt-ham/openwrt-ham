include $(TOPDIR)/rules.mk

PKG_NAME:=vardefm

PKG_VERSION:=0.3.3
PKG_RELEASE:=2

PKG_SOURCE:=$(PKG_NAME)-$(PKG_VERSION).tar.gz
PKG_SOURCE_URL:=https://codeload.github.com/notepid/vardeFM/tar.gz/v$(PKG_VERSION)?
PKG_HASH:=0cc2e1bc3cb8845a1f2d8d8ef83765ef2d0879fd9e4c06c9d436d08624c222f6
PKG_BUILD_DIR:=$(BUILD_DIR)/vardeFM-$(PKG_VERSION)

PKG_LICENSE:=MIT Apache-2.0
PKG_LICENSE_FILES:=LICENSE-MIT LICENSE-APACHE

PKG_BUILD_DEPENDS:=rust/host
PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk
include $(TOPDIR)/feeds/packages/lang/rust/rust-package.mk

MAKE_PATH:=crates/vardefm-cli

define Package/vardefm
  SECTION:=ham
  CATEGORY:=Ham radio
  TITLE:=VardeFM data modem for FM radios
  URL:=https://github.com/notepid/vardeFM
  DEPENDS:=$(RUST_ARCH_DEPENDS) +alsa-lib
endef

define Package/vardefm/description
  Open source data modem for FM radios with a VARA FM compatible TCP
  interface, for Winlink and BBS programs.
endef

$(eval $(call RustBinPackage,vardefm))
$(eval $(call BuildPackage,vardefm))
