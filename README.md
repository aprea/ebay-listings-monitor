# eBay listings monitor

Checks eBay Australia every 30 seconds for new Pokémon booster box listings between $200 and $350 AUD, and posts each one to a Discord channel. It runs on a Raspberry Pi as a systemd service.

Only fixed-price listings located in Australia, from sellers with at least 95% feedback, are included. The search terms and filters are in `src/ebay.ts`, and the Discord channel is in `src/discord.ts`.

## Setup

You need [Bun](https://bun.sh) and a Discord bot that can post in the channel. Create a `.env` file:

| Variable                        | Purpose                                              |
| ------------------------------- | ---------------------------------------------------- |
| `EBAY_PRODUCTION_CLIENT_ID`     | eBay API client ID                                   |
| `EBAY_PRODUCTION_CLIENT_SECRET` | eBay API client secret                               |
| `DISCORD_BOT_SECRET`            | Discord bot token                                    |
| `HEALTHCHECKS_URL`              | Optional healthchecks.io ping URL, for outage alerts |

Then mark current listings as already seen, so you only get alerts for new ones:

```bash
bun run seed
```

## Run

```bash
bun start
```

This posts real alerts to Discord. If the Pi is also running, you will get duplicates.

## Raspberry Pi

```bash
./deploy/install.sh                                      # install, or apply changes to deploy/
git pull && sudo systemctl restart ebay-listings-monitor # update
journalctl -u ebay-listings-monitor -f                   # watch the logs
```

Listings already sent are recorded in `data/listings.db`. If that file is lost, run `bun run seed` before starting the service again.

| Failure                        | Recovery                                                     |
| ------------------------------ | ------------------------------------------------------------ |
| eBay, Discord or internet down | Retried every 30 seconds; unsent listings are kept           |
| Monitor exits                  | systemd restarts it after 5 seconds                          |
| Monitor hangs or keeps failing | systemd restarts it after 10 minutes without a working check |
| Pi freezes                     | The hardware watchdog reboots it                             |
| Pi loses power or internet     | healthchecks.io sends an alert                               |
