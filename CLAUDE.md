# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an automated eBay listings monitor that searches for Pokémon booster boxes on eBay Australia within specific price ranges ($200-$350 AUD). It continuously monitors for new listings, filters out foreign editions and unreliable sellers, sends Discord notifications, and tracks processed listings in a PostgreSQL database to prevent duplicate alerts.

## Commands

### Development
```bash
# Install dependencies
bun install

# Run the application (normal monitoring mode)
bun run index.ts

# Seed the database with current listings (no Discord notifications)
bun run index.ts --seed

# Database migrations (using Drizzle Kit)
bunx drizzle-kit generate
bunx drizzle-kit migrate
bunx drizzle-kit push
```

### Code Formatting
```bash
# Format code with Prettier
bunx prettier --write .
```

## Architecture

### Core Components

1. **Main Application** (`index.ts`): 
   - Runs every minute in a sequential loop (not node-cron: v4.1.0 can wedge when a timer fires early)
   - A failed check is logged and retried the next minute; the process exits for a clean restart only after 30 minutes without a successful check
   - Searches eBay for English Pokémon booster boxes with complex filters
   - Filters sellers by feedback percentage (≥95% required)
   - Tracks processed listings to avoid duplicate notifications
   - Sends rich Discord embeds with listing details and images

2. **Database Layer** (`src/db/`):
   - Uses Drizzle ORM with PostgreSQL
   - Schema defines `listings` table with `id` and `itemId` fields
   - Optimized batch operations for performance

3. **Integration Points**:
   - **eBay API**: Searches with limit of 200 items, up to 3 attempts per check, sorted by newest
   - **Discord Bot**: Uses the REST API only (no gateway login); sends embedded notifications with price, shipping, images
   - **systemd** (`deploy/`): Restarts the monitor if it exits, or if it stops sending watchdog heartbeats
   - **healthchecks.io**: Pinged only after a successful check
   - **Database**: Tracks all processed listings using Set-based lookups

### Performance Optimizations
- Single database query to fetch all processed listings at the start of each check
- Set data structure for O(1) duplicate checking
- Early exit when no new listings found

### Environment Variables Required
- `EBAY_PRODUCTION_CLIENT_ID`
- `EBAY_PRODUCTION_CLIENT_SECRET`
- `DATABASE_URL`
- `DISCORD_BOT_SECRET`
- `HEALTHCHECKS_URL` (optional)

### Key Implementation Details
- Uses Bun runtime for fast execution
- Listings are recorded only after their notification is sent, so failed sends are retried
- TypeScript with strict mode enabled
- Filters for Australian sellers only with AUD currency
- Extensive exclusion list for foreign Pokémon TCG set symbols
- Minimum 95% seller feedback requirement
- Calculates total price including shipping in notifications