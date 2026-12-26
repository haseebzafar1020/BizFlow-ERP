// This file tests money validation, invoice states, refunds, and FIFO payments.
// It runs the real handlers against an in-memory PostgreSQL database.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { database, resetDatabase } from './use-pglite.js';

const {
  createInvoice,
  createReturn,
  receiveCustomerPayment,
  addPayment,
} = await import('../src/controllers/invoices.controller.js');
const { createPurchase, paySupplier } = await import('../src/controllers/purchases.controller.js');

after(async () => {
  await database.close();
});

beforeEach(resetDatabase);

function fakeResponse() {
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
  const res = fakeResponse();
  await controller({ params, query, body }, res);
  return res;
}

async function seedCustomerAndStock({ quantity = 20, price = 100, cost = 60 } = {}) {
  const customer = await database.query(
    `INSERT INTO customers (name) VALUES ('Test customer') RETURNING id`
  );
  const warehouse = await database.query(
    `INSERT INTO warehouses (name, code) VALUES ('Test store', 'TST') RETURNING id`
  );
  const product = await database.query(
    `INSERT INTO products (name, sku, cost_price, selling_price)
     VALUES ('Test product', 'TST-1', $1, $2) RETURNING id`,
    [cost, price]
  );
  await database.query(
    `INSERT INTO stock (product_id, warehouse_id, quantity) VALUES ($1, $2, $3)`,
    [product.rows[0].id, warehouse.rows[0].id, quantity]
  );
  return {
    customerId: customer.rows[0].id,
    warehouseId: warehouse.rows[0].id,
    productId: product.rows[0].id,
  };
}

async function seedSupplier({ price = 60 } = {}) {
  const supplier = await database.query(
    `INSERT INTO suppliers (name) VALUES ('Test supplier') RETURNING id`
  );
  const warehouse = await database.query(
    `INSERT INTO warehouses (name, code) VALUES ('Test store', 'TST') RETURNING id`
  );
  const product = await database.query(
    `INSERT INTO products (name, sku, cost_price, selling_price)
     VALUES ('Test product', 'TST-1', $1, 100) RETURNING id`,
    [price]
  );
  return {
    supplierId: supplier.rows[0].id,
    warehouseId: warehouse.rows[0].id,
    productId: product.rows[0].id,
  };
}

function invoiceRequest({ customerId, warehouseId, productId, ...body }) {
  return {
    params: {},
    body: {
      customer_id: customerId,
      warehouse_id: warehouseId,
      items: [{ product_id: productId, quantity: 1 }],
      ...body,
    },
  };
}

function purchaseRequest({ supplierId, warehouseId, productId, ...body }) {
  return {
    params: {},
    body: {
      supplier_id: supplierId,
      warehouse_id: warehouseId,
      items: [{ product_id: productId, quantity: 1 }],
      ...body,
    },
  };
}

test('invoice discounts, partial payment, later settlement, and stock movement stay consistent', async () => {
  const seed = await seedCustomerAndStock({ quantity: 5 });
  const created = await call(
    createInvoice,
    invoiceRequest({
      ...seed,
      discount_type: 'percent',
      discount_value: 12.5,
      amount_received: 25,
    })
  );

  assert.equal(created.statusCode, 201);
  assert.equal(Number(created.body.subtotal), 100);
  assert.equal(Number(created.body.discount), 12.5);
  assert.equal(Number(created.body.total), 87.5);
  assert.equal(Number(created.body.amount_paid), 25);
  assert.equal(created.body.status, 'partial');

  const settled = await call(addPayment, {
    params: { id: String(created.body.id) },
    body: { amount: 62.5 },
  });
  assert.equal(settled.statusCode, 201);
  assert.equal(Number(settled.body.balance), 0);
  assert.equal(settled.body.status, 'paid');

  const stock = await database.query(
    'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
    [seed.productId, seed.warehouseId]
  );
  assert.equal(stock.rows[0].quantity, 4);
});

test('customer payment applies FIFO and refuses to exceed the total due', async () => {
  const seed = await seedCustomerAndStock();
  const first = await call(createInvoice, invoiceRequest(seed));
  const second = await call(createInvoice, invoiceRequest(seed));
  assert.equal(first.statusCode, 201);
  assert.equal(second.statusCode, 201);

  const payment = await call(receiveCustomerPayment, {
    params: { customerId: String(seed.customerId) },
    body: { amount: 150 },
  });
  assert.equal(payment.statusCode, 201);
  assert.deepEqual(payment.body.applied, [
    { invoice_no: first.body.invoice_no, amount: 100 },
    { invoice_no: second.body.invoice_no, amount: 50 },
  ]);
  assert.equal(payment.body.due_after, 50);

  const tooMuch = await call(receiveCustomerPayment, {
    params: { customerId: String(seed.customerId) },
    body: { amount: 51 },
  });
  assert.equal(tooMuch.statusCode, 409);

  const invoices = await database.query(
    'SELECT amount_paid, status FROM invoices ORDER BY id'
  );
  assert.deepEqual(
    invoices.rows.map(({ amount_paid, status }) => [Number(amount_paid), status]),
    [
      [100, 'paid'],
      [50, 'partial'],
    ]
  );
});

