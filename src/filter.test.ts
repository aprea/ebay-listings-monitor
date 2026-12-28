import { expect, test } from 'bun:test';
import { rejectionReason } from './filter.ts';

const listing = ({
	title = 'Pokemon Booster Box',
	price = '240.00',
	feedback = '100.0' as string | undefined,
}) => ({
	itemId: '1',
	title,
	itemWebUrl: 'https://www.ebay.com.au/itm/1',
	price: { value: price },
	seller: { feedbackPercentage: feedback },
});

// Real eBay titles, apart from the SV10 one
const WANTED = [
	'Pokémon TCG Booster Box - M3 Perfect Order sealed',
	'[Sealed] Pokémon TCG - Mega Evolution ME06 - Delta Reign Booster Box',
	'[PRE-ORDER] POKÉMON TCG: Mega Evolution 7 Flowing Fists - Booster Box',
	'Pokémon TCG Delta Reign – Sealed 36 pack Booster Box + Protective Acrylic Case',
	'Pokemon TCG: Perfect Order - Booster Box (PROTECTOR + FREE SHIPPING)',
	'Pokémon TCG Mega Evolution—Delta Reign Booster Box 36 Packs English with case',
	'Pokémon TCG Mega Evolution Pitch Black Booster Box Cards SEALED 36x Packs',
	'Pokémon TCG Chilling Reign Booster Box. 120 Cards, In English 🩵',
];

const UNWANTED = [
	'2 BOXES Pokemon Card Aura Seeker M7 Booster Box Sealed Hadou Seeker AU Seller',
	'Pokémon M6a: MEGA Expansion 30th Celebration Booster Box',
	'2 x Pokémon TCG 30th Celebration Booster Box 6pk',
	'Lot 2 Booster Box Pokémon 30th Anniversary Celebration Featory Sealed IN STOCK',
	'MEGA Pokémon TCG 30th CelebrationJapanese Booster Box',
	'Pokémon TCG Mega Dream ex HighClass Booster Box Sealed w/shrink *Authentic*',
	'Pokemon SV10 Booster Box Sealed',
	'2 X MEGA M5 ABYSS EYE - POKEMON TCG - BOOSTER BOX',
	'#001 - Pokemon Mega Dream ex Booster Box ',
	'Pokemon Black Bolt Booster Box Deluxe (JPN)',
	'Pokémon TCG: Sword & Shield- S9-I Star Birth (Indonesian), Booster Box x1',
	'10xJapanese Pokemon SML Booster Box Magnetic Acrylic Case (Vstar,Climax,Shiny V)',
	'Pokemon TCG Sword Shield Build Battle Box 2020 Zacian Booster Sealed',
	'Pokémon TCG Unova Heavy Hitters Premium Box S&V B&W Booster Promo',
	'Pokémon Mega Evolutions Pitch Black Half Booster Display Box 18 Packs',
	"💓 PRESALE 3 X Pokemon TCG Valentine's Box 2027 Collect & Share 20 Booster Packs",
	'Pokémon TCG Surging Sparks Booster Bundle+Elite Trainer box 2-Pack',
	'10x Acrylic Display Case for Pokémon Booster Box - Protective Storage Display',
];

test.each(WANTED)('keeps %s', (title) => {
	expect(rejectionReason(listing({ title }))).toBeNull();
});

test.each(UNWANTED)('drops %s', (title) => {
	expect(rejectionReason(listing({ title }))).toBeString();
});

const reason = (values: Parameters<typeof listing>[0]) =>
	rejectionReason(listing(values));

test('wants recent sets only when under their limit', () => {
	const title = 'Pokémon TCG: Mega Evolution – Delta Reign Booster Box';
	expect(reason({ title, price: '249.99' })).toBeNull();
	expect(reason({ title, price: '250.00' })).toBe(
		'delta reign not under $250'
	);

	const preorder = 'PREORDER:Pokemon TCG Flowing Fists Booster Box English';
	expect(reason({ title: preorder, price: '269.99' })).toBeNull();
	expect(reason({ title: preorder, price: '270.00' })).toBe(
		'flowing fists not under $270'
	);

	// Other sets keep the normal limit
	const older = 'Pokemon Chilling Reign Booster Box';
	expect(reason({ title: older, price: '349.00' })).toBeNull();
});

test('gives the reason', () => {
	expect(reason({ title: 'Pokemon Abyss Eye Booster Box' })).toBe(
		'abyss eye'
	);
	expect(reason({ price: '200.00', feedback: '95.0' })).toBeNull();
	expect(reason({ price: '350.00' })).toBeNull();
	expect(reason({ price: '199.99' })).toBe('price');
	expect(reason({ price: '350.01' })).toBe('price');
	expect(reason({ feedback: '94.9' })).toBe('feedback');
	expect(rejectionReason({ ...listing({}), seller: {} })).toBe('feedback');
});
