// This file tests dashboard profit and cash totals against a small known sale.
// It runs the handlers with an in-memory PostgreSQL database.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { database, resetDatabase } from './use-pglite.js';

const { getProfit } = await import('../src/controllers/dashboard.controller.js');
const { createExpense, cancelExpense } = await import('../src/controllers/expenses.controller.js');
const { createInvoice, createReturn } = await import('../src/controllers/invoices.controller.js');
const { createPurchase } = await import('../src/controllers/purchases.controller.js');
const { createCustomerOpeningBalance } = await import('../src/controllers/customer.controller.js');
const { createSupplierOpeningBalance } = await import('../src/controllers/suppliers.controller.js');

after(async () => {
  await database.close();
});

beforeEach(resetDatabase);

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function call(controller, { params = {}, query = {}, body = {} } = {}) {
  const res = response();
  await controller({ params, query, body }, res);
  return res;
}

test('expenses, returns, and opening rows produce hand-calculated profit and cash totals', async () => {
  const date = '2024-06-15';
  const customer = await database.query(
    `INSERT INTO customers (name) VALUES ('Dashboard customer') RETURNING id`
  );
  const supplier = await database.query(
    `INSERT INTO suppliers (name) VALUES ('Dashboard supplier') RETURNING id`
  );
  const warehouse = await database.query(
    `INSERT INTO warehouses (name, code) VALUES ('Dashboard store', 'DASH') RETURNING id`
  );
  const product = await database.query(
    `INSERT INTO products (name, sku, cost_price, selling_price)
     VALUES ('Dashboard product', 'DASH-1', 40, 100) RETURNING id`
  );
  await database.query(
    'INSERT INTO stock (product_id, warehouse_id, quantity) VALUES ($1, $2, 5)',
    [product.rows[0].id, warehouse.rows[0].id]
  );

  const purchase = await call(createPurchase, {
    body: {
      supplier_id: supplier.rows[0].id,
      warehouse_id: warehouse.rows[0].id,
      items: [{ product_id: product.rows[0].id, quantity: 2, unit_cost: 40 }],
      amount_paid: 30,
      purchase_date: date,
    },
  });
  assert.equal(purchase.statusCode, 201);

  const invoice = await call(createInvoice, {
    body: {
      customer_id: customer.rows[0].id,
      warehouse_id: warehouse.rows[0].id,
      items: [{ product_id: product.rows[0].id, quantity: 2 }],
      discount_type: 'percent',
      discount_value: 10,
      amount_received: 180,
    },
  });
  assert.equal(invoice.statusCode, 201);
  const item = await database.query('SELECT id FROM invoice_items WHERE invoice_id = $1', [
    invoice.body.id,
  ]);
  const returned = await call(createReturn, {
    params: { id: String(invoice.body.id) },
    body: { items: [{ invoice_item_id: item.rows[0].id, quantity: 1 }] },
  });
  assert.equal(returned.statusCode, 201);

  // Freeze transaction timestamps inside the same fixed reporting period; no current-time boundary is involved.
  await database.query('UPDATE invoices SET created_at = $1::timestamp WHERE id = $2', [
    `${date} 10:00:00`,
    invoice.body.id,
  ]);
  await database.query('UPDATE payments SET created_at = $1::timestamp', [`${date} 12:00:00`]);
  await database.query('UPDATE supplier_payments SET created_at = $1::timestamp', [
    `${date} 12:00:00`,
  ]);

  const activeExpense = await call(createExpense, {
    body: { category: 'Utilities', amount: 15, expense_date: date },
  });
  const cancelledExpense = await call(createExpense, {
    body: { category: 'Utilities', amount: 5, expense_date: date },
  });
  assert.equal(activeExpense.statusCode, 201);
  assert.equal(cancelledExpense.statusCode, 201);
  const cancellation = await call(cancelExpense, {
    params: { id: String(cancelledExpense.body.id) },
  });
  assert.equal(cancellation.statusCode, 200);

  const openingReceivable = await call(createCustomerOpeningBalance, {
    params: { id: String(customer.rows[0].id) },
    body: { amount: 500, as_of_date: '2024-06-14' },
  });
  const openingPayable = await call(createSupplierOpeningBalance, {
    params: { id: String(supplier.rows[0].id) },
    body: { amount: 700, as_of_date: '2024-06-14' },
  });
  assert.equal(openingReceivable.statusCode, 201);
  assert.equal(openingPayable.statusCode, 201);

  const profit = await call(getProfit, {
    query: { from: '2024-06-14', to: date },
  });
  assert.equal(profit.statusCode, 200);
  // Invoice subtotal 200 less 20 discount and 90 returned = 90 reported sales; openings are excluded.
  assert.equal(profit.body.sales, 90);
  // Two units cost 40 each, one returned: COGS 40.
  assert.equal(profit.body.cogs, 40);
  // 90 sales - 40 COGS = 50 gross profit.
  assert.equal(profit.body.gross_profit, 50);
  // Active Utilities expense 15; the cancelled 5 is excluded, so net profit is 50 - 15 = 35.
  assert.equal(profit.body.expenses, 15);
  assert.equal(profit.body.net_profit, 35);
  // Actual purchase is 2 × 40 = 80; the 700 opening payable is excluded from purchase totals.
  assert.equal(profit.body.purchases, 80);
  // Customer receipts 180 - 90 refund = 90; supplier payment 30 and expense 15 => net cash 45.
  assert.equal(profit.body.received, 90);
  assert.equal(profit.body.paid_suppliers, 30);
  assert.equal(profit.body.net_cash, 45);
  // One non-opening bill remains with total 90; the opening 500 is excluded from sales count.
  assert.equal(profit.body.bills, 1);
  // Remaining sold quantity is one; discounted item sales 90, cost 40, product profit 50.
  assert.deepEqual(
    profit.body.top_products.map(({ qty, sales, profit: productProfit }) => [
      qty,
      sales,
      productProfit,
    ]),
    [[1, 90, 50]]
  );
});
