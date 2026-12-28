import { Database } from 'bun:sqlite';
import { mkdirSync } from 'fs';

const DATA_DIR = `${import.meta.dir}/../data`;

mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(`${DATA_DIR}/listings.db`);
// Wait if a manual --seed run is writing at the same time
db.run('PRAGMA busy_timeout = 5000');
db.run(`
	CREATE TABLE IF NOT EXISTS listings (
		item_id TEXT PRIMARY KEY,
		seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
	)
`);

const select = db.query('SELECT 1 FROM listings WHERE item_id = ?');
const insert = db.query('INSERT OR IGNORE INTO listings (item_id) VALUES (?)');

export function isSeen(itemId: string): boolean {
	return select.get(itemId) !== null;
}

export function markSeen(itemId: string) {
	insert.run(itemId);
}
