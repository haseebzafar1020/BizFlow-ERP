// This file tests purchase stock, supplier payments, returns, and opening balances.
// It runs the real handlers against an in-memory PostgreSQL database.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { database, resetDatabase } from './use-pglite.js';

const { createPurchase, paySupplier, cancelPurchase, getSupplierLedger, getPurchases } =
  await import('../src/controllers/purchases.controller.js');
const { createPurchaseReturn } = await import('../src/controllers/purchaseReturns.controller.js');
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

async function seedSupplier({ stockQuantity = 0, cost = 20 } = {}) {
  const supplier = await database.query(
    `INSERT INTO suppliers (name) VALUES ('Purchase supplier') RETURNING id`
  );
  const warehouse = await database.query(
    `INSERT INTO warehouses (name, code) VALUES ('Purchase store', 'PURCHASE') RETURNING id`
  );
  const product = await database.query(
    `INSERT INTO products (name, sku, cost_price, selling_price)
     VALUES ('Purchase product', 'PUR-1', $1, 100) RETURNING id`,
    [cost]
  );
  if (stockQuantity > 0) {
    await database.query(
      'INSERT INTO stock (product_id, warehouse_id, quantity) VALUES ($1, $2, $3)',
      [product.rows[0].id, warehouse.rows[0].id, stockQuantity]
    );
  }
  return {
    supplierId: supplier.rows[0].id,
    warehouseId: warehouse.rows[0].id,
    productId: product.rows[0].id,
  };
}

function purchaseBody(seed, { quantity = 1, unitCost, amountPaid = 0, ...extra } = {}) {
  return {
    supplier_id: seed.supplierId,
    warehouse_id: seed.warehouseId,
    items: [{ product_id: seed.productId, quantity, unit_cost: unitCost }],
    amount_paid: amountPaid,
    purchase_date: '2024-06-15',
    ...extra,
  };
}

test('purchase adds stock and updates product cost from the received unit cost', async () => {
  const seed = await seedSupplier({ stockQuantity: 3, cost: 20 });
  const purchase = await call(createPurchase, {
    body: purchaseBody(seed, { quantity: 2, unitCost: 35 }),
  });

  assert.equal(purchase.statusCode, 201);
  // 2 units × 35 = 70 purchase cost and subtotal; no discount or payment.
  assert.deepEqual(
    [Number(purchase.body.subtotal), Number(purchase.body.total), Number(purchase.body.amount_paid)],
    [70, 70, 0]
  );
  const [stock, product] = await Promise.all([
    database.query(
      'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
      [seed.productId, seed.warehouseId]
    ),
    database.query('SELECT cost_price FROM products WHERE id = $1', [seed.productId]),
  ]);
  // 3 initial units + 2 received = 5; cost is the last received unit cost, 35.
  assert.deepEqual([stock.rows[0].quantity, Number(product.rows[0].cost_price)], [5, 35]);
});

test('supplier payments apply to the oldest purchase first', async () => {
  const seed = await seedSupplier();
  const first = await call(createPurchase, {
    body: purchaseBody(seed, { unitCost: 60 }),
  });
  const second = await call(createPurchase, {
    body: purchaseBody(seed, { unitCost: 70 }),
  });
  await database.query(
    `UPDATE purchases SET created_at = CASE id WHEN $1 THEN '2024-06-15 09:00:00'::timestamp
                                                ELSE '2024-06-16 09:00:00'::timestamp END
     WHERE id IN ($1, $2)`,
    [first.body.id, second.body.id]
  );

  const payment = await call(paySupplier, {
    params: { supplierId: String(seed.supplierId) },
    body: { amount: 80 },
  });
  assert.equal(payment.statusCode, 201);
  // Oldest bill 60 is paid in full; remaining 20 goes to the 70 bill, leaving 50 total due.
  assert.deepEqual(
    [payment.body.applied, payment.body.due_before, payment.body.due_after],
    [
      [
        { purchase_no: first.body.purchase_no, amount: 60 },
        { purchase_no: second.body.purchase_no, amount: 20 },
      ],
      130,
      50,
    ]
  );
  const paid = await database.query(
    'SELECT amount_paid, status FROM purchases ORDER BY created_at, id'
  );
  // First: 60 paid of 60; second: 20 paid of 70.
  assert.deepEqual(
    paid.rows.map(({ amount_paid, status }) => [Number(amount_paid), status]),
    [
      [60, 'paid'],
      [20, 'partial'],
    ]
  );
});

