// This test preload blocks tests from using a configured shop database.
// It selects the in-memory PGlite database before test modules load.
if (process.env.DATABASE_URL) {
  console.error('Refusing to run tests while DATABASE_URL is set. Tests must use PGlite only.');
  process.exit(1);
}

process.env.USE_PGLITE = '1';
