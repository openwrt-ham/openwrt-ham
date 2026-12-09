# Package tests that run with the target's ucode, uci and jshn, see
# run-target-tests.sh. In a package Makefile:
#
#   include $(CURDIR)/../tests.mk
#
#   define Build/Compile
#   	$(call RunTargetTests,./tests/run.sh)
#   endef

define RunTargetTests
	TARGET_ARCH="$(ARCH)" HOST_ARCH="$(HOST_ARCH)" \
	TARGET_ROOT="$(STAGING_DIR_ROOT)" TOOLCHAIN_DIR="$(TOOLCHAIN_DIR)" \
	sh $(CURDIR)/../run-target-tests.sh $(1)
endef
