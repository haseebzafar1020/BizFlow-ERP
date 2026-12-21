# Database (PostgreSQL)

Local PostgreSQL. No Docker.

| Item | Value |
| --- | --- |
| Database | `erp_db` |
| User | `erp_user` |
| Port | 5432 |
| Tool | pgAdmin 4 (Query Tool) |

## Migrations (run in order)

| File | What it does |
| --- | --- |
| `001_create_categories.sql` | `categories` |
| `002_create_products.sql` | `products` |
| `003_create_warehouses.sql` | `warehouses` |
| `004_create_stock.sql` | `stock` |
| `005_create_stockmovement.sql` | `stock_movements` |
| `006_create_customers.sql` | `customers` |
| `007_create_sales_tables.sql` | `invoices`, `invoice_items`, `payments`, invoice number sequence |
| `008_invoice_previous_balance.sql` | `invoices.previous_balance`, `previous_paid` |
| `009_invoice_discount.sql` | `invoices.subtotal`, `discount` |
| `010_payment_method.sql` | `payments.method` (cash, bank, jazzcash, easypaisa) |
| `011_invoice_item_cost.sql` | `invoice_items.cost_price` (cost at the time of sale) |
| `012_sales_returns.sql` | `sales_returns`, `sales_return_items`, `invoices.returned_amount`, refund as negative payment |
| `013_walkin_customer.sql` | `customers.is_walkin` and the Walk-in customer |
| `014_serials_warranty_due.sql` | `invoice_item_serials`, `invoice_items.warranty_months`, `invoices.due_date` |
| `015_create_suppliers.sql` | `suppliers` |
| `016_create_purchases.sql` | `purchases`, `purchase_items`, `supplier_payments` |
| `017_purchase_returns.sql` | Purchase return tables and return tracking |
| `018_create_expenses.sql` | `expenses` |
| `019_serial_returned.sql` | Tracks returned serial numbers |
| `020_paid_not_more_than_total.sql` | Limits paid amounts to invoice or purchase totals |
| `021_opening_balance.sql` | Adds customer and supplier opening-balance rows |

Rule: a migration that already ran is never edited. A new change is a new numbered file. Run the new migration before using the new code.

## New computer

Export the real database schema with:

```sh
pg_dump -U erp_user -h localhost -d erp_db -s -f database/schema_snapshot.sql
```

New computer: run `schema_snapshot.sql` instead of 001-018, then apply any newer
migrations that are not in the snapshot.

## How to run a file in pgAdmin

1. Select the **`erp_db`** database (not `postgres`).
2. Right click, **Query Tool**, check the tab title says `erp_db`.
3. Paste the SQL and press **F5**.

After creating tables or sequences, give access to `erp_user`:

```sql
GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_user;
```

## Tables

| Table | Main columns |
| --- | --- |
| `categories` | id, name (unique) |
| `products` | id, category_id, name, sku (unique), cost_price, selling_price, is_active |
| `warehouses` | id, name, code (unique), address, is_active |
| `stock` | product_id, warehouse_id, quantity (>= 0). Unique on (product_id, warehouse_id) |
| `stock_movements` | product_id, warehouse_id, quantity_change, type, reason, created_at |
| `customers` | id, name, phone, email, address, is_active, **is_walkin** (only one row can be true) |
| `suppliers` | id, name, phone, email, address, opening_balance, is_active |
| `invoices` | invoice_no (auto), customer_id, warehouse_id, subtotal, discount, total, amount_paid, status, is_opening, previous_balance, previous_paid, returned_amount, due_date, note |
| `invoice_items` | invoice_id, product_id, quantity, unit_price, line_total, cost_price, warranty_months |
| `invoice_item_serials` | invoice_item_id, product_id, serial_no, returned_at |
| `payments` | customer_id, invoice_id, amount (negative = refund), method, note |
| `purchases` | purchase_no, supplier_id, total, amount_paid, status, kind, is_opening |
| `sales_returns` | return_no (auto), invoice_id, total, refund_amount |
| `sales_return_items` | return_id, invoice_item_id, quantity, unit_price, line_total |

## Relations

```
categories 1 -- many products
products   1 -- many stock       many -- 1 warehouses
customers  1 -- many invoices    warehouses 1 -- many invoices
invoices   1 -- many invoice_items -- many invoice_item_serials
invoices   1 -- many payments
invoices   1 -- many sales_returns -- many sales_return_items
```

## Rules to remember

- Stock never goes below 0 (CHECK).
- Nothing is hard deleted: products, stores, customers use `is_active`, bills are cancelled.
- `invoices.total` is after discount and after returns. `balance = total - amount_paid`.
- `invoices.amount_paid` must equal the sum of that bill's payments (refunds are negative).
- Movement types: opening, add, adjustment, transfer_in, transfer_out, sale, sale_cancel, sale_return.

## Useful check queries

```sql
SELECT * FROM invoices ORDER BY id DESC LIMIT 10;

-- amount_paid must match the payments (this should return no rows)
SELECT i.invoice_no, i.amount_paid, COALESCE(SUM(p.amount), 0) AS payments_sum
FROM invoices i LEFT JOIN payments p ON p.invoice_id = i.id
GROUP BY i.id
HAVING i.amount_paid <> COALESCE(SUM(p.amount), 0);

SELECT * FROM stock_movements ORDER BY id DESC LIMIT 20;
SELECT id, name, is_walkin FROM customers WHERE is_walkin;
```

## Test data

To start fresh (this deletes everything):

```sql
TRUNCATE categories, products, warehouses, stock, stock_movements,
         customers, invoices, invoice_items, invoice_item_serials,
         payments, sales_returns, sales_return_items RESTART IDENTITY CASCADE;
ALTER SEQUENCE invoice_no_seq RESTART WITH 1;
ALTER SEQUENCE return_no_seq RESTART WITH 1;
```

After this, run `013_walkin_customer.sql` again to create the Walk-in customer.
