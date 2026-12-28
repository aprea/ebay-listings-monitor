import type { Listing } from './ebay.ts';

const MESSAGES_URL =
	'https://discord.com/api/v10/channels/1378646860612505692/messages';

export async function sendListing(listing: Listing) {
	const price = Number(listing.price.value);
	const shipping = listing.shippingOptions?.[0]?.shippingCost?.value;
	const image = listing.thumbnailImages?.[0] ?? listing.image;

	const embed = {
		title: listing.title,
		url: listing.itemWebUrl,
		color: 0x0099ff,
		fields: [
			{ name: 'Price', value: aud(price) },
			{
				name: 'Shipping',
				value: shipping ? aud(Number(shipping)) : 'See listing',
			},
			{ name: 'Total Price', value: aud(price + Number(shipping ?? 0)) },
		].map((field) => ({ ...field, inline: true })),
		thumbnail: image && { url: image.imageUrl },
		timestamp: new Date().toISOString(),
	};

	let response = await post({ embeds: [embed] });
	// If Discord rejects the embed, send a plain link so that one odd listing
	// can't hold up the rest
	if (response.status === 400) {
		response = await post({
			content: `${listing.title}\n${listing.itemWebUrl}`,
		});
	}
	if (!response.ok) {
		const body = (await response.text()).slice(0, 300);
		throw new Error(`Discord returned ${response.status}: ${body}`);
	}
}

async function post(message: object): Promise<Response> {
	const response = await fetch(MESSAGES_URL, {
		method: 'POST',
		headers: {
			Authorization: `Bot ${process.env.DISCORD_BOT_SECRET}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify(message),
		signal: AbortSignal.timeout(15_000),
	});
	if (response.status !== 429) return response;

	// Rate limited: Discord says how many seconds to wait
	await Bun.sleep(Number(response.headers.get('Retry-After') ?? 5) * 1000);
	return post(message);
}

function aud(amount: number): string {
	return `$${amount.toFixed(2)} AUD`;
}
