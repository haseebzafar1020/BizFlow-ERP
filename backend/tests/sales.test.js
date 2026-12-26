// This file tests sales, cancellation, serial tracking, and customer payments.
// It runs the real handlers against an in-memory PostgreSQL database.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { database, resetDatabase } from './use-pglite.js';

const { createInvoice, createReturn, cancelInvoice } = await import(
  '../src/controllers/invoices.controller.js'
);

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

async function seedSale({ walkin = false, quantity = 10 } = {}) {
  const customer = await database.query(
    `INSERT INTO customers (name, is_walkin) VALUES ('Sale customer', $1) RETURNING id`,
    [walkin]
  );
  const warehouse = await database.query(
    `INSERT INTO warehouses (name, code) VALUES ('Sales store', 'SALE') RETURNING id`
  );
  const product = await database.query(
    `INSERT INTO products (name, sku, cost_price, selling_price)
     VALUES ('Phone', 'PHONE-1', 40, 100) RETURNING id`
  );
  await database.query(
    'INSERT INTO stock (product_id, warehouse_id, quantity) VALUES ($1, $2, $3)',
    [product.rows[0].id, warehouse.rows[0].id, quantity]
  );
  return {
    customerId: customer.rows[0].id,
    warehouseId: warehouse.rows[0].id,
    productId: product.rows[0].id,
  };
}

function saleBody(seed, { quantity = 1, amount = 0, item = {}, ...extra } = {}) {
  return {
    customer_id: seed.customerId,
    warehouse_id: seed.warehouseId,
    items: [{ product_id: seed.productId, quantity, ...item }],
    amount_received: amount,
    ...extra,
  };
}

test('a walk-in sale is paid in full and uses the active walk-in customer', async () => {
  const seed = await seedSale({ walkin: true, quantity: 3 });
  const sold = await call(createInvoice, {
    body: {
      warehouse_id: seed.warehouseId,
      items: [{ product_id: seed.productId, quantity: 2 }],
      amount_received: 200,
    },
  });

  assert.equal(sold.statusCode, 201);
  // Two phones at 100 each give subtotal/total 200, fully paid; 3 initial units minus 2 sold leaves 1.
  assert.equal(Number(sold.body.total), 200);
  assert.equal(Number(sold.body.amount_paid), 200);
  assert.equal(sold.body.status, 'paid');
  const invoice = await database.query(
    'SELECT customer_id, is_opening FROM invoices WHERE id = $1',
    [sold.body.id]
  );
  assert.equal(invoice.rows[0].customer_id, seed.customerId);
  assert.equal(invoice.rows[0].is_opening, false);
  const stock = await database.query(
    'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
    [seed.productId, seed.warehouseId]
  );
  assert.equal(stock.rows[0].quantity, 1);
});

test('ordinary invoices preserve unpaid, partial, and paid states', async () => {
  const seed = await seedSale();
  // Separate customers prevent a prior unpaid bill from receiving the next invoice's FIFO payment.
  const [partialCustomer, paidCustomer] = await Promise.all([
    database.query(`INSERT INTO customers (name) VALUES ('Partial customer') RETURNING id`),
    database.query(`INSERT INTO customers (name) VALUES ('Paid customer') RETURNING id`),
  ]);
  const unpaid = await call(createInvoice, { body: saleBody(seed) });
  const partial = await call(createInvoice, {
    body: saleBody({ ...seed, customerId: partialCustomer.rows[0].id }, { amount: 25 }),
  });
  const paid = await call(createInvoice, {
    body: saleBody({ ...seed, customerId: paidCustomer.rows[0].id }, { amount: 100 }),
  });

  assert.equal(unpaid.statusCode, 201);
  assert.equal(partial.statusCode, 201);
  assert.equal(paid.statusCode, 201);
  // Each bill is 100; zero paid leaves 100 due.
  assert.deepEqual([Number(unpaid.body.total), Number(unpaid.body.amount_paid), unpaid.body.status], [
    100,
    0,
    'unpaid',
  ]);
  // 100 bill - 25 received = 75 due.
  assert.deepEqual(
    [Number(partial.body.total), Number(partial.body.amount_paid), partial.body.status],
    [100, 25, 'partial']
  );
  // 100 bill - 100 received = 0 due.
  assert.deepEqual([Number(paid.body.total), Number(paid.body.amount_paid), paid.body.status], [
    100,
    100,
    'paid',
  ]);
});

