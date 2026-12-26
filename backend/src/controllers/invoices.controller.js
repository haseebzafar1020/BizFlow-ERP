// This file handles customer invoices, payments, returns, and account history.
// Invoice routes call these handlers to update sales, stock, and customer balances.
// Sale and payment changes use transactions so related records stay in step.
import pool from '../db/index.js';
import { handleError as handleCommonError, isDate } from '../utils/common.js';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const round2 = (n) => Math.round(n * 100) / 100;

const computeStatus = (total, paid) =>
  paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

const METHODS = ['cash', 'bank', 'jazzcash', 'easypaisa'];
const pickMethod = (m) => (METHODS.includes(m) ? m : 'cash');

function handleError(res, err) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  return handleCommonError(res, err);
}

// ---------------------------------------------------------
// GET /api/invoices/customer/:customerId/balance
// ---------------------------------------------------------
// Read the customer id from the URL and return unpaid total and bill count.
export async function getCustomerBalance(req, res) {
  try {
    const customerId = Number(req.params.customerId);
    if (!Number.isInteger(customerId)) return res.status(400).json({ error: 'Invalid id' });

    const r = await pool.query(
      `SELECT COALESCE(SUM(total - amount_paid), 0) AS balance,
              COUNT(*)::int AS open_bills
       FROM invoices
       WHERE customer_id = $1 AND status IN ('unpaid', 'partial')`,
      [customerId]
    );
    res.json({ balance: Number(r.rows[0].balance), open_bills: r.rows[0].open_bills });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// GET /api/invoices/customer/:customerId/ledger?from=&to=
// ---------------------------------------------------------
// Read the customer id and optional dates; return ordered history and running due.
export async function getCustomerLedger(req, res) {
  try {
    const customerId = Number(req.params.customerId);
    if (!Number.isInteger(customerId)) return res.status(400).json({ error: 'Invalid id' });
    const { from, to } = req.query;
    if ((from && !isDate(from)) || (to && !isDate(to))) {
      return res.status(400).json({ error: 'Invalid date' });
    }

    const cust = await pool.query('SELECT id, name, phone FROM customers WHERE id = $1', [
      customerId,
    ]);
    if (cust.rowCount === 0) return res.status(404).json({ error: 'Customer not found' });

    const rowsRes = await pool.query(
      `WITH ledger AS (
         SELECT i.created_at AS date, i.id AS ref_id,
                CASE WHEN i.is_opening THEN 'opening' ELSE 'bill' END AS kind,
                CASE WHEN i.is_opening THEN 'Opening balance' ELSE i.invoice_no END AS detail,
                i.total AS debit, 0 AS credit
         FROM invoices i
         WHERE i.customer_id = $1 AND i.status <> 'cancelled'
         UNION ALL
         SELECT p.created_at, p.id, 'payment',
                'Payment (' || i.invoice_no || ', ' || p.method || ')', 0, p.amount
         FROM payments p
         JOIN invoices i ON i.id = p.invoice_id
         WHERE p.customer_id = $1 AND i.status <> 'cancelled'
       ),
       balances AS (
         SELECT ledger.*,
                SUM(debit - credit) OVER (
                  ORDER BY date, kind, ref_id
                  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
                ) AS balance
         FROM ledger
       ),
       filtered AS (
         SELECT * FROM balances
         WHERE ($2::date IS NULL OR date >= $2::date)
           AND ($3::date IS NULL OR date < $3::date + 1)
       ),
       opening AS (
         SELECT COALESCE(
           (SELECT balance FROM balances
            WHERE $2::date IS NOT NULL AND date < $2::date
            ORDER BY date DESC, kind DESC, ref_id DESC
            LIMIT 1),
           0
         ) AS opening_balance
       ),
       results AS (
         SELECT date, ref_id, kind, detail, debit, credit, balance,
                false AS is_opening
         FROM filtered
         UNION ALL
         SELECT NULL::timestamp, NULL::integer, NULL::text, NULL::text,
                NULL::numeric, NULL::numeric, NULL::numeric, true
       )
       SELECT results.*, opening.opening_balance
       FROM results CROSS JOIN opening
       ORDER BY date, kind, ref_id`,
      [customerId, from || null, to || null]
    );

    const openingRow = rowsRes.rows.find((row) => row.is_opening);
    const opening = round2(Number(openingRow.opening_balance));
    const rows = rowsRes.rows
      .filter((row) => !row.is_opening)
      .map((row) => ({
        date: row.date,
        ref_id: row.ref_id,
        kind: row.kind,
        detail: row.detail,
        debit: Number(row.debit),
        credit: Number(row.credit),
        balance: round2(Number(row.balance)),
      }));

    const totalSale = round2(
      rows.reduce((s, r) => s + (r.kind === 'opening' ? 0 : r.debit), 0)
    );
    const totalPaid = round2(rows.reduce((s, r) => s + r.credit, 0));

    const open = await pool.query(
      `SELECT id, invoice_no, is_opening, created_at, total, amount_paid,
              (total - amount_paid) AS balance, status
       FROM invoices
       WHERE customer_id = $1 AND status IN ('unpaid', 'partial')
       ORDER BY id`,
      [customerId]
    );
    const due = round2(open.rows.reduce((s, r) => s + Number(r.balance), 0));

    res.json({
      customer: cust.rows[0],
      summary: {
        total_sale: totalSale,
        total_paid: totalPaid,
        due,
        open_bills: open.rowCount,
        opening_balance: opening,
      },
      rows,
      open_bills: open.rows,
    });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// POST /api/invoices/customer/:customerId/payments
// body: amount, method, note
// Money is applied to the oldest unpaid bills first (FIFO)
// ---------------------------------------------------------
// Read customer id, amount, and optional method/note; return each bill allocation.
export async function receiveCustomerPayment(req, res) {
  const customerId = Number(req.params.customerId);
  const amount = round2(Number(req.body.amount));
  const method = pickMethod(req.body.method);
  const note = req.body.note || null;

  if (!Number.isInteger(customerId)) return res.status(400).json({ error: 'Invalid id' });
  if (Number.isNaN(amount) || amount <= 0) {
    return res.status(400).json({ error: 'amount must be above 0' });
  }

  const client = await pool.connect();
  try {
    // Keep every payment row and invoice balance update in one transaction.
    await client.query('BEGIN');

    const cust = await client.query('SELECT id FROM customers WHERE id = $1', [customerId]);
    if (cust.rowCount === 0) throw new HttpError(404, 'Customer not found');

    const open = await client.query(
      `SELECT id, invoice_no, total, amount_paid
       FROM invoices
       WHERE customer_id = $1 AND status IN ('unpaid', 'partial')
       ORDER BY created_at, id
       FOR UPDATE`,
      [customerId]
    );

    const due = round2(open.rows.reduce((s, r) => s + Number(r.total) - Number(r.amount_paid), 0));
    if (due <= 0) throw new HttpError(409, 'This customer has no unpaid bills');
    if (amount > due) throw new HttpError(409, `Amount is more than the customer's due (${due})`);

    // The locked oldest bills prevent another payment from using the same balance.
    let remaining = amount;
    const applied = [];
    for (const inv of open.rows) {
      if (remaining <= 0) break;
      const bal = round2(Number(inv.total) - Number(inv.amount_paid));
      const pay = round2(Math.min(bal, remaining));
      if (pay <= 0) continue;

      const newPaid = round2(Number(inv.amount_paid) + pay);
      await client.query(
        `INSERT INTO payments (customer_id, invoice_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [customerId, inv.id, pay, method, note || 'Payment received']
      );
      await client.query(
        `UPDATE invoices SET amount_paid = $1, status = $2, updated_at = NOW() WHERE id = $3`,
        [newPaid, computeStatus(Number(inv.total), newPaid), inv.id]
      );
      applied.push({ invoice_no: inv.invoice_no, amount: pay });
      remaining = round2(remaining - pay);
    }

    // COMMIT saves each bill allocation only after all balances are updated.
    await client.query('COMMIT');
    res.status(201).json({
      amount,
      method,
      due_before: due,
      due_after: round2(due - amount),
      applied,
    });
  } catch (err) {
    // Leave all bill balances unchanged if any allocation fails.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// POST /api/invoices
// ---------------------------------------------------------
// Read customer, warehouse, items, discount, and received amount from the body.
// Return the new invoice and any money applied to older bills.
export async function createInvoice(req, res) {
  const { warehouse_id, items, note } = req.body;
  let customer_id = req.body.customer_id; // empty means walk-in customer
  const applyPrevious = req.body.apply_to_previous !== false;
  const received = round2(Number(req.body.amount_received ?? req.body.amount_paid ?? 0));
  const method = pickMethod(req.body.payment_method);
  const dueInput = /^\d{4}-\d{2}-\d{2}$/.test(req.body.due_date || '') ? req.body.due_date : null;

  const discountType = req.body.discount_type === 'percent' ? 'percent' : 'amount';
  const discountValue = round2(Number(req.body.discount_value || 0));

  if (!warehouse_id || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'warehouse_id and at least one item are required' });
  }
  if (Number.isNaN(received) || received < 0) {
    return res.status(400).json({ error: 'amount_received must be 0 or more' });
  }
  if (Number.isNaN(discountValue) || discountValue < 0) {
    return res.status(400).json({ error: 'discount_value must be 0 or more' });
  }
  if (discountType === 'percent' && discountValue > 100) {
    return res.status(400).json({ error: 'Discount percent cannot be more than 100' });
  }

  const seen = new Set();
  const seenSerials = new Set();
  for (const it of items) {
    const q = Number(it.quantity);
    if (!it.product_id || !Number.isInteger(q) || q <= 0) {
      return res
        .status(400)
        .json({ error: 'Each item needs product_id and a whole quantity above 0' });
    }
    if (seen.has(it.product_id)) {
      return res.status(400).json({ error: 'Same product added twice. Merge the quantity' });
    }
    seen.add(it.product_id);

    // Serial numbers identify individual devices; count them against sold quantity.
    it._serials = (Array.isArray(it.serials) ? it.serials : [])
      .map((s) => String(s).trim())
      .filter(Boolean);
    if (it._serials.length > 0 && it._serials.length !== q) {
      return res
        .status(400)
        .json({ error: `Serial numbers (${it._serials.length}) must match quantity (${q})` });
    }
    for (const s of it._serials) {
      const key = s.toLowerCase();
      if (seenSerials.has(key)) {
        return res.status(400).json({ error: `Serial "${s}" is entered twice` });
      }
      seenSerials.add(key);
    }

    const wm = Number(it.warranty_months || 0);
    if (!Number.isInteger(wm) || wm < 0 || wm > 120) {
      return res.status(400).json({ error: 'Warranty must be 0 to 120 months' });
    }
    it._warranty = wm;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // No customer sent: use the walk-in customer for a counter sale.
    if (!customer_id) {
      const w = await client.query(
        'SELECT id FROM customers WHERE is_walkin = true AND is_active = true LIMIT 1'
      );
      if (w.rowCount === 0) throw new HttpError(400, 'customer_id is required');
      customer_id = w.rows[0].id;
    }

    const cust = await client.query(
      'SELECT id, is_walkin FROM customers WHERE id = $1 AND is_active = true',
      [customer_id]
    );
    if (cust.rowCount === 0) throw new HttpError(404, 'Customer not found');
    const isWalkin = cust.rows[0].is_walkin === true;
    const useOld = applyPrevious && !isWalkin;

    const wh = await client.query(
      'SELECT id FROM warehouses WHERE id = $1 AND is_active = true',
      [warehouse_id]
    );
    if (wh.rowCount === 0) throw new HttpError(404, 'Store not found');

    const sorted = [...items].sort((a, b) => a.product_id - b.product_id);
    const lines = [];
    let total = 0;

    for (const it of sorted) {
      const qty = Number(it.quantity);

      const p = await client.query(
        `SELECT id, name, selling_price, cost_price
         FROM products WHERE id = $1 AND is_active = true`,
        [it.product_id]
      );
      if (p.rowCount === 0) throw new HttpError(404, `Product ${it.product_id} not found`);

      const s = await client.query(
        'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2 FOR UPDATE',
        [it.product_id, warehouse_id]
      );
      const available = s.rowCount ? s.rows[0].quantity : 0;
      if (available < qty) {
        throw new HttpError(
          409,
          `Not enough stock for "${p.rows[0].name}". Available: ${available}, requested: ${qty}`
        );
      }

      // A serial that is still sold on another live bill cannot be sold again
      if (it._serials.length > 0) {
        const dup = await client.query(
          `SELECT s.serial_no, i.invoice_no
           FROM invoice_item_serials s
           JOIN invoice_items it2 ON it2.id = s.invoice_item_id
           JOIN invoices i ON i.id = it2.invoice_id
           WHERE LOWER(s.serial_no) = ANY($1::text[])
             AND i.status <> 'cancelled'
             AND s.returned_at IS NULL
           LIMIT 1`,
          [it._serials.map((x) => x.toLowerCase())]
        );
        if (dup.rowCount > 0) {
          throw new HttpError(
            409,
            `Serial "${dup.rows[0].serial_no}" is already sold on ${dup.rows[0].invoice_no}`
          );
        }
      }

      const price =
        it.unit_price !== undefined && it.unit_price !== null && it.unit_price !== ''
          ? Number(it.unit_price)
          : Number(p.rows[0].selling_price);
      if (Number.isNaN(price) || price < 0) {
        throw new HttpError(400, `Invalid unit_price for product ${it.product_id}`);
      }

      const lineTotal = round2(price * qty);
      total = round2(total + lineTotal);
      lines.push({
        product_id: it.product_id,
        qty,
        price,
        lineTotal,
        cost: Number(p.rows[0].cost_price || 0),
        serials: it._serials,
        warranty: it._warranty,
      });
    }

    const subtotal = total;
    const discount =
      discountType === 'percent' ? round2((subtotal * discountValue) / 100) : discountValue;
    if (discount > subtotal) {
      throw new HttpError(400, `Discount (${discount}) is more than subtotal (${subtotal})`);
    }
    total = round2(subtotal - discount);

    // Old open bills (never for the walk-in customer)
    const oldRows = isWalkin
      ? []
      : (
          await client.query(
            `SELECT id, invoice_no, total, amount_paid
             FROM invoices
             WHERE customer_id = $1 AND status IN ('unpaid', 'partial')
             ORDER BY created_at, id
             FOR UPDATE`,
            [customer_id]
          )
        ).rows;

    const previousBalance = round2(
      oldRows.reduce((s, r) => s + Number(r.total) - Number(r.amount_paid), 0)
    );

    // Pay older bills first; only the leftover receipt is assigned to this sale.
    let remaining = received;
    const allocations = [];
    if (useOld) {
      for (const old of oldRows) {
        if (remaining <= 0) break;
        const bal = round2(Number(old.total) - Number(old.amount_paid));
        const pay = round2(Math.min(bal, remaining));
        if (pay > 0) {
          allocations.push({ old, pay, bal });
          remaining = round2(remaining - pay);
        }
      }
    }
    const previousPaid = round2(received - remaining);
    const paid = remaining;

    if (paid > total) {
      const maxPayable = useOld ? round2(total + previousBalance) : total;
      throw new HttpError(400, `Received amount is more than total payable (${maxPayable})`);
    }
    if (isWalkin && paid < total) {
      throw new HttpError(400, 'Walk-in customer must pay in full');
    }

    // Due date only makes sense when something stays unpaid
    const dueDate = !isWalkin && round2(total - paid) > 0 ? dueInput : null;

    // Start the invoice, then add its items, serials, stock changes, and payments.
    const inv = await client.query(
      `INSERT INTO invoices
         (customer_id, warehouse_id, subtotal, discount, total, amount_paid, status, note,
          previous_balance, previous_paid, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        customer_id,
        warehouse_id,
        subtotal,
        discount,
        total,
        paid,
        computeStatus(total, paid),
        note || null,
        previousBalance,
        previousPaid,
        dueDate,
      ]
    );
    const invoice = inv.rows[0];

    for (const l of lines) {
      const itemRes = await client.query(
        `INSERT INTO invoice_items
           (invoice_id, product_id, quantity, unit_price, line_total, cost_price, warranty_months)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [invoice.id, l.product_id, l.qty, l.price, l.lineTotal, l.cost, l.warranty]
      );
      const itemId = itemRes.rows[0].id;

      // Keep device serials and the entered warranty months with the sold item.
      for (const sn of l.serials) {
        await client.query(
          `INSERT INTO invoice_item_serials (invoice_item_id, product_id, serial_no)
           VALUES ($1, $2, $3)`,
          [itemId, l.product_id, sn]
        );
      }

      await client.query(
        `UPDATE stock SET quantity = quantity - $1, updated_at = NOW()
         WHERE product_id = $2 AND warehouse_id = $3`,
        [l.qty, l.product_id, warehouse_id]
      );
      await client.query(
        `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
         VALUES ($1, $2, $3, 'sale', $4)`,
        [l.product_id, warehouse_id, -l.qty, `Sale ${invoice.invoice_no}`]
      );
    }

    for (const a of allocations) {
      const newPaid = round2(Number(a.old.amount_paid) + a.pay);
      await client.query(
        `INSERT INTO payments (customer_id, invoice_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [customer_id, a.old.id, a.pay, method, `Received with ${invoice.invoice_no}`]
      );
      await client.query(
        `UPDATE invoices SET amount_paid = $1, status = $2, updated_at = NOW() WHERE id = $3`,
        [newPaid, computeStatus(Number(a.old.total), newPaid), a.old.id]
      );
    }

    if (paid > 0) {
      await client.query(
        `INSERT INTO payments (customer_id, invoice_id, amount, method, note)
         VALUES ($1, $2, $3, $4, 'Paid at sale')`,
        [customer_id, invoice.id, paid, method]
      );
    }

    // COMMIT makes the sale, stock changes, and payment allocations permanent.
    await client.query('COMMIT');
    res.status(201).json({
      ...invoice,
      balance: round2(total - paid),
      applied_to_previous: previousPaid,
      previous_bills_paid: allocations.map((a) => ({ invoice_no: a.old.invoice_no, amount: a.pay })),
    });
  } catch (err) {
    // Undo invoice, payment, serial, and stock writes together on any failure.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// GET /api/invoices?status=&customer_id=&search=&from=&to=&overdue=1&page=&page_size=
// Returns { rows, total_count, sum_total, sum_paid, page, page_size }
// ---------------------------------------------------------
// Apply optional URL filters and return a page of invoices with matching totals.
export async function getInvoices(req, res) {
  try {
    const { status, customer_id, search, from, to } = req.query;
    if ((from && !isDate(from)) || (to && !isDate(to))) {
      return res.status(400).json({ error: 'Invalid date' });
    }
    const overdue = req.query.overdue === '1';
    const pageSize = Math.min(Math.max(Number(req.query.page_size) || 50, 1), 200);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const params = [status || null, customer_id || null, search || null, from || null, to || null, overdue];

    // Search matches bill no, customer name or a serial / IMEI
    const where = `
      WHERE ($1::text IS NULL OR i.status = $1)
        AND ($2::int  IS NULL OR i.customer_id = $2)
        AND ($3::text IS NULL
             OR i.invoice_no ILIKE '%' || $3 || '%'
             OR c.name ILIKE '%' || $3 || '%'
             OR EXISTS (SELECT 1
                        FROM invoice_items it2
                        JOIN invoice_item_serials s ON s.invoice_item_id = it2.id
                        WHERE it2.invoice_id = i.id AND s.serial_no ILIKE '%' || $3 || '%'))
        AND ($4::date IS NULL OR i.created_at >= $4::date)
        AND ($5::date IS NULL OR i.created_at < $5::date + 1)
        AND (NOT $6::boolean
             OR (i.due_date < CURRENT_DATE AND i.status IN ('unpaid', 'partial')))`;

    const sums = await pool.query(
      `SELECT COUNT(*)::int AS count,
              COALESCE(SUM(i.total) FILTER (
                WHERE i.status <> 'cancelled' AND NOT i.is_opening
              ), 0) AS sum_total,
              COALESCE(SUM(i.amount_paid) FILTER (
                WHERE i.status <> 'cancelled' AND NOT i.is_opening
              ), 0) AS sum_paid
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       ${where}`,
      params
    );

    const rows = await pool.query(
      `SELECT i.*,
              to_char(i.due_date, 'YYYY-MM-DD') AS due_date,
              c.name AS customer_name,
              w.name AS warehouse_name,
              (i.total - i.amount_paid) AS balance
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       JOIN warehouses w ON w.id = i.warehouse_id
       ${where}
       ORDER BY i.id DESC
       LIMIT $7 OFFSET $8`,
      [...params, pageSize, (page - 1) * pageSize]
    );

    res.json({
      rows: rows.rows,
      total_count: sums.rows[0].count,
      sum_total: Number(sums.rows[0].sum_total),
      sum_paid: Number(sums.rows[0].sum_paid),
      page,
      page_size: pageSize,
    });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// GET /api/invoices/:id
// ---------------------------------------------------------
// Read the invoice id and return its items, serials, payments, and returns.
export async function getInvoice(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const inv = await pool.query(
      `SELECT i.*,
              to_char(i.due_date, 'YYYY-MM-DD') AS due_date,
              c.name AS customer_name,
              w.name AS warehouse_name,
              (i.total - i.amount_paid) AS balance
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       JOIN warehouses w ON w.id = i.warehouse_id
       WHERE i.id = $1`,
      [id]
    );
    if (inv.rowCount === 0) return res.status(404).json({ error: 'Invoice not found' });

    const items = await pool.query(
      `SELECT it.*, p.name AS product_name, p.sku,
              COALESCE((SELECT SUM(ri.quantity) FROM sales_return_items ri
                        WHERE ri.invoice_item_id = it.id), 0)::int AS returned_qty,
              COALESCE((SELECT ARRAY_AGG(s.serial_no ORDER BY s.id)
                        FROM invoice_item_serials s
                        WHERE s.invoice_item_id = it.id), ARRAY[]::text[]) AS serials,
              COALESCE((SELECT JSON_AGG(
                          JSON_BUILD_OBJECT(
                            'id', s.id,
                            'serial_no', s.serial_no,
                            'returned', s.returned_at IS NOT NULL
                          ) ORDER BY s.id
                        )
                        FROM invoice_item_serials s
                        WHERE s.invoice_item_id = it.id), '[]'::json) AS serial_rows
       FROM invoice_items it
       JOIN products p ON p.id = it.product_id
       WHERE it.invoice_id = $1
       ORDER BY it.id`,
      [id]
    );

    const payments = await pool.query(
      'SELECT * FROM payments WHERE invoice_id = $1 ORDER BY id',
      [id]
    );

    const returns = await pool.query(
      'SELECT * FROM sales_returns WHERE invoice_id = $1 ORDER BY id',
      [id]
    );

    res.json({
      ...inv.rows[0],
      items: items.rows,
      payments: payments.rows,
      returns: returns.rows,
    });
  } catch (err) {
    handleError(res, err);
  }
}
// ---------------------------------------------------------
// POST /api/invoices/:id/payments
// body: amount, method, note
// ---------------------------------------------------------
// Read invoice id and payment details; return the updated bill and remaining due.
export async function addPayment(req, res) {
  const id = Number(req.params.id);
  const amount = round2(Number(req.body.amount));
  const method = pickMethod(req.body.method);
  const { note } = req.body;

  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });
  if (Number.isNaN(amount) || amount <= 0) {
    return res.status(400).json({ error: 'amount must be above 0' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock this bill so two concurrent payments cannot spend the same remaining due.
    const inv = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id]);
    if (inv.rowCount === 0) throw new HttpError(404, 'Invoice not found');

    const invoice = inv.rows[0];
    if (invoice.status === 'cancelled') {
      throw new HttpError(409, 'Cancelled invoice cannot take payment');
    }

    const balance = round2(Number(invoice.total) - Number(invoice.amount_paid));
    if (amount > balance) {
      throw new HttpError(409, `Amount is more than the balance (${balance})`);
    }

    await client.query(
      `INSERT INTO payments (customer_id, invoice_id, amount, method, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [invoice.customer_id, id, amount, method, note || null]
    );

    const newPaid = round2(Number(invoice.amount_paid) + amount);
    const updated = await client.query(
      `UPDATE invoices
       SET amount_paid = $1, status = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [newPaid, computeStatus(Number(invoice.total), newPaid), id]
    );

    // COMMIT saves the receipt and matching invoice balance together.
    await client.query('COMMIT');
    const row = updated.rows[0];
    res.status(201).json({ ...row, balance: round2(Number(row.total) - newPaid) });
  } catch (err) {
    // Keep the payment row and bill balance in sync if a step fails.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// POST /api/invoices/:id/cancel
// body: refund_method (optional)
// ---------------------------------------------------------
// Read the invoice id and optional refund method; restore stock and return paid cash.
// An opening balance has no goods, so it can only be cancelled before payment.
export async function cancelInvoice(req, res) {
  const id = Number(req.params.id);
  const method = pickMethod(req.body?.refund_method);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock the bill so another payment or return cannot change it at the same time.
    const inv = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id]);
    if (inv.rowCount === 0) throw new HttpError(404, 'Invoice not found');

    const invoice = inv.rows[0];
    if (invoice.status === 'cancelled') {
      throw new HttpError(409, 'Invoice is already cancelled');
    }
    if (invoice.is_opening) {
      if (Number(invoice.amount_paid) > 0) {
        throw new HttpError(409, 'Payments were already received on this opening balance');
      }
      const updated = await client.query(
        `UPDATE invoices SET status = 'cancelled', updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id]
      );
      await client.query('COMMIT');
      return res.json({ ...updated.rows[0], refunded: 0 });
    }

    // Only the quantity that was not already returned goes back to stock
    const items = await client.query(
      `SELECT it.product_id,
              (it.quantity - COALESCE((SELECT SUM(ri.quantity) FROM sales_return_items ri
                                       WHERE ri.invoice_item_id = it.id), 0))::int AS quantity
       FROM invoice_items it
       WHERE it.invoice_id = $1
       ORDER BY it.product_id`,
      [id]
    );

    for (const it of items.rows) {
      if (it.quantity <= 0) continue;

      await client.query(
        `INSERT INTO stock (product_id, warehouse_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (product_id, warehouse_id)
         DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity, updated_at = NOW()`,
        [it.product_id, invoice.warehouse_id, it.quantity]
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
         VALUES ($1, $2, $3, 'sale_cancel', $4)`,
        [it.product_id, invoice.warehouse_id, it.quantity, `Cancelled ${invoice.invoice_no}`]
      );
    }

    // Record paid money as a negative payment so the ledger nets to zero.
    const paid = round2(Number(invoice.amount_paid));
    if (paid > 0) {
      await client.query(
        `INSERT INTO payments (customer_id, invoice_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [invoice.customer_id, id, -paid, method, `Refund on cancel ${invoice.invoice_no}`]
      );
    }

    const updated = await client.query(
      `UPDATE invoices
       SET status = 'cancelled', amount_paid = 0, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id]
    );

    // COMMIT saves restored stock, refund history, and cancellation together.
    await client.query('COMMIT');
    res.json({ ...updated.rows[0], refunded: paid });
  } catch (err) {
    // Restore stock and payments if cancellation cannot finish fully.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// POST /api/invoices/:id/returns
// body: items [{ invoice_item_id, quantity, serials? }], refund_method, note
// ---------------------------------------------------------
// Read invoice id and returned items; return the new total and any cash refunded.
// The return updates stock, bill totals, serial status, and payment history together.
export async function createReturn(req, res) {
  const id = Number(req.params.id);
  const { items, note } = req.body;
  const method = pickMethod(req.body.refund_method);

  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Select at least one item to return' });
  }
  const seen = new Set();
  for (const it of items) {
    const q = Number(it.quantity);
    if (!it.invoice_item_id || !Number.isInteger(q) || q <= 0) {
      return res.status(400).json({ error: 'Each item needs a whole quantity above 0' });
    }
    if (seen.has(it.invoice_item_id)) {
      return res.status(400).json({ error: 'Same item sent twice' });
    }
    seen.add(it.invoice_item_id);
  }

  const client = await pool.connect();
  try {
    // Treat all return records, stock, bill changes, and refund as one action.
    await client.query('BEGIN');

    const inv = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id]);
    if (inv.rowCount === 0) throw new HttpError(404, 'Invoice not found');
    const invoice = inv.rows[0];
    if (invoice.is_opening) {
      throw new HttpError(409, 'An opening balance has no items to return');
    }
    if (invoice.status === 'cancelled') {
      throw new HttpError(409, 'Cancelled invoice cannot take a return');
    }

    const rows = await client.query(
      `SELECT it.id, it.product_id, it.quantity, it.unit_price, it.cost_price, p.name,
              COALESCE((SELECT SUM(ri.quantity) FROM sales_return_items ri
                        WHERE ri.invoice_item_id = it.id), 0)::int AS returned
       FROM invoice_items it
       JOIN products p ON p.id = it.product_id
       WHERE it.invoice_id = $1`,
      [id]
    );
    const byId = new Map(rows.rows.map((r) => [r.id, r]));

    // Share the bill discount so the refund matches the amount the customer paid.
    const subtotal = Number(invoice.subtotal);
    const ratio = subtotal > 0 ? (subtotal - Number(invoice.discount)) / subtotal : 1;

    const lines = [];
    let value = 0;
    const seenSerials = new Set();
    for (const it of items) {
      const row = byId.get(Number(it.invoice_item_id));
      if (!row) throw new HttpError(404, `Item ${it.invoice_item_id} is not on this bill`);
      const qty = Number(it.quantity);
      const left = row.quantity - row.returned;
      if (qty > left) {
        throw new HttpError(409, `"${row.name}": only ${left} can still be returned`);
      }

      const serialRows = await client.query(
        `SELECT id, serial_no, returned_at
         FROM invoice_item_serials
         WHERE invoice_item_id = $1
         ORDER BY id
         FOR UPDATE`,
        [row.id]
      );
      let selectedSerials = [];
      if (serialRows.rowCount > 0) {
        // Require the exact device serials when the sold item was tracked by IMEI.
        if (!Array.isArray(it.serials) || it.serials.length !== qty) {
          throw new HttpError(
            400,
            `Select which serial numbers are being returned for "${row.name}"`
          );
        }

        const serialsByKey = new Map(
          serialRows.rows.map((serial) => [serial.serial_no.trim().toLowerCase(), serial])
        );
        selectedSerials = it.serials.map((serialNo) => {
          if (typeof serialNo !== 'string' || !serialNo.trim()) {
            throw new HttpError(
              400,
              `Select which serial numbers are being returned for "${row.name}"`
            );
          }
          const key = serialNo.trim().toLowerCase();
          if (seenSerials.has(key)) {
            throw new HttpError(400, `Serial "${serialNo}" is selected more than once`);
          }
          seenSerials.add(key);

          const serial = serialsByKey.get(key);
          if (!serial || serial.returned_at !== null) {
            throw new HttpError(
              400,
              `Select which serial numbers are being returned for "${row.name}"`
            );
          }
          return serial;
        });
      }

      const lineTotal = round2(Number(row.unit_price) * qty * ratio);
      value = round2(value + lineTotal);
      lines.push({ row, qty, lineTotal, serials: selectedSerials });
    }

    value = Math.min(value, Number(invoice.total));
    // Lower the bill by the returned value; refund only money above that new total.
    const newTotal = round2(Number(invoice.total) - value);
    const paid = Number(invoice.amount_paid);
    const refund = round2(Math.max(paid - newTotal, 0)); // cash given back
    const newPaid = round2(paid - refund);

    const ret = await client.query(
      `INSERT INTO sales_returns (invoice_id, customer_id, warehouse_id, total, refund_amount, note)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [id, invoice.customer_id, invoice.warehouse_id, value, refund, note || null]
    );
    const ret0 = ret.rows[0];

    lines.sort((a, b) => a.row.product_id - b.row.product_id);
    for (const l of lines) {
      if (l.serials.length > 0) {
        await client.query(
          `UPDATE invoice_item_serials
           SET returned_at = NOW()
           WHERE id = ANY($1::int[]) AND returned_at IS NULL`,
          [l.serials.map((serial) => serial.id)]
        );
      }
      await client.query(
        `INSERT INTO sales_return_items
           (return_id, invoice_item_id, product_id, quantity, unit_price, line_total, cost_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [ret0.id, l.row.id, l.row.product_id, l.qty, l.row.unit_price, l.lineTotal, l.row.cost_price]
      );
      await client.query(
        `INSERT INTO stock (product_id, warehouse_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (product_id, warehouse_id)
         DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity, updated_at = NOW()`,
        [l.row.product_id, invoice.warehouse_id, l.qty]
      );
      await client.query(
        `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
         VALUES ($1, $2, $3, 'sale_return', $4)`,
        [l.row.product_id, invoice.warehouse_id, l.qty, `Return ${ret0.return_no}`]
      );
    }

    if (refund > 0) {
      // A refund is negative payment history, keeping receipts net of money returned.
      await client.query(
        `INSERT INTO payments (customer_id, invoice_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [invoice.customer_id, id, -refund, method, `Refund ${ret0.return_no}`]
      );
    }

    await client.query(
      `UPDATE invoices
       SET total = $1, amount_paid = $2, returned_amount = returned_amount + $3,
           status = $4, updated_at = NOW()
       WHERE id = $5`,
      [newTotal, newPaid, value, computeStatus(newTotal, newPaid), id]
    );

    // COMMIT saves returned goods, lower bill totals, and refund together.
    await client.query('COMMIT');
    res.status(201).json({ ...ret0, new_total: newTotal, refunded: refund });
  } catch (err) {
    // Do not keep a partial return if any item, stock, or payment step fails.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// PUT /api/invoices/:id/due-date    body: { due_date: 'YYYY-MM-DD' | null }
// ---------------------------------------------------------
// Read invoice id and due date from the request; return the saved date.
export async function setDueDate(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const raw = req.body.due_date;
    const due = raw === undefined || raw === null || raw === '' ? null : raw;
    if (due !== null && !/^\d{4}-\d{2}-\d{2}$/.test(due)) {
      return res.status(400).json({ error: 'due_date must be YYYY-MM-DD' });
    }

    const r = await pool.query(
      `UPDATE invoices SET due_date = $1, updated_at = NOW()
       WHERE id = $2 AND status <> 'cancelled'
       RETURNING id, to_char(due_date, 'YYYY-MM-DD') AS due_date`,
      [due, id]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ error: 'Invoice not found or cancelled' });
    }
    res.json(r.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
}