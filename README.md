# eBay listings monitor

Checks eBay Australia every 30 seconds for new Pokémon booster box listings between $200 and $350 AUD, and posts each one to a Discord channel. It runs on a Raspberry Pi as a systemd service.

Each check looks at the newest 200 search results. Every 15 minutes it also sweeps the older results, to catch listings whose price has dropped into range.

Only fixed-price listings located in Australia, from sellers with at least 95% feedback, are included. Some sets are only included under a lower price, listed in `SET_PRICE_LIMITS`. Foreign-language sets and products other than full booster boxes are filtered out by title. The filters are in `src/filter.ts`, and the Discord channel is in `src/discord.ts`.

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

## Filter a listing out

Add a word or phrase from its title to `EXCLUDED_TERMS` in `src/filter.ts`, add the title to `src/filter.test.ts`, and run `bun run check`.

## Find out what happened to a listing

Every listing found is recorded with its title, price, seller feedback, and whether it was sent or which filter rejected it:

```bash
bun run history                  # the latest 50 decisions
bun run history perfect order    # by title
bun run history feedback         # by rejection reason
```

## Raspberry Pi

```bash
./deploy/install.sh                                      # install, or apply changes to deploy/
git pull && sudo systemctl restart ebay-listings-monitor # update
journalctl -u ebay-listings-monitor -f                   # watch the logs
journalctl -u ebay-listings-monitor --since '2 days ago' -g 'failed|Started|Stopped' # investigate
```

Logs are kept across reboots, up to 500 MB. Listings are recorded in `data/listings.db`. If that file is lost, run `bun run seed` before starting the service again.

| Failure                        | Recovery                                                     |
| ------------------------------ | ------------------------------------------------------------ |
| eBay, Discord or internet down | Retried every 30 seconds; unsent listings are kept           |
| Monitor exits                  | systemd restarts it after 5 seconds                          |
| Monitor hangs or keeps failing | systemd restarts it after 10 minutes without a working check |
| Pi freezes                     | The hardware watchdog reboots it                             |
| Pi loses power or internet     | healthchecks.io sends an alert                               |