test('cancelling a partly paid sale restores all sold stock and records a negative refund', async () => {
  const seed = await seedSale({ quantity: 5 });
  const sold = await call(createInvoice, {
    body: saleBody(seed, { quantity: 2, amount: 75 }),
  });
  const cancelled = await call(cancelInvoice, {
    params: { id: String(sold.body.id) },
    body: { refund_method: 'bank' },
  });

  assert.equal(cancelled.statusCode, 200);
  // 2 × 100 = 200 bill, 75 received; cancelling refunds exactly 75.
  assert.equal(Number(cancelled.body.refunded), 75);
  assert.equal(cancelled.body.status, 'cancelled');
  const [stock, payments] = await Promise.all([
    database.query(
      'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
      [seed.productId, seed.warehouseId]
    ),
    database.query('SELECT amount, method FROM payments WHERE invoice_id = $1 ORDER BY id', [
      sold.body.id,
    ]),
  ]);
  // 5 initial units - 2 sold + 2 restored = 5.
  assert.equal(stock.rows[0].quantity, 5);
  // Original receipt 75 followed by the cancellation refund -75 nets to zero.
  assert.deepEqual(
    payments.rows.map(({ amount, method }) => [Number(amount), method]),
    [
      [75, 'cash'],
      [-75, 'bank'],
    ]
  );
});

test('duplicate serials are rejected across active sales', async () => {
  const seed = await seedSale({ quantity: 3 });
  const first = await call(createInvoice, {
    body: saleBody(seed, { amount: 100, item: { serials: ['IMEI-0001'] } }),
  });
  const duplicate = await call(createInvoice, {
    body: saleBody(seed, { amount: 100, item: { serials: ['imei-0001'] } }),
  });

  assert.equal(first.statusCode, 201);
  assert.equal(duplicate.statusCode, 409);
  // The rejected duplicate sale adds no invoice and deducts no extra stock: 3 - 1 = 2.
  const [invoices, stock] = await Promise.all([
    database.query('SELECT COUNT(*)::int AS count FROM invoices'),
    database.query(
      'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
      [seed.productId, seed.warehouseId]
    ),
  ]);
  assert.equal(invoices.rows[0].count, 1);
  assert.equal(stock.rows[0].quantity, 2);
});

test('partial serial returns require selected IMEIs and returned serials may be resold', async () => {
  const seed = await seedSale({ quantity: 5 });
  const sold = await call(createInvoice, {
    body: saleBody(seed, {
      quantity: 2,
      amount: 200,
      item: { serials: ['IMEI-A', 'IMEI-B'] },
    }),
  });
  const item = await database.query('SELECT id FROM invoice_items WHERE invoice_id = $1', [
    sold.body.id,
  ]);

  const missingSerial = await call(createReturn, {
    params: { id: String(sold.body.id) },
    body: { items: [{ invoice_item_id: item.rows[0].id, quantity: 1 }] },
  });
  assert.equal(missingSerial.statusCode, 400);

  const returned = await call(createReturn, {
    params: { id: String(sold.body.id) },
    body: {
      items: [{ invoice_item_id: item.rows[0].id, quantity: 1, serials: ['IMEI-A'] }],
    },
  });
  assert.equal(returned.statusCode, 201);
  // Return one of two 100-price phones; 100 is refunded and stock returns from 3 to 4.
  assert.equal(Number(returned.body.total), 100);
  assert.equal(Number(returned.body.refund_amount), 100);
  const resold = await call(createInvoice, {
    body: saleBody(seed, { amount: 100, item: { serials: ['imei-a'] } }),
  });
  assert.equal(resold.statusCode, 201);

  const [stock, serial] = await Promise.all([
    database.query(
      'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
      [seed.productId, seed.warehouseId]
    ),
    database.query(
      `SELECT returned_at FROM invoice_item_serials
       WHERE invoice_item_id = $1 AND LOWER(serial_no) = 'imei-a'`,
      [item.rows[0].id]
    ),
  ]);
  // 5 initial - 2 sold + 1 returned - 1 resold = 3 units.
  assert.equal(stock.rows[0].quantity, 3);
  assert.ok(serial.rows[0].returned_at);
});
