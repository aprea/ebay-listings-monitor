import { isSent, record } from './src/db.ts';
import { sendListing } from './src/discord.ts';
import { searchListings } from './src/ebay.ts';
import { rejectionReason } from './src/filter.ts';

// Each check fetches the newest page. A sweep fetches the older pages too, to
// catch price drops. eBay allows 5,000 calls a day: checks use about 2,900 and
// sweeps about 700, or 1,350 if they ever reach MAX_PAGES.
const CHECK_INTERVAL_MS = 30_000;
const SWEEP_INTERVAL_MS = 15 * 60_000;
const MAX_PAGES = 15;

async function findNewListings(page: number) {
	const { listings, hasMore } = await searchListings(page);
	const newListings = listings.filter((listing) => {
		if (isSent(listing.itemId)) return false;
		const reason = rejectionReason(listing);
		if (reason) record(listing, reason);
		return !reason;
	});
	console.log(
		`Page ${page + 1}: ${listings.length} found, ${newListings.length} new`
	);
	return { newListings, hasMore };
}

// Returns whether there are older pages
async function check(page: number) {
	const { newListings, hasMore } = await findNewListings(page);

	// Oldest first. A listing is recorded as sent only once its alert has gone
	// out, so if this throws, the rest are picked up by the next check.
	for (const listing of newListings.reverse()) {
		await sendListing(listing);
		record(listing, null);
		console.log(`Sent: ${listing.title} (${listing.itemId})`);
		await notifySystemd();
	}
	return hasMore;
}

async function sweep() {
	for (let page = 1; page < MAX_PAGES; page++) {
		if (!(await check(page))) return;
	}
}

// systemd restarts the monitor if these stop for longer than WatchdogSec,
// which covers both a hang and a long run of failed checks
async function notifySystemd() {
	if (!process.env.NOTIFY_SOCKET) return;
	await Bun.spawn(['systemd-notify', 'WATCHDOG=1'], { timeout: 10_000 })
		.exited;
}

async function pingHealthcheck() {
	const url = process.env.HEALTHCHECKS_URL;
	if (url) await fetch(url, { signal: AbortSignal.timeout(10_000) });
}

if (process.argv.includes('--seed')) {
	for (let page = 0; page < MAX_PAGES; page++) {
		const { newListings, hasMore } = await findNewListings(page);
		for (const listing of newListings) record(listing, null);
		if (!hasMore) break;
	}
	process.exit();
}

let nextSweep = Date.now() + SWEEP_INTERVAL_MS;

while (true) {
	try {
		const hasMore = await check(0);
		await notifySystemd();
		await pingHealthcheck();
		if (hasMore && Date.now() >= nextSweep) {
			// Set first, so a failing sweep can't use up the daily eBay calls
			nextSweep = Date.now() + SWEEP_INTERVAL_MS;
			await sweep();
		}
	} catch (error) {
		console.error('Check failed, will retry:', String(error));
	}
	await Bun.sleep(CHECK_INTERVAL_MS - (Date.now() % CHECK_INTERVAL_MS));
}
