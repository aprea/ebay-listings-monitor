import { Database } from 'bun:sqlite';
import { mkdirSync } from 'fs';
import type { Listing } from './ebay.ts';

const DATA_DIR = `${import.meta.dir}/../data`;

mkdirSync(DATA_DIR, { recursive: true });
export const db = new Database(`${DATA_DIR}/listings.db`);
// Wait if another process, such as a manual --seed run, is writing
db.run('PRAGMA busy_timeout = 5000');

// One row per listing, with the latest decision about it. rejected_by is the
// filter that ruled it out, or null if it was sent. Listings sent before
// 2026-12-28 have no title, price or feedback.
db.run(`
	CREATE TABLE IF NOT EXISTS listings (
		item_id TEXT PRIMARY KEY,
		seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
		title TEXT,
		price REAL,
		feedback REAL,
		rejected_by TEXT
	)
`);

const selectSent = db.query(
	'SELECT 1 FROM listings WHERE item_id = ? AND rejected_by IS NULL'
);

// Only writes when something changed, and never undoes a sent listing
const upsert = db.query(`
	INSERT INTO listings (item_id, title, price, feedback, rejected_by)
	VALUES (?, ?, ?, ?, ?)
	ON CONFLICT (item_id) DO UPDATE SET
		seen_at = CURRENT_TIMESTAMP,
		title = excluded.title,
		price = excluded.price,
		feedback = excluded.feedback,
		rejected_by = excluded.rejected_by
	WHERE rejected_by IS NOT NULL
		AND (rejected_by IS NOT excluded.rejected_by OR price IS NOT excluded.price)
`);

export function isSent(itemId: string): boolean {
	return selectSent.get(itemId) !== null;
}

export function record(listing: Listing, rejectedBy: string | null) {
	upsert.run(
		listing.itemId,
		listing.title,
		Number(listing.price?.value),
		Number(listing.seller?.feedbackPercentage),
		rejectedBy
	);
}
