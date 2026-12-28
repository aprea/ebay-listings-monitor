import eBayApi from 'ebay-api';
import { type components } from 'ebay-api/lib/types/restful/specs/buy_browse_v1_oas3.js';
import { EmbedBuilder, REST, Routes } from 'discord.js';
import { db } from './src/db/index.ts';
import { listingsTable } from './src/db/schema.ts';

const DISCORD_CHANNEL_ID = '1378646860612505692';
const CHECK_INTERVAL_MS = 60_000;
const EBAY_TIMEOUT_MS = 15_000;
const EBAY_ATTEMPTS = 3;
// Stop sending for this check after this many failures in a row
const MAX_CONSECUTIVE_SEND_FAILURES = 3;

// Start afresh if nothing has worked for this long, in case our state is at fault
const MAX_FAILING_MS = 30 * 60_000;

type Listing = components['schemas']['ItemSummary'];

// Exit on anything unexpected; systemd restarts us
process.on('unhandledRejection', (reason) => {
	console.error(`Unhandled rejection: ${errorMessage(reason)}`);
	process.exit(1);
});
process.on('uncaughtException', (error) => {
	console.error(`Uncaught exception: ${errorMessage(error)}`);
	process.exit(1);
});

// Check for --seed argument
const isSeedMode = process.argv.includes('--seed');

// Initialize eBay client
const ebayClient = new eBayApi({
	appId: process.env.EBAY_PRODUCTION_CLIENT_ID || '',
	certId: process.env.EBAY_PRODUCTION_CLIENT_SECRET || '',
	endUserCtx: 'contextualLocation=country=AU,zip=2000',
	marketplaceId: eBayApi.MarketplaceId.EBAY_AU,
	sandbox: false,
});

ebayClient.req.instance.interceptors.request.use((config) => {
	config.timeout = EBAY_TIMEOUT_MS;
	return config;
});

// Notifications only need Discord's REST API, so there is no gateway connection
// to keep alive. The client handles rate limits, timeouts and retries.
const discord = new REST({ timeout: 15_000, retries: 3 });

const FOREIGN_SET_SYMBOLS = [
	// Sun and Moon era
	'sm1',
	'sm1+',
	'sm2',
	'sm2+',
	'sm4',
	'sm4+',
	'sm5',
	'sm5+',
	'sm6a',
	'sm6b',
	'sm7a',
	'sm7b',
	'sm8a',
	'sm8b',
	'sm9a',
	'sm9b',
	'sm10a',
	'sm10b',
	'sm11a',
	'sm11b',
	'sm12a',
	// Sword and Shield era
	's1a',
	's2a',
	's3a',
	's4a',
	's5a',
	's6a',
	's7r',
	's8a',
	's8b',
	's9a',
	's10a',
	's10b',
	's11a',
	's12a',
	// Scarlet and Violet era
	'sv1a',
	'sv1b',
	'sv1s',
	'sv2a',
	'sv2p',
	'sv3a',
	'sv4a',
	'sv4k',
	'sv5a',
	'sv5k',
	'sv5m',
	'sv6a',
	'sv7a',
	'sv8a',
	'sv9a',
	'sv10',
	'sv11b',
	'sv11w',
	// Miscellaneous
	'as2a',
	'as4a',
];

const MIN_PRICE = 200; // Minimum price in AUD
const MAX_PRICE = 350; // Maximum price in AUD

// Get all processed listing IDs from database
async function getProcessedListingIds(): Promise<Set<string>> {
	const processedListings = await db
		.select({ itemId: listingsTable.itemId })
		.from(listingsTable);

	return new Set(processedListings.map((listing) => listing.itemId));
}

// Insert new listings into database (batch insert)
async function insertListings(itemIds: string[]): Promise<void> {
	if (itemIds.length === 0) return;

	await db
		.insert(listingsTable)
		.values(itemIds.map((itemId) => ({ itemId })));
}

// Send Discord notification
async function sendDiscordNotification(item: Listing) {
	const embed = new EmbedBuilder()
		.setTitle((item.title || 'Unknown Title').slice(0, 256))
		.setURL(item.itemWebUrl || null)
		.setColor(0x0099ff)
		.addFields(
			{
				name: 'Price',
				value: `$${item.price?.value || 'N/A'} ${item.price?.currency || 'AUD'}`,
				inline: true,
			},
			{
				name: 'Shipping',
				value: item.shippingOptions?.[0]?.shippingCost?.value
					? `$${item.shippingOptions[0].shippingCost.value} ${item.shippingOptions[0].shippingCost.currency || 'AUD'}`
					: 'See listing',
				inline: true,
			},
			{
				name: 'Total Price',
				value: `$${calculateTotalPrice(item)} AUD`,
				inline: true,
			}
		)
		.setTimestamp();

	// Add thumbnail image if available
	if (item.thumbnailImages?.[0]?.imageUrl) {
		embed.setThumbnail(item.thumbnailImages[0].imageUrl);
	} else if (item.image?.imageUrl) {
		embed.setThumbnail(item.image.imageUrl);
	}

	// Set every time: the client discards its token after a single 401 response
	discord.setToken(process.env.DISCORD_BOT_SECRET || '');
	await discord.post(Routes.channelMessages(DISCORD_CHANNEL_ID), {
		body: { embeds: [embed.toJSON()] },
	});
}

