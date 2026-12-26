# Frontend

The frontend is the React interface for Bizzflow ERP. It uses Vite for
development and production builds, Axios for API calls, and plain CSS.

See the [root README](../README.md) for the architecture, setup, design rules,
and feature summary. The full Windows setup is in the
[install guide](../docs/INSTALL_WINDOWS.md).

## Run and build

```powershell
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The backend must be
running on port 5000. The Axios client uses `/api`; Vite proxies that prefix to
`http://localhost:5000` during development.

Build the static site with:

```powershell
npm run build
```

The backend serves `frontend/dist` when that folder exists. There is no
frontend test script in `package.json`.

## Pages

| URL | Page content |
| --- | --- |
| `/` | Redirects to `/dashboard`. |
| `/dashboard` | Period totals, balances, stock values, trends, and profit details. |
| `/transactions` | Customer receivables and supplier payables. |
| `/inventory` | Products, categories, warehouses, stock, and movement history. |
| `/customers` | Customer list, contact forms, opening balances, and payments. |
| `/sales` | Invoices, customer ledger, receivables, and daily report. |
| `/suppliers` | Supplier list and opening-balance/contact forms. |
| `/purchases` | Purchases, supplier ledger, and payables. |
| `/expenses` | Expense list, filters, and expense forms. |
| `/backup` | Create, list, and download database dumps. |

`src/App.jsx` maps URLs to pages. `src/components/Layout.jsx` provides the
shared navigation. Page components select tabs; tab components and modals own
their API requests and form state.

## Useful code locations

```text
src/api/client.js                 Shared Axios client with baseURL /api
src/config/shop.js                Shop details printed on bills and reports
src/utils/money.js                Amount display formatting
src/utils/dates.js                YYYY-MM-DD date helpers
src/utils/printSettings.js        Print mode and browser print helper
src/components/sales/             Invoice, payment, return, ledger, and report UI
src/components/purchases/         Purchase, supplier payment, and return UI
src/components/inventory/         Product, warehouse, stock, and history tabs
src/pages/                        URL-level page components
```

The browser print flow uses `window.print()`. Reports render a print-only copy
through `PrintPortal`; shop print details come from `src/config/shop.js`.
