import { isSeen, markSeen } from './src/db.ts';
import { sendListing } from './src/discord.ts';
import { searchListings } from './src/ebay.ts';

// About 2,900 eBay calls a day, against a limit of 5,000
const CHECK_INTERVAL_MS = 30_000;

async function findNewListings() {
	const listings = await searchListings();
	const newListings = listings.filter((listing) => !isSeen(listing.itemId));
	console.log(`${listings.length} matching, ${newListings.length} new`);
	return newListings;
}

async function check() {
	// Oldest first. A listing is marked as seen only once its alert has been
	// sent, so if this throws, the rest are picked up by the next check.
	for (const listing of (await findNewListings()).reverse()) {
		await sendListing(listing);
		markSeen(listing.itemId);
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
	for (const listing of await findNewListings()) markSeen(listing.itemId);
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
