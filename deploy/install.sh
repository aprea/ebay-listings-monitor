#!/bin/sh
# Install or update the systemd setup. Safe to run again.
set -eu
cd "$(dirname "$0")"

sudo install -Dm644 ebay-listings-monitor.service /etc/systemd/system/ebay-listings-monitor.service
sudo install -Dm644 hardware-watchdog.conf /etc/systemd/system.conf.d/hardware-watchdog.conf
sudo install -Dm644 99-panic-reboot.conf /etc/sysctl.d/99-panic-reboot.conf

sudo install -Dm644 journald.conf /etc/systemd/journald.conf.d/50-persistent.conf

sudo sysctl -q -p /etc/sysctl.d/99-panic-reboot.conf
sudo systemctl daemon-reexec
sudo systemctl restart systemd-journald
sudo journalctl --flush
sudo systemctl enable ebay-listings-monitor
sudo systemctl restart ebay-listings-monitor
