#!/bin/sh
# SPDX-License-Identifier: GPL-2.0-only
# fw3 include: transparent proxy for forwarded LAN traffic.
#
# Only TCP is redirected (mihomo redir-port) plus DNS to mihomo's own listener.
# UDP other than DNS is left alone: the retained 5.10 kernel has no guaranteed
# TPROXY support, and redirect mode needs none.
#
# Rules are re-created on every firewall reload, so "mihomo-redirect off"
# only has to delete the include and flush the chain once.

[ -f /etc/mihomo/redirect.enabled ] || exit 0
IPT=/usr/sbin/iptables
[ -x "$IPT" ] || exit 0

REDIR_PORT=$(sed -n 's/^redir-port:[[:space:]]*\([0-9]\+\).*/\1/p' /etc/mihomo/config.yaml 2>/dev/null)
REDIR_PORT=${REDIR_PORT:-7892}
DNS_PORT=$(sed -n 's/^[[:space:]]*listen:[[:space:]]*[0-9.]*:\([0-9]\+\).*/\1/p' /etc/mihomo/config.yaml 2>/dev/null | head -n 1)
DNS_PORT=${DNS_PORT:-1053}

$IPT -t nat -N MIHOMO 2>/dev/null || true
$IPT -t nat -F MIHOMO
$IPT -t nat -A MIHOMO -d 0.0.0.0/8 -j RETURN
$IPT -t nat -A MIHOMO -d 10.0.0.0/8 -j RETURN
$IPT -t nat -A MIHOMO -d 100.64.0.0/10 -j RETURN
$IPT -t nat -A MIHOMO -d 127.0.0.0/8 -j RETURN
$IPT -t nat -A MIHOMO -d 169.254.0.0/16 -j RETURN
$IPT -t nat -A MIHOMO -d 172.16.0.0/12 -j RETURN
$IPT -t nat -A MIHOMO -d 192.168.0.0/16 -j RETURN
$IPT -t nat -A MIHOMO -d 224.0.0.0/4 -j RETURN
$IPT -t nat -A MIHOMO -p tcp -j REDIRECT --to-ports "$REDIR_PORT"

$IPT -t nat -D PREROUTING -p tcp -j MIHOMO 2>/dev/null || true
$IPT -t nat -A PREROUTING -p tcp -j MIHOMO
$IPT -t nat -D PREROUTING -p udp --dport 53 -j REDIRECT --to-ports "$DNS_PORT" 2>/dev/null || true
$IPT -t nat -A PREROUTING -p udp --dport 53 -j REDIRECT --to-ports "$DNS_PORT"

exit 0
