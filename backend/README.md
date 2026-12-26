# Backend

The backend is the Express API for Bizzflow ERP. It reads and writes PostgreSQL
records through the `pg` connection pool.

See the [root README](../README.md) for the architecture, setup, design rules,
and migration list. For full Windows database setup, use the
[install guide](../docs/INSTALL_WINDOWS.md).

## Run it

Create `backend/.env` from `.env.sample` and set `DATABASE_URL` to the local
PostgreSQL database. Do not commit `.env`.

```powershell
npm install
npm run dev
```

`npm start` starts the server without nodemon. By default it listens on
`127.0.0.1:5000`. If `frontend/dist` exists, Express also serves the built
frontend. The `/health` and `/health/db` routes check the server and database.

## Code map

```text
src/app.js                 Middleware and API route mounting
src/main.js                Server startup and scheduled backup check
src/db/index.js            Shared PostgreSQL pool
src/routes/                HTTP method and URL to controller mapping
src/controllers/           Validation, business rules, SQL, and responses
src/services/backup.js     pg_dump, backup listing, and retention
scripts/backup.js          Manual backup command
tests/                     PGlite-backed backend tests
```

Request flow:

```text
Browser -> /api route -> controller -> PostgreSQL -> JSON response
```

## API areas

- `/api/categories`, `/api/products`, `/api/warehouses`: catalogue and locations.
- `/api/stock`: quantities, adjustments, transfers, and movement history.
- `/api/customers`, `/api/suppliers`: contact records and opening balances.
- `/api/invoices`: sales bills, payments, returns, balances, and customer ledger.
- `/api/purchases`: purchase bills, supplier payments, returns, and payables.
- `/api/expenses`: dated expense records and categories.
- `/api/dashboard`, `/api/reports`: shop totals, profit, daily close, and balances.
- `/api/backups`: list and create dumps; download is restricted to local callers.

The frontend uses the `/api` prefix. In development, Vite forwards it to port
5000. The backend's default CORS list allows the local Vite URLs.

## Tests and backups

Run tests from this folder:

```powershell
npm test
```

Tests replace the PostgreSQL pool with in-memory PGlite and refuse to run when
a shop `DATABASE_URL` is set. The test setup loads `database/schema_snapshot.sql`
when present.

Run `npm run backup` to create a dump manually. When enabled, the server checks
at startup and every six hours whether a backup is due. See the root README
for backup settings and restore guidance.

## Important limit

The API has no login, PIN, or role checks. Its default bind address is the local
computer (`127.0.0.1`); do not treat CORS as authentication.
