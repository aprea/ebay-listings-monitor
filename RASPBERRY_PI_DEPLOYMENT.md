# Raspberry Pi deployment

The monitor runs as a systemd service. It needs Bun, PostgreSQL and a `.env` file (see `CLAUDE.md` for the variables).

## Install

```bash
bun install
bunx drizzle-kit push
bun run index.ts --seed   # new database only: skip alerts for current listings
./deploy/install.sh
```

## Update

```bash
git pull
bun install
sudo systemctl restart ebay-listings-monitor
```

## Operate

```bash
systemctl status ebay-listings-monitor
journalctl -u ebay-listings-monitor -f
sudo systemctl stop ebay-listings-monitor
```

## What recovers from what

| Failure | Recovery |
| --- | --- |
| eBay, Discord, database or internet down | Retried every minute; unsent listings are kept |
| Monitor exits | systemd restarts it after 5 seconds |
| Monitor hangs | systemd restarts it after 5 minutes without a heartbeat |
| PostgreSQL crashes | systemd restarts it |
| Pi freezes | The hardware watchdog reboots it |
| Pi loses power or internet for a long time | healthchecks.io alerts you |
