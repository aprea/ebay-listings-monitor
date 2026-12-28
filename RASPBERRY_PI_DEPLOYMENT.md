# Raspberry Pi deployment

The monitor runs as a systemd service. It needs Bun and a `.env` file (see `CLAUDE.md` for the variables).

## Install

```bash
bun install
bun run index.ts --seed   # new database only: skip alerts for current listings
./deploy/install.sh
```

## Update

```bash
git pull
bun install
sudo systemctl restart ebay-listings-monitor
```

## Data

Already-seen listings are stored in `data/listings.db` (SQLite, not in git). If it is lost, run `bun run index.ts --seed` before starting the service, or every current listing is sent again. To back it up while running:

```bash
bun -e 'new (require("bun:sqlite").Database)("data/listings.db").run("VACUUM INTO \"data/backup.db\"")'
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
| eBay, Discord or internet down | Retried every 30 seconds; unsent listings are kept |
| Monitor exits | systemd restarts it after 5 seconds |
| Monitor hangs | systemd restarts it after 5 minutes without a heartbeat |
| Pi freezes | The hardware watchdog reboots it |
| Pi loses power or internet for a long time | healthchecks.io alerts you |
