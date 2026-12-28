import type { Listing } from './ebay.ts';

export const MIN_PRICE = 200;
export const MAX_PRICE = 350;
const MIN_SELLER_FEEDBACK = 95;

// Easy to find at full price, so only wanted when unusually cheap
const RECENT_SETS = [
	'perfect order',
	'chaos rising',
	'rising chaos',
	'pitch black',
	'delta reign',
];
const RECENT_SET_PRICE = 250; // must be under this

// Whole words or phrases that rule a listing out, matched against the title
// after normalise(): lower case, with punctuation as spaces
const EXCLUDED_TERMS = [
	// Languages
	'japanese',
	'japan',
	'jp',
	'jpn',
	'korean',
	'chinese',
	'cn',
	'thai',
	'indonesian',
	'indonesia',

	// Products other than a full booster box
	'etb',
	'elite trainer box',
	'collection',
	'bundle',
	'tin',
	'blister',
	'ex box',
	'v box',
	'premium box',
	'battle box',
	'build battle',
	'build and battle',
	'half booster',
	'half display',
	'focused fighters',
	'adventure chest',
	'mini portfolio',
	'valentines',
	'mystery box',
	'high class',
	'gem pack',
	'enhanced expansion',

	// Empty boxes, accessories and imitations
	'empty',
	'opened',
	'unsealed',
	'used',
	'sticker',
	'stickers',
	'acrylic display',
	'magnetic acrylic',
	'magnetic lid',
	'clear protector',
	'figure protection',
	'custom cards',
	'metazoo',
	'equivalent',
	'not pokemon',
	'uk exclusive',

	// Sets sold under these names only outside the English-language market.
	// Codes like M3 are left out: sellers also use them for English sets.
	'mega brave',
	'mega symphonia',
	'inferno x',
	'mega dream',
	'nihil zero',
	'munikis zero',
	'ninja spinner',
	'abyss eye',
	'storm emeralda',
	'aura seeker',
	'30th celebration',
	'30th celebrations',
	'30th anniversary celebration',
	'triplet beat',
	'snow hazard',
	'clay burst',
	'ruler of the black flame',
	'raging surf',
	'ancient roar',
	'future flash',
	'shiny treasure',
	'wild force',
	'cyber judge',
	'crimson haze',
	'mask of change',
	'night wanderer',
	'stellar miracle',
	'paradise dragona',
	'super electric breaker',
	'terastal festival',
	'battle partners',
	'heat wave arena',
	'glory of team rocket',
	'shiny star v',
	'silver lance',
	'jet black spirit',
	'eevee heroes',
	'fusion arts',
	'vmax climax',
	'star birth',
	'time gazer',
	'space juggler',
	'dark phantasma',
	'lost abyss',
	'incandescent arcana',
	'paradigm trigger',
	'vstar universe',
];

const EXCLUDED_SET_CODES = `
	sm1 sm2 sm4 sm5 sm6a sm6b sm7a sm7b sm8a sm8b sm9a sm9b
	sm10a sm10b sm11a sm11b sm12a
	s1a s2a s3a s4a s5a s6a s7r s8a s8b s9a s10a s10b s11a s12a
	sv1a sv1b sv1s sv2a sv2p sv3a sv4a sv4k sv5a sv5k sv5m sv6a sv7a sv8a sv9a
	sv10 sv11b sv11w
	as2a as4a
	m1l m1s m2a m6a
`
	.trim()
	.split(/\s+/);

const EXCLUSIONS = [...EXCLUDED_TERMS, ...EXCLUDED_SET_CODES];

// The filter that rules a listing out, or null if it's wanted
export function rejectionReason(listing: Listing): string | null {
	const price = Number(listing.price?.value);
	const feedback = Number(listing.seller?.feedbackPercentage);

	// Written so that a missing value (NaN) is rejected
	if (!(price >= MIN_PRICE && price <= MAX_PRICE)) return 'price';
	if (!(feedback >= MIN_SELLER_FEEDBACK)) return 'feedback';

	const title = ` ${normalise(listing.title)} `;
	const inTitle = (term: string) => title.includes(` ${term} `);

	const exclusion = EXCLUSIONS.find(inTitle);
	if (exclusion) return exclusion;

	const recentSet = RECENT_SETS.find(inTitle);
	if (recentSet && price >= RECENT_SET_PRICE) {
		return `${recentSet} not under $${RECENT_SET_PRICE}`;
	}
	return null;
}

function normalise(title: string): string {
	return title
		.normalize('NFD')
		.replace(/[\u0300-\u036f'’]/g, '') // accents and apostrophes
		.replace(/([a-z])([A-Z])/g, '$1 $2') // "CelebrationJapanese"
		.toLowerCase()
		.replace(/\b(\d+)x(?=[a-z])/g, '$1x ') // "10xJapanese"
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}
