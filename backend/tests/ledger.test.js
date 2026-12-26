// This file tests customer ledger balances, opening rows, and FIFO payments.
// It runs the real handlers against an in-memory PostgreSQL database.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { database, resetDatabase } from './use-pglite.js';

const { getCustomerBalance, getCustomerLedger, receiveCustomerPayment, cancelInvoice } =
  await import('../src/controllers/invoices.controller.js');
const { createCustomerOpeningBalance } = await import('../src/controllers/customer.controller.js');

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

async function seedCustomer() {
  const customer = await database.query(
    `INSERT INTO customers (name) VALUES ('Ledger customer') RETURNING id`
  );
  const warehouse = await database.query(
    `INSERT INTO warehouses (name, code) VALUES ('Ledger store', 'LEDGER') RETURNING id`
  );
  return { customerId: customer.rows[0].id, warehouseId: warehouse.rows[0].id };
}

async function insertInvoice({ customerId, warehouseId, total, date, isOpening = false }) {
  const row = await database.query(
    `INSERT INTO invoices
       (customer_id, warehouse_id, subtotal, total, amount_paid, status, is_opening, created_at)
     VALUES ($1, $2, $3, $3, 0, 'unpaid', $4, $5::timestamp)
     RETURNING id, invoice_no`,
    [customerId, warehouseId, total, isOpening, date]
  );
  return row.rows[0];
}

test('customer ledger has exact running balances, deterministic ordering, date filters, and opening balance due', async () => {
  const seed = await seedCustomer();
  const opening = await call(createCustomerOpeningBalance, {
    params: { id: String(seed.customerId) },
    body: { amount: 40, as_of_date: '2024-06-01' },
  });
  assert.equal(opening.statusCode, 201);
  await database.query('UPDATE invoices SET created_at = $1::timestamp WHERE id = $2', [
    '2024-06-01 08:00:00',
    opening.body.id,
  ]);
  const firstBill = await insertInvoice({
    ...seed,
    total: 100,
    date: '2024-06-01 08:00:00',
  });
  const secondBill = await insertInvoice({
    ...seed,
    total: 60,
    date: '2024-06-03 12:00:00',
  });
  await database.query(
    `UPDATE invoices SET amount_paid = 30, status = 'partial' WHERE id = $1`,
    [firstBill.id]
  );
  await database.query(
    `INSERT INTO payments (customer_id, invoice_id, amount, method, created_at)
     VALUES ($1, $2, 20, 'cash', '2024-06-03 13:00:00'),
            ($1, $2, 10, 'cash', '2024-06-03 14:00:00')`,
    [seed.customerId, firstBill.id]
  );

  const all = await call(getCustomerLedger, {
    params: { customerId: String(seed.customerId) },
    query: {},
  });
  assert.equal(all.statusCode, 200);
  // Bill 100 precedes the same-time opening row 40; then bill 60 and credits 20 + 10.
  assert.deepEqual(
    all.body.rows.map(({ kind, ref_id, balance }) => [kind, ref_id, balance]),
    [
      ['bill', firstBill.id, 100],
      ['opening', opening.body.id, 140],
      ['bill', secondBill.id, 200],
      ['payment', 1, 180],
      ['payment', 2, 170],
    ]
  );
  // Ordinary sales are 100 + 60 = 160; receipts are 20 + 10 = 30.
  assert.deepEqual(
    [
      all.body.summary.total_sale,
      all.body.summary.total_paid,
      all.body.summary.due,
      all.body.summary.open_bills,
    ],
    [160, 30, 170, 3]
  );

  const filtered = await call(getCustomerLedger, {
    params: { customerId: String(seed.customerId) },
    query: { from: '2024-06-03' },
  });
  // Before June 3, 100 bill + 40 opening bill = 140; filtered sale 60, receipts 30, due still 170.
  assert.equal(filtered.body.summary.opening_balance, 140);
  assert.deepEqual(
    [
      filtered.body.summary.total_sale,
      filtered.body.summary.total_paid,
      filtered.body.summary.due,
      filtered.body.summary.open_bills,
    ],
    [60, 30, 170, 3]
  );
  // The date filter keeps the June 3 bill and both later payments in date/kind/ref_id order.
  assert.deepEqual(
    filtered.body.rows.map(({ kind, ref_id, balance }) => [kind, ref_id, balance]),
    [
      ['bill', secondBill.id, 200],
      ['payment', 1, 180],
      ['payment', 2, 170],
    ]
  );

  const balance = await call(getCustomerBalance, {
    params: { customerId: String(seed.customerId) },
  });
  // Open balances are 40 opening + 70 first bill + 60 second bill = 170.
  assert.deepEqual(balance.body, { balance: 170, open_bills: 3 });
});

test('unpaid opening rows can be cancelled; paid opening rows reject cancellation and receive FIFO first', async () => {
  const seed = await seedCustomer();
  const unpaidOpening = await call(createCustomerOpeningBalance, {
    params: { id: String(seed.customerId) },
    body: { amount: 25, as_of_date: '2024-06-01' },
  });
  const cancelled = await call(cancelInvoice, {
    params: { id: String(unpaidOpening.body.id) },
    body: {},
  });
  assert.equal(cancelled.statusCode, 200);
  // Unpaid opening has no cash paid, so cancellation refund is zero.
  assert.equal(Number(cancelled.body.refunded), 0);
  assert.equal(cancelled.body.status, 'cancelled');

  const paidOpening = await call(createCustomerOpeningBalance, {
    params: { id: String(seed.customerId) },
    body: { amount: 70, as_of_date: '2024-06-02' },
  });
  const laterBill = await insertInvoice({
    ...seed,
    total: 50,
    date: '2024-06-03 09:00:00',
  });
  const payment = await call(receiveCustomerPayment, {
    params: { customerId: String(seed.customerId) },
    body: { amount: 30 },
  });
  assert.equal(payment.statusCode, 201);
  // The June 2 opening row is first in FIFO; all 30 of the payment reduces its 70 due to 40.
  assert.deepEqual(payment.body.applied, [{ invoice_no: paidOpening.body.invoice_no, amount: 30 }]);
  const cannotCancel = await call(cancelInvoice, {
    params: { id: String(paidOpening.body.id) },
    body: {},
  });
  assert.equal(cannotCancel.statusCode, 409);
  // FIFO leaves the opening balance at 40 and the later 50 bill untouched: total due 90.
  const balance = await call(getCustomerBalance, {
    params: { customerId: String(seed.customerId) },
  });
  assert.deepEqual(balance.body, { balance: 90, open_bills: 2 });
  assert.ok(laterBill.id > paidOpening.body.id);
});
