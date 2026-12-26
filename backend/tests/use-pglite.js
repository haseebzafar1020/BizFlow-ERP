// This file builds an isolated PostgreSQL-compatible database for backend tests.
// It loads the schema and replaces pg.Pool so controllers use PGlite in memory.
// Tests call resetDatabase before each case to keep their data separate.
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.USE_PGLITE !== '1' || process.env.DATABASE_URL) {
  console.error('Tests require USE_PGLITE=1. They run only against an in-memory PGlite database.');
  process.exit(1);
}

process.env.DATABASE_URL = 'postgres://pglite-only.invalid/erp_test';

export const database = new PGlite();

const snapshotPath = fileURLToPath(new URL('../../database/schema_snapshot.sql', import.meta.url));
const migrationsPath = fileURLToPath(new URL('../../database/migrations/', import.meta.url));

// Prefer the current schema snapshot; apply migrations only when it is absent.
if (existsSync(snapshotPath)) {
  let schema = await readFile(snapshotPath, 'utf8');
  schema = schema
    .replace(/^\\(?:restrict|unrestrict)\b.*$/gm, '')
    .replace(/^SET\b[^;]*;\s*$/gim, '')
    .replace(/^ALTER (?:TABLE|SEQUENCE) .* OWNER TO .*;\s*$/gim, '')
    .replace(/^GRANT\b[^;]*;\s*$/gim, '')
    .replace(/^ALTER DEFAULT PRIVILEGES\b[^;]*;\s*$/gim, '');
  await database.exec(schema);
} else {
  const migrationFiles = (await readdir(migrationsPath))
    .filter((name) => name.endsWith('.sql'))
    .sort();
  for (const name of migrationFiles) {
    await database.exec(await readFile(join(migrationsPath, name), 'utf8'));
  }
}

await database.exec('SET search_path TO public');

class PGlitePool {
  constructor() {
    this.database = database;
  }

  on() {
    return this;
  }

  query(sql, values) {
    return this.database.query(sql, values);
  }

  async connect() {
    return {
      query: (sql, values) => this.database.query(sql, values),
      release() {},
    };
  }
}

pg.Pool = PGlitePool;

// Clear every public table and restart ids so each test starts from a clean state.
export async function resetDatabase() {
  const { rows } = await database.query(
    `SELECT tablename
     FROM pg_tables
     WHERE schemaname = 'public'
     ORDER BY tablename`
  );
  if (rows.length === 0) return;
  const tables = rows.map(({ tablename }) => `"public"."${tablename.replaceAll('"', '""')}"`);
  await database.exec(`TRUNCATE TABLE ${tables.join(', ')} RESTART IDENTITY CASCADE`);
}
