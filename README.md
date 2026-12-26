# Bizzflow ERP

A simple ERP for a small electronics shop, built step by step.

**Stack:** React (Vite) | Node.js + Express | PostgreSQL

## Project structure

```
Bizzflow-ERP/
├── backend/     Express API
├── frontend/    React app
├── database/    SQL migrations and seeds
├── docs/        Guides (SALES_GUIDE.md explains the sales code)
└── README.md
```

Each folder has its own README with details.

## Quick start

For installing and starting the app on a Windows shop laptop, see the
[Windows install guide](docs/INSTALL_WINDOWS.md).

1. **Database:** create `erp_db` and run every file in `database/migrations/` in numeric order (001 to 021). See `database/readme.md`.
2. **Backend:**
   ```bash
   cd backend
   npm install
   cp .env.sample .env     # Windows: copy .env.sample .env
   npm run dev
   ```
   API: http://localhost:5000
3. **Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   App: http://localhost:5173

## Run for the shop

From the project root, build the frontend:

```bash
cd frontend && npm run build
```

Then, from the project root, start the backend:

```bash
cd backend && npm start
```

Open http://localhost:5000.

## Opening balances

Apply the new migration `database/migrations/021_opening_balance.sql` before using
customer or supplier opening balances. It is not applied automatically.

## Backup and restore

The server creates a backup at startup if the newest backup is more than 24 hours old (or none exists), then checks every 6 hours. Automatic backups can be disabled with `AUTO_BACKUP=0`. Create one manually from the Backup page or run `npm run backup` in `backend`. Backups are retained up to `BACKUP_KEEP` files (default 30).

By default, backup files are stored in the project-root `backups/` folder. Set `BACKUP_DIR` to use another folder, and set `PG_DUMP_PATH` if `pg_dump` is not on `PATH`.

To restore, create a **new empty database first**; never restore straight over the live database:

```bash
createdb erp_db_restore
pg_restore -U erp_user -h localhost -d erp_db_restore --no-owner <file>.dump
```

Copy the `backups` folder to a USB drive or another computer regularly.

## What is built

| Module | Status |
| --- | --- |
| Inventory: categories, products, stores, stock, history | Done |
| App layout: top bar, hamburger menu, sidebar | Done |
| Customers (with one Walk-in customer) | Done |
| Sales | Done (see below) |
| Suppliers and Purchases | Next |
| Dashboard and profit report | Planned |
| Login and roles | Planned |
| Backup and data import | Planned |

### Sales features

- Invoices: stock goes down, bill number is created by the database (INV-000001)
- Discount in rupees or percent
- Payments in parts, with method (cash, bank, JazzCash, Easypaisa)
- Previous balance on a new bill, paid oldest bill first (FIFO)
- Customer ledger (khata) with running balance and print
- Receive a payment from the ledger without making a new bill
- Sales return (stock comes back, cash refund)
- Cancel invoice (stock comes back, paid money is refunded)
- Walk-in customer by default (must pay in full)
- Quick "new customer" popup inside the invoice
- Serial number / IMEI and warranty per item
- Due date and overdue bills
- Daily closing report and receivables report (with aging)
- Print: A4 bill, thermal receipt 58mm or 80mm, auto print after save
- Date filter, search (bill, customer, serial), pagination
- Keyboard shortcuts (N, /, Ctrl+S, F2, F4, Esc)
- Warning when selling below cost

## Git workflow

- `main`: stable code only, changed through a pull request
- `develop`: daily work. When a milestone is tested, open a PR from `develop` to `main`
- Small commits with a clear message (`feat(...)`, `fix(...)`, `docs(...)`)
- A new migration must be run on the database before the new code is used

## Important notes

- Never commit `.env` (it has the database password). Use `.env.sample`.
- Records are never hard deleted. Products, stores, customers use `is_active = false`. Bills are cancelled, not deleted.
- Migration files that already ran are never edited. A change is a new numbered file.
- Money rules and debugging help: `docs/SALES_GUIDE.md`.
