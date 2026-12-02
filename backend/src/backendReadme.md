# Backend (Express API)

Node.js + Express + PostgreSQL (`pg`). Uses ES modules (`import ... from '...js'`).

## Setup

```bash
npm install
cp .env.sample .env      # on Windows: copy .env.sample .env
npm run dev
```

Edit `.env`:

```
PORT=5000
DATABASE_URL=postgresql://erp_user:YOUR_PASSWORD@localhost:5432/erp_db
```

Never commit `.env`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start with nodemon (auto restart) |
| `npm start` | Start normally |

## Folder structure

```
src/
├── main.js            Starts the server
├── app.js             Express app, middleware, routes
├── db/index.js        PostgreSQL connection pool
├── routes/            URL → controller
└── controllers/       Logic and SQL queries
```

Flow: **request → route → controller → database → JSON response**

## API endpoints

Base URL: `http://localhost:5000/api`

### Health

| Method | URL | Purpose |
| --- | --- | --- |
| GET | `/health` | Server is running |
| GET | `/health/db` | Database is connected |

### Categories `/categories`

| Method | URL | Purpose |
| --- | --- | --- |
| GET | `/categories` | List all |
| POST | `/categories` | Create (`name`) |
| PUT | `/categories/:id` | Update |
| DELETE | `/categories/:id` | Delete (blocked if it has products) |

### Products `/products`

| Method | URL | Purpose |
| --- | --- | --- |
| GET | `/products` | List active products with `total_stock` |
| GET | `/products/:id` | One product |
| GET | `/products/sku/:sku` | One product by SKU |
| POST | `/products` | Create. Optional `warehouse_id` + `quantity` adds opening stock |
| PUT | `/products/:id` | Update details (not stock) |
| DELETE | `/products/:id` | Soft delete |

Create body:

```json
{
  "category_id": 1,
  "warehouse_id": 1,
  "name": "Keyboard",
  "sku": "KB-001",
  "description": "USB keyboard",
  "cost_price": 1500,
  "selling_price": 2000,
  "quantity": 50
}
```

### Warehouses (Stores) `/warehouses`

| Method | URL | Purpose |
| --- | --- | --- |
| GET | `/warehouses` | List active stores |
| POST | `/warehouses` | Create (`name`, `code`, `address`) |
| PUT | `/warehouses/:id` | Update |
| DELETE | `/warehouses/:id` | Soft delete (blocked if the store still has stock) |

### Stock `/stock`

| Method | URL | Purpose |
| --- | --- | --- |
| GET | `/stock` | All stock (product + store + quantity) |
| POST | `/stock` | Add stock |
| GET | `/stock/warehouse/:warehouseId` | Stock of one store |
| GET | `/stock/product/:productId` | Stock of one product in all stores |
| POST | `/stock/adjust` | Set exact quantity (`product_id`, `warehouse_id`, `new_quantity`, `reason`) |
| POST | `/stock/transfer` | Move stock (`product_id`, `from_warehouse_id`, `to_warehouse_id`, `quantity`, `note`) |
| GET | `/stock/movements` | History. Filters: `product_id`, `warehouse_id`, `limit` |

Every stock change is saved in `stock_movements`.

## Status codes

| Code | Meaning |
| --- | --- |
| 200 | OK |
| 201 | Created |
| 400 | Bad request (missing or wrong data) |
| 404 | Not found |
| 409 | Conflict (duplicate name or SKU, record in use, not enough stock) |
| 500 | Server error |

## Things to remember

- Stock changes use **transactions** (`BEGIN / COMMIT / ROLLBACK`), so data is never half saved.
- PostgreSQL `NUMERIC` comes back as a string in JSON.
- Duplicate error code `23505` becomes 409. Foreign key error `23503` becomes 409.

## Coming next

Customers and Suppliers endpoints (`/customers`, `/suppliers`), then Sales and Purchases.