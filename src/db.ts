import { Database } from 'bun:sqlite';
import { mkdirSync } from 'fs';
import path from 'path';

// Relative to the repo, so the service and manual runs share one database
const DATABASE_PATH =
	process.env.DATABASE_PATH ||
	path.join(import.meta.dir, '../data/listings.db');

mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });

const db = new Database(DATABASE_PATH, { create: true, strict: true });
db.run('PRAGMA busy_timeout = 5000');
db.run('PRAGMA journal_mode = WAL');
// Flush every write to disk, so a power cut can't cause repeat alerts
db.run('PRAGMA synchronous = FULL');
db.run(`
	CREATE TABLE IF NOT EXISTS listings (
		item_id TEXT PRIMARY KEY,
		seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
	)
`);

const selectAll = db.query<{ item_id: string }, []>(
	'SELECT item_id FROM listings'
);
const insert = db.query('INSERT OR IGNORE INTO listings (item_id) VALUES (?)');

export function getProcessedListingIds(): Set<string> {
	return new Set(selectAll.all().map((row) => row.item_id));
}

export const markProcessed = db.transaction((itemIds: string[]) => {
	for (const itemId of itemIds) insert.run(itemId);
});
