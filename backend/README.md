# Backend (Express API)

Node.js + Express + PostgreSQL (`pg`). ES modules (`import ... from '...js'`).

## Setup

```bash
npm install
cp .env.sample .env      # Windows: copy .env.sample .env
npm run dev
```

`.env`:

```
PORT=5000
DATABASE_URL=postgresql://erp_user:YOUR_PASSWORD@localhost:5432/erp_db
```

After you change a backend file, restart the server (`Ctrl+C`, then `npm run dev`) if nodemon did not restart it.

## Folder structure

```
src/
├── main.js            Starts the server
├── app.js             Express app, middleware, routes
├── db/index.js        PostgreSQL connection pool
├── routes/            URL -> controller
└── controllers/       Logic and SQL
    ├── invoices.controller.js    Sales (the biggest file)
    └── reports.controller.js     Daily closing, receivables
```

Flow: **request -> route -> controller -> database -> JSON response**

## API

Base URL: `http://localhost:5000/api`

### Health
`GET /health`, `GET /health/db`

### Inventory
| Group | Endpoints |
| --- | --- |
| Categories `/categories` | GET, POST, PUT `/:id`, DELETE `/:id` |
| Products `/products` | GET, GET `/:id`, GET `/sku/:sku`, POST, PUT `/:id`, DELETE `/:id` (soft) |
| Warehouses `/warehouses` | GET, POST, PUT `/:id`, DELETE `/:id` (soft) |
| Stock `/stock` | GET, POST (add), GET `/warehouse/:id`, GET `/product/:id`, POST `/adjust`, POST `/transfer`, GET `/movements` |
| Customers `/customers` | List, create (name, phone, email, address), update, delete. See `customers.routes.js` |

### Invoices `/invoices`
| Method | URL | Purpose |
| --- | --- | --- |
| GET | `/invoices` | List. Query: `status`, `customer_id`, `search` (bill no, customer, serial/IMEI), `from`, `to`, `overdue=1`, `page`, `page_size`. Returns `{ rows, total_count, sum_total, sum_paid, page, page_size }` |
| POST | `/invoices` | Create a bill (stock down, payments, FIFO on old bills) |
| GET | `/invoices/:id` | One bill with items (serials, returned_qty), payments, returns |
| POST | `/invoices/:id/payments` | Receive money on one bill (`amount`, `method`, `note`) |
| POST | `/invoices/:id/returns` | Return items (`items: [{ invoice_item_id, quantity }]`, `refund_method`, `note`) |
| PUT | `/invoices/:id/due-date` | Set or clear the due date (`due_date`) |
| POST | `/invoices/:id/cancel` | Cancel (stock back, paid money refunded). Optional `refund_method` |
| GET | `/invoices/customer/:id/balance` | Customer's unpaid total and open bills |
| GET | `/invoices/customer/:id/ledger?from=&to=` | Khata: summary, rows with running balance, unpaid bills |
| POST | `/invoices/customer/:id/payments` | Receive money from a customer, applied oldest bill first |

Create invoice body:

```json
{
  "customer_id": 1,
  "warehouse_id": 1,
  "items": [
    { "product_id": 3, "quantity": 2, "unit_price": 1500,
      "serials": ["SN1", "SN2"], "warranty_months": 12 }
  ],
  "discount_type": "percent",
  "discount_value": 10,
  "amount_received": 1000,
  "payment_method": "cash",
  "apply_to_previous": true,
  "due_date": "2026-12-30",
  "note": "optional"
}
```

- No `customer_id` means the Walk-in customer.
- `unit_price` is optional (product selling price is used).
- Serials are optional; if given, their count must equal the quantity.

### Reports `/reports`
| URL | Purpose |
| --- | --- |
| `GET /reports/daily?date=YYYY-MM-DD` | Sale, returns, cash/bank/wallet totals, old dues received |
| `GET /reports/receivables?search=` | Who owes how much, with aging (0-30, 31-60, 60+) and overdue |

## Business rules (sales)

- `invoices.total` is the amount of that bill after discount and after returns.
- `balance = total - amount_paid`. Status: paid, partial, unpaid, cancelled (a bill with total 0 after a full return is shown as "returned" in the UI).
- Received money goes to the oldest unpaid bills first, the rest to the new bill.
- Walk-in customer: no previous balance, must pay in full.
- A refund is a payment with a negative amount.
- A serial number cannot be sold twice while the first sale is still live.
- Every stock change is written to `stock_movements` (types: opening, add, adjustment, transfer_in, transfer_out, sale, sale_cancel, sale_return).
- Everything that changes several tables runs in one transaction (`BEGIN / COMMIT / ROLLBACK`).

## Status codes

| Code | Meaning |
| --- | --- |
| 200 / 201 | OK / Created |
| 400 | Wrong or missing data |
| 404 | Not found |
| 409 | Conflict (not enough stock, serial already sold, record in use, already cancelled) |
| 500 | Server error (look at the terminal) |

## Things to remember

- PostgreSQL `NUMERIC` comes back as a string in JSON. The code uses `Number(...)` and `round2(...)`.
- Order of routes matters: `/customer/:id/...` routes come before `/:id`.
- Stock rows are locked with `FOR UPDATE` and sorted by product id, so two cashiers do not clash.
