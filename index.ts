import { isSent, record } from './src/db.ts';
import { sendListing } from './src/discord.ts';
import { searchListings } from './src/ebay.ts';
import { rejectionReason } from './src/filter.ts';

// About 2,900 eBay calls a day, against a limit of 5,000
const CHECK_INTERVAL_MS = 30_000;

async function findNewListings() {
	const listings = await searchListings();
	const newListings = listings.filter((listing) => {
		if (isSent(listing.itemId)) return false;
		const reason = rejectionReason(listing);
		if (reason) record(listing, reason);
		return !reason;
	});
	console.log(`${listings.length} found, ${newListings.length} new`);
	return newListings;
}

async function check() {
	// Oldest first. A listing is recorded as sent only once its alert has gone
	// out, so if this throws, the rest are picked up by the next check.
	for (const listing of (await findNewListings()).reverse()) {
		await sendListing(listing);
		record(listing, null);
		console.log(`Sent: ${listing.title} (${listing.itemId})`);
		await notifySystemd();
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
	for (const listing of await findNewListings()) record(listing, null);
	process.exit();
}

while (true) {
	try {
		await check();
		await notifySystemd();
		await pingHealthcheck();
	} catch (error) {
		console.error('Check failed, will retry:', String(error));
	}
	await Bun.sleep(CHECK_INTERVAL_MS - (Date.now() % CHECK_INTERVAL_MS));
}