// Calculate total price including shipping
function calculateTotalPrice(item: Listing): string {
	const itemPrice = parseFloat(item.price?.value || '0');
	const shippingPrice = parseFloat(
		item.shippingOptions?.[0]?.shippingCost?.value || '0'
	);
	return (itemPrice + shippingPrice).toFixed(2);
}

function errorMessage(error: unknown): string {
	const { message, code, cause } = (error ?? {}) as {
		message?: string;
		code?: string;
		cause?: unknown;
	};
	const text = (message || code || String(error)).slice(0, 300);
	return cause ? `${text} (cause: ${errorMessage(cause)})` : text;
}

// Tell systemd that the loop is still turning (even if a check failed). If these
// stop for longer than WatchdogSec, systemd kills and restarts the process.
async function updateHeartbeat() {
	if (!process.env.NOTIFY_SOCKET) return;
	const child = Bun.spawn(['systemd-notify', 'WATCHDOG=1'], {
		stdout: 'ignore',
		timeout: 10_000,
	});
	await child.exited;
}

// Tell healthchecks.io that a check succeeded. Never fails the monitor.
async function pingHealthcheck() {
	if (!process.env.HEALTHCHECKS_URL) return;
	try {
		await fetch(process.env.HEALTHCHECKS_URL, {
			signal: AbortSignal.timeout(10_000),
		});
	} catch (error) {
		console.warn(`Healthcheck ping failed: ${errorMessage(error)}`);
	}
}

async function searchListings(): Promise<Listing[]> {
	const exclusions = FOREIGN_SET_SYMBOLS.map((symbol) => `-${symbol}`).join(
		' '
	);

	for (let attempt = 1; ; attempt++) {
		try {
			const result = (await ebayClient.buy.browse.search({
				limit: '200',
				q: `(Pokémon, Pokemon) booster box -japanese -japan -jp -empty -korean -etb -metazoo -thai -chinese -equivalent -collection -bundle -"elite trainer box" -"high class" -sticker -stickers -"ex box" -tin -blister -opened -unsealed -used -"uk exclusive" -"vstar universe" -"half booster box" ${exclusions}`,
				sort: 'newlyListed',
				filter: `buyingOptions:{FIXED_PRICE},itemLocationCountry:AU,price:[${MIN_PRICE}..${MAX_PRICE}],priceCurrency:AUD`,
			})) as components['schemas']['SearchPagedCollection'];
			return result.itemSummaries ?? [];
		} catch (error) {
			if (attempt >= EBAY_ATTEMPTS) throw error;
			console.warn(
				`eBay search attempt ${attempt} failed: ${errorMessage(error)}`
			);
			await Bun.sleep(attempt * 2_000);
		}
	}
}

function isWanted(item: Listing): boolean {
	// Skip sellers with feedback below 95%
	if (parseFloat(item.seller?.feedbackPercentage || '0') < 95) return false;

	// Skip listings with price below minimum or above maximum
	const price = item.price?.value ? parseFloat(item.price.value) : null;
	return price === null || (price >= MIN_PRICE && price <= MAX_PRICE);
}

// Main monitoring function
async function monitorListings() {
	const processedIds = await getProcessedListingIds();
	const listings = await searchListings();
	const newListings = listings.filter(
		(item) =>
			item.itemId && !processedIds.has(item.itemId) && isWanted(item)
	);

	console.log(
		`[${new Date().toISOString()}] ${listings.length} found, ${processedIds.size} tracked, ${newListings.length} new`
	);

	if (isSeedMode) {
		await insertListings(newListings.map((item) => item.itemId!));
		console.log(`Seeded ${newListings.length} listings into database`);
		return;
	}

	// Oldest first. A listing is only recorded once its notification has been
	// sent, so anything that fails here is retried on the next check.
	let failures = 0;
	let consecutiveFailures = 0;
	for (const item of newListings.reverse()) {
		try {
			await sendDiscordNotification(item);
			consecutiveFailures = 0;
		} catch (error) {
			failures++;
			console.error(
				`Failed to notify for ${item.itemId}: ${errorMessage(error)}`
			);
			if (++consecutiveFailures >= MAX_CONSECUTIVE_SEND_FAILURES) break;
			continue;
		}
		await insertListings([item.itemId!]);
		console.log(`Notified: ${item.title} (${item.itemId})`);
		await updateHeartbeat();
	}
	if (failures > 0) throw new Error(`${failures} notification(s) failed`);
}

async function main() {
	if (isSeedMode) {
		console.log('Running in seed mode - Discord notifications disabled');
		await monitorListings();
		process.exit(0);
	}

	console.log('Monitor started');
	let lastSuccess = Date.now();

	// One check at a time, aligned to the minute. Deliberately not node-cron:
	// v4.1.0 can wedge permanently when a timer fires a millisecond early.
	while (true) {
		try {
			await monitorListings();
			lastSuccess = Date.now();
			await pingHealthcheck();
		} catch (error) {
			console.error(
				`[${new Date().toISOString()}] Check failed, retrying next minute: ${errorMessage(error)}`
			);
			if (Date.now() - lastSuccess > MAX_FAILING_MS) {
				throw new Error(
					'No successful check in 30 minutes, restarting'
				);
			}
		}
		await updateHeartbeat();
		await Bun.sleep(CHECK_INTERVAL_MS - (Date.now() % CHECK_INTERVAL_MS));
	}
}

main();
