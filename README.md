# Bizzflow ERP

Bizzflow ERP helps a small electronics shop track sales, stock, customer dues,
supplier bills, expenses, and business reports. It runs locally on the shop's
computer and stores its records in PostgreSQL.

## What it can do

- Keep products, categories, warehouse locations, stock counts, and stock history.
- Create sales invoices, accept partial payments, print bills, and record returns.
- Track serial numbers / IMEIs, warranty months, due dates, and overdue bills.
- Keep customer and supplier ledgers, including opening balances.
- Record purchases, supplier payments, purchase returns, and expenses.
- Show sales, cost of goods sold, expenses, profit, cash movement, and stock value.
- Create and download PostgreSQL backups.

## Technology

- Frontend: React and Vite
- API: Node.js and Express
- Database: PostgreSQL, accessed through the `pg` package
- Backend tests: Node's test runner with an in-memory PGlite database

## How the parts connect

```text
React pages
    | Axios requests to /api
    v
Express routes -> controllers -> PostgreSQL
```

In development, Vite forwards `/api` requests to the local Express server.
For shop use, Express can also serve the built frontend.

## Folders and important files

```text
backend/                 Express app, routes, controllers, backup service, tests
frontend/                React pages, components, API client, and styles
database/migrations/     Ordered SQL changes, 001 through 021
database/schema_snapshot.sql  Current database schema for a new installation
database/seeds/          Optional development seed data
docs/INSTALL_WINDOWS.md  Full Windows and PostgreSQL setup guide
docs/PROJECT_EXPLAINED.md  Roman Urdu interview study guide
backups/                 Default folder for database dumps
start-shop.bat           Start the backend and open the local shop page
```

## First setup

For PostgreSQL installation, database-user setup, and the full Windows steps,
follow the [Windows install guide](docs/INSTALL_WINDOWS.md). Do not apply both
the schema snapshot and all migrations to the same database.

After PostgreSQL is ready:

1. Copy `backend\.env.sample` to `backend\.env` and set `DATABASE_URL` for the
   local database. Keep `.env` private; do not commit it.
2. Install and start the backend from PowerShell:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

3. In a second terminal, start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

Open [http://localhost:5173](http://localhost:5173). The backend listens on
port 5000 by default.

## Run for the shop

Build the frontend once, then start the backend:

```powershell
cd frontend
npm run build
cd ..\backend
npm start
```

Open [http://localhost:5000](http://localhost:5000). After the build, you can
also run `start-shop.bat` from the project folder. It starts the backend and
opens the browser. Keep the backend window open. The default server address is
`127.0.0.1`, so the app is intended for use on that computer.

## Tests and build

Run backend tests from `backend`:

```powershell
npm test
```

The test setup uses PGlite in memory and refuses to run against a configured
shop `DATABASE_URL`. There is no frontend test script; build the frontend with
`npm run build` from `frontend`.

## Backup and restore

The server checks for a backup at startup and every six hours. It creates one
if there is no backup from the last 24 hours. Backups use PostgreSQL `pg_dump`
custom format. The default folder is `backups`; `BACKUP_DIR` can change it.
`BACKUP_KEEP` sets the number of files to retain (default 30), and
`AUTO_BACKUP=0` disables scheduled backups. You can also create a backup from
the Backup page or run `npm run backup` from `backend`.

Restore is a manual PostgreSQL task, not an in-app action. Restore a dump into
a **new, empty database** with `pg_restore`; do not restore over the live
database. The [Windows install guide](docs/INSTALL_WINDOWS.md#6-restore-a-backup-without-overwriting-the-live-database)
shows the commands.

## Migrations

For a fresh database, use the current `schema_snapshot.sql` as shown in the
Windows install guide. The migration files document schema history, but the
chain currently has a setup issue: migration 002 creates an index on
`products.is_active`, and migrations 001–021 do not add that column. A fresh
migration-only setup may stop at 002. Do not apply both the snapshot and the
migrations to the same database.

| File | Purpose |
| --- | --- |
| `001_create_categories.sql` | Creates product categories. |
| `002_create_products.sql` | Creates products and an active-SKU index; see the setup warning above. |
| `003_create_warehouses.sql` | Creates warehouse locations and the active-code unique index. |
| `004_create_stock.sql` | Tracks quantity for each product at each warehouse. |
| `005_create_stockmovement.sql` | Records stock changes and their reasons. |
| `006_create_customers.sql` | Creates customers and seeds a walk-in customer row. |
| `007_create_sales_tables.sql` | Creates invoices, invoice items, payments, and invoice numbers. |
| `008_invoice_previous_balance.sql` | Adds prior-balance and prior-payment fields to invoices. |
| `009_invoice_discount.sql` | Adds invoice subtotal and discount fields. |
| `010_payment_method.sql` | Adds allowed payment methods to customer payments. |
| `011_invoice_item_cost.sql` | Saves item cost at sale time; old rows use the then-current cost. |
| `012_sales_returns.sql` | Adds sales returns, return items, and negative refund payments. |
| `013_walkin_customer.sql` | Marks one customer as the walk-in customer. |
| `014_serials_warranty_due.sql` | Adds serial / IMEI rows, warranty months, and invoice due dates. |
| `015_create_suppliers.sql` | Creates supplier records and their starting-balance field. |
| `016_create_purchases.sql` | Creates purchases, purchase items, supplier payments, and bill numbers. |
| `017_purchase_returns.sql` | Adds purchase returns, return items, and returned quantities. |
| `018_create_expenses.sql` | Creates dated, categorized shop expenses. |
| `019_serial_returned.sql` | Tracks when a sold serial number has been returned. |
| `020_paid_not_more_than_total.sql` | Adds checks that paid amounts do not exceed bill totals. |
| `021_opening_balance.sql` | Adds opening-row flags, number sequences, and lookup indexes. |

## Key design decisions

- **Money:** Bills use PostgreSQL `NUMERIC(12,2)`. The code rounds calculated
  amounts to two decimal places before comparing or saving them.
- **FIFO payments:** A customer or supplier payment covers the oldest unpaid
  bills first. Any extra payment is rejected if it exceeds the total due.
- **Opening balances:** Old dues are special invoice or purchase rows, not new
  sales or purchases. They count in balances but are left out of sales/profit.
- **Serials:** A sale can save one serial / IMEI per unit. A return must identify
  which tracked serial came back.
- **Transactions and locks:** Related bill, payment, stock, and history writes
  use a database transaction. `FOR UPDATE` locks rows being changed so a
  concurrent request cannot spend the same stock or balance.

## Current limits

There is no login or PIN yet. The default workflow is for one shop and one
owner on one local computer; it does not provide user roles, a mobile app, or
CSV/Excel report exports. See [PROJECT_EXPLAINED.md](docs/PROJECT_EXPLAINED.md)
for the limits and known UI error-handling issues.

## More details

- [Backend guide](backend/README.md)
- [Frontend guide](frontend/README.md)
- [Database guide](database/README.md)
