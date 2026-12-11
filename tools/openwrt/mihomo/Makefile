# SPDX-License-Identifier: GPL-2.0-only
#
# mihomo (Clash.Meta) core for the retained vendor kernel.
#
# The router keeps its 5.10 vendor kernel and cannot load OpenWrt kmod
# packages, so the core is shipped as the upstream static ARMv7 binary
# instead of being built from Go source inside the OpenWrt tree (that would
# add a 1.5 GiB Go toolchain to an 8 GiB build and gain nothing: the release
# binary is already statically linked against no libc).
#
# Size budget: the rootfs slot is 29 MiB and the flasher refuses more than
# 27 MiB; the installer stages the image in a RAM tmpfs. The ARMv7 binary is
# about 56 MB on disk and about 13.7 MB after SquashFS xz, so the whole image
# stays near 16 MiB (see docs/mihomo.md).
include $(TOPDIR)/rules.mk

PKG_NAME:=mihomo
PKG_VERSION:=1.19.34
PKG_RELEASE:=1

PKG_SOURCE:=mihomo-linux-armv7-v$(PKG_VERSION).gz
PKG_SOURCE_URL:=https://github.com/MetaCubeX/mihomo/releases/download/v$(PKG_VERSION)
PKG_HASH:=aa5e51572e29ce22ace7b6e28e611e1f1f635210d76420d161ce12a5431bf93e

PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)
PKG_BUILD_PARALLEL:=1

include $(INCLUDE_DIR)/package.mk

define Package/mihomo
  SECTION:=net
  CATEGORY:=Network
  TITLE:=mihomo (Clash.Meta) rule based proxy core
  URL:=https://github.com/MetaCubeX/mihomo
  # No kmod dependency: the default path is the HTTP/SOCKS/redir listeners,
  # which need no TUN device and no kernel module on the retained 5.10 kernel.
  DEPENDS:=
endef

define Package/mihomo/description
 Upstream mihomo core (static ARMv7 Go binary) plus an init script, a minimal
 default configuration and two helper commands: mihomo-sub downloads a Clash
 YAML subscription, mihomo-redirect switches the LAN transparent proxy on and
 off through a fw3 include.
endef

define Package/mihomo/conffiles
/etc/mihomo/config.yaml
endef

# The download is a single gzip stream, not a tarball, so the default unpack
# step does not apply.
define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
	gzip -dc $(DL_DIR)/$(PKG_SOURCE) > $(PKG_BUILD_DIR)/mihomo
	chmod 755 $(PKG_BUILD_DIR)/mihomo
endef

define Build/Compile
endef

define Package/mihomo/install
	$(INSTALL_DIR) $(1)/usr/bin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/mihomo $(1)/usr/bin/mihomo
	$(INSTALL_DIR) $(1)/etc/init.d
	$(INSTALL_BIN) ./files/mihomo.init $(1)/etc/init.d/mihomo
	$(INSTALL_DIR) $(1)/etc/mihomo
	$(INSTALL_CONF) ./files/config.yaml $(1)/etc/mihomo/config.yaml
	$(INSTALL_DIR) $(1)/usr/share/mihomo
	$(INSTALL_BIN) ./files/firewall.sh $(1)/usr/share/mihomo/firewall.sh
	$(INSTALL_DIR) $(1)/usr/sbin
	$(INSTALL_BIN) ./files/mihomo-sub $(1)/usr/sbin/mihomo-sub
	$(INSTALL_BIN) ./files/mihomo-redirect $(1)/usr/sbin/mihomo-redirect
endef

# The image build creates the rc.d link itself (tools/firmware/rootfs.py);
# this only covers an on-device install, which this firmware does not support.
define Package/mihomo/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
[ -x /etc/init.d/mihomo ] && /etc/init.d/mihomo enable
exit 0
endef

$(eval $(call BuildPackage,mihomo))
