// This file creates the shared PostgreSQL connection pool.
// Controllers and services use this pool to run database queries.
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required. Set it in backend/.env before starting the server.');
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

// Other backend modules share this pool instead of opening separate connections.
export default pool;