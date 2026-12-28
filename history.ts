// Show what the monitor decided about listings, newest first:
//   bun run history [words from the title, or a rejection reason]
import { db } from './src/db.ts';

const search = `%${process.argv.slice(2).join(' ')}%`;

console.table(
	db
		.query(
			`SELECT
				datetime(seen_at, 'localtime') AS time,
				ifnull('rejected: ' || rejected_by, 'sent') AS decision,
				price, feedback, title, item_id
			FROM listings
			WHERE title LIKE ?1 OR rejected_by LIKE ?1
			ORDER BY seen_at DESC
			LIMIT 50`
		)
		.all(search)
);