test('purchase returns refund overpayment and cancellation removes only the unreturned quantity', async () => {
  const seed = await seedSupplier({ stockQuantity: 5, cost: 20 });
  const purchase = await call(createPurchase, {
    body: purchaseBody(seed, { quantity: 3, unitCost: 25, amountPaid: 75 }),
  });
  const item = await database.query('SELECT id FROM purchase_items WHERE purchase_id = $1', [
    purchase.body.id,
  ]);

  const returned = await call(createPurchaseReturn, {
    params: { id: String(purchase.body.id) },
    body: { items: [{ purchase_item_id: item.rows[0].id, quantity: 1 }] },
  });
  assert.equal(returned.statusCode, 201);
  // 3 × 25 = 75 paid; returning 1 × 25 leaves total 50 and refunds the 25 overpayment.
  assert.deepEqual(
    [returned.body.return_total, returned.body.refund, Number(returned.body.purchase.total)],
    [25, 25, 50]
  );

  const cancelled = await call(cancelPurchase, {
    params: { id: String(purchase.body.id) },
    body: { refund_method: 'bank' },
  });
  assert.equal(cancelled.statusCode, 200);
  // After returning 1, 2 of the original 3 remain; cancellation refunds the remaining 50 paid.
  assert.equal(Number(cancelled.body.refunded), 50);
  assert.equal(cancelled.body.status, 'cancelled');

  const [stock, payments, purchaseItems] = await Promise.all([
    database.query(
      'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
      [seed.productId, seed.warehouseId]
    ),
    database.query('SELECT amount FROM supplier_payments WHERE purchase_id = $1 ORDER BY id', [
      purchase.body.id,
    ]),
    database.query('SELECT quantity, returned_qty FROM purchase_items WHERE id = $1', [
      item.rows[0].id,
    ]),
  ]);
  // 5 initial + 3 purchased - 1 returned - 2 remaining cancelled = 5.
  assert.equal(stock.rows[0].quantity, 5);
  // Payment 75 - return refund 25 - cancellation refund 50 = zero net paid.
  assert.deepEqual(payments.rows.map(({ amount }) => Number(amount)), [75, -25, -50]);
  // One of three units was returned before cancellation.
  assert.deepEqual(
    [purchaseItems.rows[0].quantity, purchaseItems.rows[0].returned_qty],
    [3, 1]
  );
});

test('supplier opening balances appear as due but not as purchase totals', async () => {
  const seed = await seedSupplier();
  const opening = await call(createSupplierOpeningBalance, {
    params: { id: String(seed.supplierId) },
    body: { amount: 120, as_of_date: '2024-06-14' },
  });
  assert.equal(opening.statusCode, 201);
  // Keep the 10 payment on this purchase; opening-row FIFO application is tested in the ledger suite.
  const purchase = await call(createPurchase, {
    body: purchaseBody(seed, {
      quantity: 2,
      unitCost: 30,
      amountPaid: 10,
      apply_to_previous: false,
    }),
  });

  const ledger = await call(getSupplierLedger, {
    params: { supplierId: String(seed.supplierId) },
    query: {},
  });
  // The actual purchase is 2 × 30 = 60; the opening 120 is due, not purchase turnover.
  assert.deepEqual(
    [
      ledger.body.summary.total_purchases,
      ledger.body.summary.total_paid,
      ledger.body.summary.due,
      ledger.body.summary.open_bills,
    ],
    [60, 10, 170, 2]
  );
  const totals = await call(getPurchases, { query: {} });
  // Purchase list includes both rows but sums only the actual 60 bill and its 10 payment.
  assert.deepEqual(
    [totals.body.total_count, totals.body.sum_total, totals.body.sum_paid],
    [2, 60, 10]
  );
  assert.equal(purchase.statusCode, 201);
});
