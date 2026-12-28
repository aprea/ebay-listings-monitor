# CLAUDE.md

See `README.md` for what this project does and how to run, deploy and operate it.

- `index.ts`: the check loop
- `src/ebay.ts`: the eBay Browse API
- `src/filter.ts`: price, seller and title filters, tested in `src/filter.test.ts`
- `src/discord.ts`: the alert message
- `src/db.ts`: SQLite record of listings sent and rejected
- `history.ts`: looks up those decisions

Run `bun run check` before committing. Running `bun start` or `bun run seed` uses the real eBay API, and `bun start` posts real alerts.

## Things to preserve

- No runtime dependencies. Earlier versions were taken down by bugs in PM2 and node-cron.
- Every network request has a timeout, and a failed check is retried, never fatal.
- A listing is recorded as sent only after its alert is sent, so failures can't lose alerts.
- Rejected listings are checked again every time, so a price drop can still trigger an alert.
- eBay allows 5,000 calls a day. Check the total before changing the intervals or `MAX_PAGES` in `index.ts`, and don't retry a failed sweep early.
- Don't exclude bare Japanese set codes such as `M3`: sellers also use them for English sets. Exclude the Japanese set name instead.
