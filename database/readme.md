# Database (PostgreSQL)

Local PostgreSQL. No Docker.

| Item | Value |
| --- | --- |
| Database | `erp_db` |
| User | `erp_user` |
| Port | 5432 |
| Tool | pgAdmin 4 (Query Tool) |

## Folder structure

```
database/
├── migrations/    Numbered SQL files that create tables
├── seeds/         Sample data for testing
└── README.md
```

## Migrations (run in order)

| File | Creates |
| --- | --- |
| `001_create_categories.sql` | `categories` |
| `002_create_products.sql` | `products` |
| `003_create_warehouses.sql` | `warehouses` |
| `004_create_stock.sql` | `stock` |
| `005_create_stock_movements.sql` | `stock_movements` |

The next file will create `customers` and `suppliers`.

## How to run a file in pgAdmin

1. Open pgAdmin and select the **`erp_db`** database (not `postgres`).
2. Right click → **Query Tool**.
3. Check the tab title says `erp_db`.
4. Open the `.sql` file, paste it, press **F5**.

## Seed data

Run `seeds/seed.sql` after the migrations. It adds categories, stores (`MAIN`, `SHOP`), products and opening stock.

To start fresh:

```sql
TRUNCATE categories, products, warehouses, stock, stock_movements RESTART IDENTITY CASCADE;
```

Then run the seed again.

## Tables

| Table | Main columns |
| --- | --- |
| `categories` | id, name (unique), created_at |
| `products` | id, category_id, name, sku (unique), description, cost_price, selling_price, is_active, created_at, updated_at |
| `warehouses` | id, name, code (unique), address, is_active, created_at, updated_at |
| `stock` | id, product_id, warehouse_id, quantity (>= 0), updated_at. Unique on (product_id, warehouse_id) |
| `stock_movements` | id, product_id, warehouse_id, quantity_change, type, reason, created_at |

## Relations

```
categories 1 ──── many products
products   1 ──── many stock      many ──── 1 warehouses
products   1 ──── many stock_movements
```

- A product has one stock row per store. `stock` is the link table between products and warehouses.
- `stock_movements` is the history. It is never edited, only added to.
- Movement types: `opening`, `add`, `adjustment`, `transfer_in`, `transfer_out`.

## Rules to remember

- Products, stores and (later) customers and suppliers are **soft deleted** with `is_active = false`.
- `stock.quantity` can never go below 0 (CHECK constraint).
- If tables are created by `postgres`, give access to `erp_user`:

```sql
GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_user;
```

## Useful check queries

```sql
SELECT * FROM products;
SELECT * FROM stock;
SELECT * FROM stock_movements ORDER BY id DESC LIMIT 20;
```

## Coming next

`customers` and `suppliers` tables, then sales and purchase tables.