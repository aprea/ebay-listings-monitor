# CLAUDE.md

See `README.md` for what this project does and how to run, deploy and operate it.

- `index.ts`: the check loop
- `src/ebay.ts`: search terms, filters and the eBay Browse API
- `src/discord.ts`: the alert message
- `src/db.ts`: SQLite record of listings already sent

Run `bun run check` before committing. Running `bun start` or `bun run seed` uses the real eBay API, and `bun start` posts real alerts.

## Things to preserve

- No runtime dependencies. Earlier versions were taken down by bugs in PM2 and node-cron.
- Every network request has a timeout, and a failed check is retried, never fatal.
- A listing is marked as seen only after its alert is sent, so failures can't lose alerts.
