# Frontend (React + Vite)

React app for the ERP. Talks to the backend with axios. Plain CSS, no UI library.

## Setup

```bash
npm install
npm run dev
```

Open http://localhost:5173. The backend must be running on port 5000.

## Folder structure

```
src/
├── main.jsx                   Starts React, wraps the app in BrowserRouter
├── App.jsx                    Routes (URL -> page)
├── index.css                  All styles
├── api/client.js              axios, baseURL http://localhost:5000/api
├── config/shop.js             Shop name, address, phone (used on prints)
├── utils/printSettings.js     Print mode (A4 / 80mm / 58mm) and printBill()
├── components/
│   ├── Layout.jsx             Top bar, hamburger, sidebar
│   ├── inventory/             Products, Categories, Stores, Stock, History tabs
│   ├── customers/             Customers components
│   └── sales/
│       ├── InvoicesTab.jsx          Bill list, filters, pagination
│       ├── NewInvoiceModal.jsx      Make a new bill
│       ├── InvoiceDetailModal.jsx   View, pay, return, cancel, print
│       ├── ReturnModal.jsx          Return items of a bill
│       ├── ProductPicker.jsx        Search or scroll to pick a product
│       ├── QuickCustomerModal.jsx   New customer from inside the invoice
│       ├── LedgerTab.jsx            Customer khata and print
│       ├── ReceivablesTab.jsx       Who owes how much (aging)
│       ├── DailyTab.jsx             Daily closing report
│       └── PrintPortal.jsx          Print-only copy of a report
└── pages/
    ├── Inventory.jsx
    ├── Customers.jsx
    └── Sales.jsx              4 tabs: Invoices, Customer Ledger, Receivables, Daily closing
```

Import path from `components/sales/`: `import api from '../../api/client'`.

## Pages and routes

| URL | Page |
| --- | --- |
| `/` | Redirects to `/inventory` |
| `/inventory` | Inventory (5 tabs) |
| `/customers` | Customers |
| `/sales` | Sales (4 tabs) |

## How the sales screens fit together

```
Sales.jsx
├── InvoicesTab ── NewInvoiceModal ── ProductPicker, QuickCustomerModal
│              └── InvoiceDetailModal ── ReturnModal
├── LedgerTab
├── ReceivablesTab ("Ledger" button opens LedgerTab for that customer)
└── DailyTab
```

## Printing

- Popups are rendered with `createPortal` into `<body>`. Print CSS hides `#root` and prints only the portal.
- A4 bill: `window.print()`. Thermal receipt: `printBill('80' | '58')` sets `body[data-print="thermal"]` and a page size, then prints.
- Reports (ledger, receivables, daily) use `PrintPortal` for a print-only copy with the shop header.
- Print mode and "print after save" are remembered in `localStorage`.
- Shop details are only in `src/config/shop.js`.

## Keyboard shortcuts

| Key | Where | Action |
| --- | --- | --- |
| `N` | Invoice list | New invoice |
| `/` | Invoice list | Search box |
| `Ctrl+S` | New invoice | Save |
| `F2` | New invoice | Add item row |
| `F4` | New invoice | Amount received |
| `Esc` | Popups | Close |
| Enter | New invoice | Does not save (to avoid mistakes) |

## UI pattern

- Header with title and an action button.
- List or table always visible, forms open in a popup (modal).
- Button classes: `danger` (red), `secondary` (grey).
- Money is shown with `money()` from `InvoicesTab.jsx`.

## Adding a new module (for example Purchases)

1. Create `components/purchases/` and `pages/Purchases.jsx`.
2. Add `<Route path="/purchases" element={<Purchases />} />` in `App.jsx`.
3. Add a `NavLink` in `Layout.jsx` and remove the "(soon)" item.
