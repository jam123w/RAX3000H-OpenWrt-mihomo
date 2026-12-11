# mihomo in this image

`mihomo` (Clash.Meta) is compiled into the rootfs as a package: the upstream
static ARMv7 binary, one init script, a minimal default configuration and two
helper commands. Nothing is enabled until you switch it on.

## Why a prebuilt binary, and what it costs

The router keeps its vendor Linux 5.10 kernel and cannot load OpenWrt `kmod-*`
packages, so the proxy runs entirely in user space: HTTP/SOCKS listeners plus a
`redir` listener that plain `iptables` NAT can feed. No TUN device, no TPROXY,
no kernel module.

| Item | Value |
|---|---|
| Upstream release | `mihomo-linux-armv7-v1.19.34` (sha256 pinned in the package Makefile) |
| Binary on disk | ~56 MB, static, no libc dependency |
| SquashFS contribution | ~13 MB (xz + ARM branch filter) |
| Resulting rootfs UBI | ~16 MB (the flasher allows up to 27 MiB) |
| Writable space for config | `/plugins` JFFS2, about 7 MB free |

The image therefore moves from about 3 MB to about 16 MB. That is the price of
a 56 MB Go binary; there is no smaller official ARMv7 build.

## What is where

| Path | Role |
|---|---|
| `/usr/bin/mihomo` | the core |
| `/etc/init.d/mihomo` | procd service, `START=95`, enabled at boot, validates the config once before starting |
| `/etc/mihomo/config.yaml` | default configuration, persisted (bind-mounted from `/plugins/openwrt/mihomo`) |
| `/usr/sbin/mihomo-sub` | download a Clash YAML subscription and install it |
| `/usr/sbin/mihomo-redirect` | LAN transparent proxy on/off through a fw3 include |
| `/usr/share/mihomo/firewall.sh` | the iptables rules the include runs |
| LuCI page **网络 → mihomo 代理** | start/stop, subscription URL, config editor, transparent proxy switch |
| `/usr/libexec/rpcd/rax.mihomo` | the ubus backend that page talks to |

`/etc/mihomo` is added to the persistence list in `rax-config-mount`, so the
whole directory lives on the plugins partition and survives reboot, firmware
upgrade and factory configuration reset.

## Use it

The usual path is the web page: **网络 → mihomo 代理**. It offers four things:
service start/stop/restart with live status and version, a subscription URL box
that downloads and applies a Clash YAML (`mihomo-sub` underneath, validated
before it replaces anything), a plain textarea editor for
`/etc/mihomo/config.yaml` (also validated first), and the transparent proxy
switch. Everything it does is also available on the command line below.

1. Edit or replace `/etc/mihomo/config.yaml`, then `/etc/init.d/mihomo restart`.
   Either paste a Clash YAML file over SSH, or let the router fetch it:

   ```
   mihomo-sub 'https://your-provider.example/sub?token=...'
   ```

   `mihomo-sub` only accepts Clash/Mihomo YAML. A base64 v2ray link list has to
   be converted by the provider first; there is no converter in this image.

2. Point clients at the router:

   - Manual proxy: `192.168.77.1:7890` (HTTP and SOCKS5 on the same port).
   - Whole LAN, no client configuration:

     ```
     mihomo-redirect on     # all forwarded TCP -> mihomo, DNS 53 -> mihomo DNS
     mihomo-redirect off    # back to a plain router
     ```

   `mihomo-redirect` writes a `config include` into `/etc/config/firewall`, so
   the rules come back after a reboot and survive `fw3 reload`.

3. Check it:

   ```
   logread -e mihomo
   pgrep -f /usr/bin/mihomo
   ```

## Limitations worth knowing before you flash

- **No geo database is shipped.** `geoip.metadb` alone is about 9 MB and the
  plugins partition has about 7 MB free, so a subscription built on `GEOSITE`
  or `GEOIP` rules will try to download geodata at start and may fail to run.
  Either use `DOMAIN-SUFFIX` / `IP-CIDR` rules, or free space first (removing
  the unused `andlink` plugin tree returns about 5.5 MB). `mihomo-sub` prints a
  warning when it sees those rules.
- **Only TCP is redirected.** UDP other than DNS stays direct. That is the
  honest limit of `redir` mode without TPROXY.
- **Memory.** A 56 MB core plus rule sets is a real load on this SoC; keep the
  rule set small, `log-level: warning`, and avoid large `rule-providers`.
- **The API listens on loopback** (`127.0.0.1:9090`) by default. To use a
  dashboard from the LAN, change it to `0.0.0.0:9090` and set a `secret`.
- The image still has no writable package overlay: mihomo is the only proxy
  baked in, and `opkg install` remains impossible.

## Build it in CI

`.github/workflows/build-rax3000h-mihomo.yml` runs the whole documented build
on `ubuntu-22.04`: prepare the pinned sources, compile the userspace, assemble
the rootfs UBI, the installer, package the flasher, then upload the three
release files as artifacts (and attach them to a GitHub release for a `v*` tag).

Trigger it with **Actions → build-rax3000h-mihomo → Run workflow**, or push a
tag:

```
git tag v25.12.6-mihomo
git push origin v25.12.6-mihomo
```

The runner has 4 cores and 16 GB, the build needs about 9 GB of disk and takes
roughly 1.5 hours cold. `deps/openwrt/dl` is cached between runs, so later
builds only recompile what changed.

To change the core version, edit `PKG_VERSION` and `PKG_HASH` in
`tools/openwrt/mihomo/Makefile`; the hash is checked by the download step, so a
wrong value fails the build instead of shipping an unverified binary.
