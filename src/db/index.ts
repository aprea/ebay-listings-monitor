import { drizzle } from 'drizzle-orm/node-postgres';

export const db = drizzle({
	connection: {
		connectionString: process.env.DATABASE_URL!,
		connectionTimeoutMillis: 10_000,
		query_timeout: 15_000,
	},
});

// Without a listener, a dropped idle connection would crash the process
db.$client.on('error', (error) => {
	console.error(`Database connection error: ${error.message}`);
});
