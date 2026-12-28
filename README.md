# eBay listings monitor

Checks eBay Australia every minute for new Pokémon booster box listings between $200 and $350 AUD, and posts each one to a Discord channel. It runs on a Raspberry Pi as a systemd service.

Only fixed-price listings located in Australia, from sellers with at least 95% feedback, are included. The search terms, price range and Discord channel are set in `index.ts`.

## Setup

You need [Bun](https://bun.sh), PostgreSQL and a Discord bot that can post in the channel. Create a `.env` file:

| Variable | Purpose |
| --- | --- |
| `EBAY_PRODUCTION_CLIENT_ID` | eBay API client ID |
| `EBAY_PRODUCTION_CLIENT_SECRET` | eBay API client secret |
| `DATABASE_URL` | PostgreSQL connection string |
| `DISCORD_BOT_SECRET` | Discord bot token |
| `HEALTHCHECKS_URL` | Optional healthchecks.io ping URL, for outage alerts |

Then install the dependencies, create the table, and mark current listings as already seen:

```bash
bun install
bunx drizzle-kit push
bun run index.ts --seed
```

Without the `--seed` step, the first run sends an alert for every matching listing, up to 200.

## Run

```bash
bun run index.ts
```

This posts real alerts to Discord. If the Pi is also running, you may get duplicates.

## Deploy

See [RASPBERRY_PI_DEPLOYMENT.md](RASPBERRY_PI_DEPLOYMENT.md) for installing, updating, viewing logs and how it recovers from failures.
