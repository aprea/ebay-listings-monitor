const MIN_PRICE = 200;
const MAX_PRICE = 350;
const MIN_SELLER_FEEDBACK = 95;

const EXCLUDED_TERMS = [
	'japanese',
	'japan',
	'jp',
	'empty',
	'korean',
	'etb',
	'metazoo',
	'thai',
	'chinese',
	'equivalent',
	'collection',
	'bundle',
	'elite trainer box',
	'high class',
	'sticker',
	'stickers',
	'ex box',
	'tin',
	'blister',
	'opened',
	'unsealed',
	'used',
	'uk exclusive',
	'vstar universe',
	'half booster box',
];

// Sets that were only released outside the English-language market
const FOREIGN_SETS = `
	sm1 sm1+ sm2 sm2+ sm4 sm4+ sm5 sm5+ sm6a sm6b sm7a sm7b sm8a sm8b sm9a sm9b
	sm10a sm10b sm11a sm11b sm12a
	s1a s2a s3a s4a s5a s6a s7r s8a s8b s9a s10a s10b s11a s12a
	sv1a sv1b sv1s sv2a sv2p sv3a sv4a sv4k sv5a sv5k sv5m sv6a sv7a sv8a sv9a
	sv10 sv11b sv11w
	as2a as4a
`
	.trim()
	.split(/\s+/);

const SEARCH_URL = `https://api.ebay.com/buy/browse/v1/item_summary/search?${new URLSearchParams(
	{
		q: [
			'(Pokémon, Pokemon) booster box',
			...[...EXCLUDED_TERMS, ...FOREIGN_SETS].map((term) =>
				term.includes(' ') ? `-"${term}"` : `-${term}`
			),
		].join(' '),
		filter: `buyingOptions:{FIXED_PRICE},itemLocationCountry:AU,price:[${MIN_PRICE}..${MAX_PRICE}],priceCurrency:AUD`,
		sort: 'newlyListed',
		limit: '200',
	}
)}`;

// The parts we use of eBay's ItemSummary
export interface Listing {
	itemId: string;
	title: string;
	itemWebUrl: string;
	price: { value: string };
	seller?: { feedbackPercentage?: string };
	shippingOptions?: { shippingCost?: { value: string } }[];
	thumbnailImages?: { imageUrl: string }[];
	image?: { imageUrl: string };
}

let token = { value: '', expiresAt: 0 };

async function getToken(): Promise<string> {
	if (Date.now() < token.expiresAt) return token.value;

	const { EBAY_PRODUCTION_CLIENT_ID, EBAY_PRODUCTION_CLIENT_SECRET } =
		process.env;
	const response = await fetch(
		'https://api.ebay.com/identity/v1/oauth2/token',
		{
			method: 'POST',
			headers: {
				Authorization: `Basic ${btoa(`${EBAY_PRODUCTION_CLIENT_ID}:${EBAY_PRODUCTION_CLIENT_SECRET}`)}`,
			},
			body: new URLSearchParams({
				grant_type: 'client_credentials',
				scope: 'https://api.ebay.com/oauth/api_scope',
			}),
			signal: AbortSignal.timeout(15_000),
		}
	);
	if (!response.ok) throw await failure('login', response);

	const body = (await response.json()) as {
		access_token: string;
		expires_in: number;
	};
	// Renew five minutes early
	token = {
		value: body.access_token,
		expiresAt: Date.now() + (body.expires_in - 300) * 1000,
	};
	return token.value;
}

// The newest matching listings, newest first
export async function searchListings(): Promise<Listing[]> {
	const response = await fetch(SEARCH_URL, {
		headers: {
			Authorization: `Bearer ${await getToken()}`,
			'X-EBAY-C-MARKETPLACE-ID': 'EBAY_AU',
			// Needed for shipping costs
			'X-EBAY-C-ENDUSERCTX': 'contextualLocation=country=AU,zip=2000',
		},
		signal: AbortSignal.timeout(15_000),
	});
	if (response.status === 401) token.expiresAt = 0;
	if (!response.ok) throw await failure('search', response);

	const { itemSummaries = [] } = (await response.json()) as {
		itemSummaries?: Listing[];
	};
	return itemSummaries.filter(isWanted);
}

function isWanted({ price, seller }: Listing): boolean {
	const amount = Number(price?.value);
	return (
		amount >= MIN_PRICE &&
		amount <= MAX_PRICE &&
		Number(seller?.feedbackPercentage) >= MIN_SELLER_FEEDBACK
	);
}

async function failure(action: string, response: Response) {
	const body = (await response.text()).slice(0, 300);
	return new Error(`eBay ${action} returned ${response.status}: ${body}`);
}
