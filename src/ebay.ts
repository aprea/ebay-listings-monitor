import { MAX_PRICE, MIN_PRICE } from './filter.ts';

// Unwanted listings are filtered out in filter.ts, not in the query
const SEARCH_URL = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const SEARCH = {
	q: '(Pokémon, Pokemon) booster box',
	filter: `buyingOptions:{FIXED_PRICE},itemLocationCountry:AU,price:[${MIN_PRICE}..${MAX_PRICE}],priceCurrency:AUD`,
	sort: 'newlyListed',
};
const PAGE_SIZE = 200; // eBay's maximum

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

// One page of listings, newest first. Page 0 is the newest.
export async function searchListings(page: number) {
	const params = new URLSearchParams({
		...SEARCH,
		limit: String(PAGE_SIZE),
		offset: String(page * PAGE_SIZE),
	});
	const response = await fetch(`${SEARCH_URL}?${params}`, {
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

	const { itemSummaries = [], next } = (await response.json()) as {
		itemSummaries?: Listing[];
		next?: string;
	};
	return { listings: itemSummaries, hasMore: Boolean(next) };
}

async function failure(action: string, response: Response) {
	const body = (await response.text()).slice(0, 300);
	return new Error(`eBay ${action} returned ${response.status}: ${body}`);
}