test('discounted returns refund only the discounted amount and restore stock', async () => {
  const seed = await seedCustomerAndStock({ quantity: 4 });
  const created = await call(
    createInvoice,
    invoiceRequest({
      ...seed,
      discount_value: 10,
      amount_received: 90,
    })
  );
  assert.equal(created.statusCode, 201);
  const item = await database.query(
    'SELECT id FROM invoice_items WHERE invoice_id = $1',
    [created.body.id]
  );

  const returned = await call(createReturn, {
    params: { id: String(created.body.id) },
    body: { items: [{ invoice_item_id: item.rows[0].id, quantity: 1 }] },
  });
  assert.equal(returned.statusCode, 201);
  assert.equal(Number(returned.body.total), 90);
  assert.equal(Number(returned.body.refund_amount), 90);
  assert.equal(Number(returned.body.new_total), 0);

  const [invoice, stock, payment] = await Promise.all([
    database.query('SELECT total, amount_paid, returned_amount FROM invoices WHERE id = $1', [
      created.body.id,
    ]),
    database.query(
      'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
      [seed.productId, seed.warehouseId]
    ),
    database.query('SELECT amount FROM payments WHERE invoice_id = $1 ORDER BY id', [
      created.body.id,
    ]),
  ]);
  assert.deepEqual(
    [Number(invoice.rows[0].total), Number(invoice.rows[0].amount_paid), Number(invoice.rows[0].returned_amount)],
    [0, 0, 90]
  );
  assert.equal(stock.rows[0].quantity, 4);
  assert.deepEqual(payment.rows.map(({ amount }) => Number(amount)), [90, -90]);
});

test('supplier payments apply FIFO and reject amounts beyond outstanding payables', async () => {
  const seed = await seedSupplier();
  const first = await call(createPurchase, purchaseRequest(seed));
  const second = await call(createPurchase, purchaseRequest(seed));
  assert.equal(first.statusCode, 201);
  assert.equal(second.statusCode, 201);

  const payment = await call(paySupplier, {
    params: { supplierId: String(seed.supplierId) },
    body: { amount: 80 },
  });
  assert.equal(payment.statusCode, 201);
  assert.deepEqual(payment.body.applied, [
    { purchase_no: first.body.purchase_no, amount: 60 },
    { purchase_no: second.body.purchase_no, amount: 20 },
  ]);
  assert.equal(payment.body.due_after, 40);

  const tooMuch = await call(paySupplier, {
    params: { supplierId: String(seed.supplierId) },
    body: { amount: 41 },
  });
  assert.equal(tooMuch.statusCode, 409);

  const purchases = await database.query(
    'SELECT amount_paid, status FROM purchases ORDER BY id'
  );
  assert.deepEqual(
    purchases.rows.map(({ amount_paid, status }) => [Number(amount_paid), status]),
    [
      [60, 'paid'],
      [20, 'partial'],
    ]
  );
});

test('discounted purchases adjust inventory and persist the discounted unit cost', async () => {
  const seed = await seedSupplier({ price: 100 });
  const created = await call(
    createPurchase,
    purchaseRequest({
      ...seed,
      items: [{ product_id: seed.productId, quantity: 2 }],
      discount_type: 'percent',
      discount_value: 10,
      amount_paid: 50,
    })
  );

  assert.equal(created.statusCode, 201);
  assert.equal(Number(created.body.subtotal), 200);
  assert.equal(Number(created.body.discount), 20);
  assert.equal(Number(created.body.total), 180);
  assert.equal(Number(created.body.balance), 130);

  const [product, stock, item] = await Promise.all([
    database.query('SELECT cost_price FROM products WHERE id = $1', [seed.productId]),
    database.query(
      'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2',
      [seed.productId, seed.warehouseId]
    ),
    database.query('SELECT line_total FROM purchase_items WHERE purchase_id = $1', [
      created.body.id,
    ]),
  ]);
  assert.equal(Number(product.rows[0].cost_price), 90);
  assert.equal(stock.rows[0].quantity, 2);
  assert.equal(Number(item.rows[0].line_total), 200);
});
