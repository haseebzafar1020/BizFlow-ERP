# Database

Bizzflow ERP stores shop records in PostgreSQL. The application connects
through `backend/.env` using `DATABASE_URL`.

See the [root README](../README.md) for all 21 migrations and the main data
rules. Follow the [Windows install guide](../docs/INSTALL_WINDOWS.md) for
database creation, permissions, and restore steps.

## Set up a database

For a new empty database, use the current `schema_snapshot.sql` once. The
Windows install guide shows the command. Do not also replay migrations on that
database.

The migration files record schema history, but the chain has a known setup
issue: migration `002_create_products.sql` creates an index on
`products.is_active`, and migrations 001–021 do not add that column. A
migration-only setup on a fresh database may stop at migration 002. The current
snapshot includes the column.

Tests use the snapshot when it is present; they do not use the shop's
`DATABASE_URL`.

Migration files that have already been applied are not edited. Make future
schema changes in a new, numbered migration.

## Main tables

| Table | What it stores |
| --- | --- |
| `categories` | Product groups. |
| `products` | Product names, SKUs, prices, and active state. |
| `warehouses` | Shop stock locations. |
| `stock` | Current quantity for a product at a warehouse. |
| `stock_movements` | Signed quantity changes and their reasons. |
| `customers` | Customer contacts and the walk-in marker. |
| `invoices`, `invoice_items` | Sales bills and their product lines. |
| `payments` | Customer money received; refunds are negative amounts. |
| `invoice_item_serials` | Serial / IMEI values and return timestamps. |
| `sales_returns`, `sales_return_items` | Returned sale lines and their values. |
| `suppliers` | Supplier contacts and the initial balance field. |
| `purchases`, `purchase_items` | Supplier bills and received product lines. |
| `supplier_payments` | Money paid to suppliers; refunds are negative amounts. |
| `purchase_returns`, `purchase_return_items` | Goods returned to suppliers. |
| `expenses` | Dated shop expenses and their status. |

Most tables connect through foreign keys. A stock row is unique for each
product and warehouse. Invoice items keep the cost captured when the sale was
made, even if a product's current cost changes later.

## Opening balances and returns

An opening customer balance is stored as a special invoice with no item rows.
An opening supplier balance is stored as a special purchase with no item rows.
Both count in account balances, but opening rows are excluded from normal sales
and purchase totals.

Sales returns increase stock. Purchase returns reduce stock. Both record return
rows and update the related bill; an overpayment is recorded as a negative
payment.
