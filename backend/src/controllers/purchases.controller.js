// This file handles supplier purchases, payments, and account history.
// Purchase routes call these handlers to update stock and amounts owed.
// Purchase and payment changes use transactions so their records stay in step.
import pool from '../db/index.js';
import {
  HttpError,
  round2,
  computeStatus,
  pickMethod,
  isDate,
  handleError,
} from '../utils/common.js';

// ---------------------------------------------------------
// GET /api/purchases/supplier/:supplierId/balance
// ---------------------------------------------------------
// Read the supplier id from the URL and return unpaid total and bill count.
export async function getSupplierBalance(req, res) {
  try {
    const supplierId = Number(req.params.supplierId);
    if (!Number.isInteger(supplierId)) return res.status(400).json({ error: 'Invalid id' });

    const r = await pool.query(
      `SELECT COALESCE(SUM(total - amount_paid), 0) AS balance,
              COUNT(*)::int AS open_bills
       FROM purchases
       WHERE supplier_id = $1 AND status IN ('unpaid', 'partial')`,
      [supplierId]
    );
    res.json({ balance: Number(r.rows[0].balance), open_bills: r.rows[0].open_bills });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// POST /api/purchases
// body: supplier_id, warehouse_id, supplier_bill_no, purchase_date,
//       items [{ product_id, quantity, unit_cost }],
//       discount_type ('amount' | 'percent'), discount_value,
//       amount_paid, payment_method, apply_to_previous, due_date, note
// ---------------------------------------------------------
// Read supplier, warehouse, items, discount, and paid amount from the body.
// Return the new purchase and any payment applied to older bills.
export async function createPurchase(req, res) {
  const { supplier_id, warehouse_id, items, note } = req.body;
  const supplierBillNo = String(req.body.supplier_bill_no || '').trim() || null;
  const purchaseDate = isDate(req.body.purchase_date) ? req.body.purchase_date : null;
  const dueInput = isDate(req.body.due_date) ? req.body.due_date : null;
  const applyPrevious = req.body.apply_to_previous !== false;
  const given = round2(Number(req.body.amount_paid ?? 0));
  const method = pickMethod(req.body.payment_method);

  const discountType = req.body.discount_type === 'percent' ? 'percent' : 'amount';
  const discountValue = round2(Number(req.body.discount_value || 0));

  if (!supplier_id || !warehouse_id || !Array.isArray(items) || items.length === 0) {
    return res
      .status(400)
      .json({ error: 'supplier_id, warehouse_id and at least one item are required' });
  }
  if (Number.isNaN(given) || given < 0) {
    return res.status(400).json({ error: 'amount_paid must be 0 or more' });
  }
  if (Number.isNaN(discountValue) || discountValue < 0) {
    return res.status(400).json({ error: 'discount_value must be 0 or more' });
  }
  if (discountType === 'percent' && discountValue > 100) {
    return res.status(400).json({ error: 'Discount percent cannot be more than 100' });
  }

  const seen = new Set();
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
    if (it.unit_cost !== undefined && it.unit_cost !== null && it.unit_cost !== '') {
      const c = Number(it.unit_cost);
      if (Number.isNaN(c) || c < 0) {
        return res.status(400).json({ error: 'unit_cost must be 0 or more' });
      }
    }
  }

  const client = await pool.connect();
  try {
    // Keep the purchase, received stock, cost, and payment records together.
    await client.query('BEGIN');

    const sup = await client.query(
      'SELECT id FROM suppliers WHERE id = $1 AND is_active = true',
      [supplier_id]
    );
    if (sup.rowCount === 0) throw new HttpError(404, 'Supplier not found');

    const wh = await client.query(
      'SELECT id FROM warehouses WHERE id = $1 AND is_active = true',
      [warehouse_id]
    );
    if (wh.rowCount === 0) throw new HttpError(404, 'Store not found');

    // Check each product and calculate its line cost before writing the bill.
    const sorted = [...items].sort((a, b) => a.product_id - b.product_id);
    const lines = [];
    let total = 0;

    for (const it of sorted) {
      const qty = Number(it.quantity);

      const p = await client.query(
        'SELECT id, name, cost_price FROM products WHERE id = $1 AND is_active = true',
        [it.product_id]
      );
      if (p.rowCount === 0) throw new HttpError(404, `Product ${it.product_id} not found`);

      const cost =
        it.unit_cost !== undefined && it.unit_cost !== null && it.unit_cost !== ''
          ? Number(it.unit_cost)
          : Number(p.rows[0].cost_price || 0);

      const lineTotal = round2(cost * qty);
      total = round2(total + lineTotal);
      lines.push({ product_id: it.product_id, qty, cost, lineTotal });
    }

    // Apply the bill discount before splitting payment or updating product cost.
    const subtotal = total;
    const discount =
      discountType === 'percent' ? round2((subtotal * discountValue) / 100) : discountValue;
    if (discount > subtotal) {
      throw new HttpError(400, `Discount (${discount}) is more than subtotal (${subtotal})`);
    }
    total = round2(subtotal - discount);
    const ratio = subtotal > 0 ? total / subtotal : 1;

    // Lock older unpaid bills so this payment cannot be allocated twice.
    const oldRes = await client.query(
      `SELECT id, purchase_no, total, amount_paid
       FROM purchases
       WHERE supplier_id = $1 AND status IN ('unpaid', 'partial')
       ORDER BY created_at, id
       FOR UPDATE`,
      [supplier_id]
    );
    const previousBalance = round2(
      oldRes.rows.reduce((s, r) => s + Number(r.total) - Number(r.amount_paid), 0)
    );

    // Pay the oldest bills first; any remainder pays this new purchase.
    let remaining = given;
    const allocations = [];
    if (applyPrevious) {
      for (const old of oldRes.rows) {
        if (remaining <= 0) break;
        const bal = round2(Number(old.total) - Number(old.amount_paid));
        const pay = round2(Math.min(bal, remaining));
        if (pay > 0) {
          allocations.push({ old, pay });
          remaining = round2(remaining - pay);
        }
      }
    }
    const previousPaid = round2(given - remaining);
    const paid = remaining;

    if (paid > total) {
      const maxPayable = applyPrevious ? round2(total + previousBalance) : total;
      throw new HttpError(400, `Paid amount is more than total payable (${maxPayable})`);
    }

    const dueDate = round2(total - paid) > 0 ? dueInput : null;

    // Save the bill, its item rows, stock, product costs, and payments.
    const pur = await client.query(
      `INSERT INTO purchases
         (supplier_id, warehouse_id, supplier_bill_no, purchase_date,
          subtotal, discount, total, amount_paid, status, note,
          previous_balance, previous_paid, due_date)
       VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE),
               $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        supplier_id,
        warehouse_id,
        supplierBillNo,
        purchaseDate,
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
    const purchase = pur.rows[0];

    for (const l of lines) {
      await client.query(
        `INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost, line_total)
         VALUES ($1, $2, $3, $4, $5)`,
        [purchase.id, l.product_id, l.qty, l.cost, l.lineTotal]
      );

      // Stock goes up; create a row if this product is new to this warehouse.
      await client.query(
        `INSERT INTO stock (product_id, warehouse_id, quantity)
         VALUES ($1, $2, $3)
         ON CONFLICT (product_id, warehouse_id)
         DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity, updated_at = NOW()`,
        [l.product_id, warehouse_id, l.qty]
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
         VALUES ($1, $2, $3, 'purchase', $4)`,
        [l.product_id, warehouse_id, l.qty, `Purchase ${purchase.purchase_no}`]
      );

      // The product's cost becomes this purchase's cost (after discount)
      if (ratio > 0) {
        await client.query(
          'UPDATE products SET cost_price = $1, updated_at = NOW() WHERE id = $2',
          [round2(l.cost * ratio), l.product_id]
        );
      }
    }

    // Payments on old bills
    for (const a of allocations) {
      const newPaid = round2(Number(a.old.amount_paid) + a.pay);
      await client.query(
        `INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [supplier_id, a.old.id, a.pay, method, `Paid with ${purchase.purchase_no}`]
      );
      await client.query(
        `UPDATE purchases SET amount_paid = $1, status = $2, updated_at = NOW() WHERE id = $3`,
        [newPaid, computeStatus(Number(a.old.total), newPaid), a.old.id]
      );
    }

    // Payment on the new bill
    if (paid > 0) {
      await client.query(
        `INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, note)
         VALUES ($1, $2, $3, $4, 'Paid at purchase')`,
        [supplier_id, purchase.id, paid, method]
      );
    }

    // COMMIT makes purchase, stock, cost, and payment rows permanent together.
    await client.query('COMMIT');
    res.status(201).json({
      ...purchase,
      balance: round2(total - paid),
      applied_to_previous: previousPaid,
      previous_bills_paid: allocations.map((a) => ({
        purchase_no: a.old.purchase_no,
        amount: a.pay,
      })),
    });
  } catch (err) {
    // Undo stock, cost, and bill changes together if any insert fails.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// GET /api/purchases?status=&supplier_id=&search=&from=&to=&overdue=1&page=&page_size=
// ---------------------------------------------------------
// Apply optional URL filters and return a page with actual purchase totals.
export async function getPurchases(req, res) {
  try {
    const { status, supplier_id, search, from, to } = req.query;
    const overdue = req.query.overdue === '1';
    const pageSize = Math.min(Math.max(Number(req.query.page_size) || 50, 1), 200);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const params = [
      status || null,
      supplier_id || null,
      search || null,
      isDate(from) ? from : null,
      isDate(to) ? to : null,
      overdue,
    ];

    const where = `
      WHERE ($1::text IS NULL OR p.status = $1)
        AND ($2::int  IS NULL OR p.supplier_id = $2)
        AND ($3::text IS NULL
             OR p.purchase_no ILIKE '%' || $3 || '%'
             OR s.name ILIKE '%' || $3 || '%'
             OR p.supplier_bill_no ILIKE '%' || $3 || '%')
        AND ($4::date IS NULL OR p.purchase_date >= $4::date)
        AND ($5::date IS NULL OR p.purchase_date <= $5::date)
        AND (NOT $6::boolean
             OR (p.due_date < CURRENT_DATE AND p.status IN ('unpaid', 'partial')))`;

    const sums = await pool.query(
      `SELECT COUNT(*)::int AS count,
              COALESCE(SUM(p.total) FILTER (
                WHERE p.status <> 'cancelled' AND NOT p.is_opening AND p.kind <> 'opening'
              ), 0) AS sum_total,
              COALESCE(SUM(p.amount_paid) FILTER (
                WHERE p.status <> 'cancelled' AND NOT p.is_opening AND p.kind <> 'opening'
              ), 0) AS sum_paid
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       ${where}`,
      params
    );

    const rows = await pool.query(
      `SELECT p.*,
              to_char(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
              to_char(p.due_date, 'YYYY-MM-DD') AS due_date,
              s.name AS supplier_name,
              w.name AS warehouse_name,
              (p.total - p.amount_paid) AS balance
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN warehouses w ON w.id = p.warehouse_id
       ${where}
       ORDER BY p.id DESC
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
// GET /api/purchases/:id
// ---------------------------------------------------------
// Read the purchase id and return its items, supplier payments, and balance.
export async function getPurchase(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const pur = await pool.query(
      `SELECT p.*,
              to_char(p.purchase_date, 'YYYY-MM-DD') AS purchase_date,
              to_char(p.due_date, 'YYYY-MM-DD') AS due_date,
              s.name AS supplier_name,
              w.name AS warehouse_name,
              (p.total - p.amount_paid) AS balance
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN warehouses w ON w.id = p.warehouse_id
       WHERE p.id = $1`,
      [id]
    );
    if (pur.rowCount === 0) return res.status(404).json({ error: 'Purchase not found' });

    const items = await pool.query(
      `SELECT it.*, pr.name AS product_name, pr.sku
       FROM purchase_items it
       JOIN products pr ON pr.id = it.product_id
       WHERE it.purchase_id = $1
       ORDER BY it.id`,
      [id]
    );

    const payments = await pool.query(
      'SELECT * FROM supplier_payments WHERE purchase_id = $1 ORDER BY id',
      [id]
    );

    res.json({ ...pur.rows[0], items: items.rows, payments: payments.rows });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// POST /api/purchases/:id/payments    body: amount, method, note
// ---------------------------------------------------------
// Read purchase id and payment details; return the updated bill and remaining due.
export async function addPurchasePayment(req, res) {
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
    // Lock the bill so concurrent payments cannot spend the same supplier balance.
    await client.query('BEGIN');

    const r = await client.query('SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
    if (r.rowCount === 0) throw new HttpError(404, 'Purchase not found');

    const pur = r.rows[0];
    if (pur.status === 'cancelled') {
      throw new HttpError(409, 'Cancelled purchase cannot take payment');
    }

    const balance = round2(Number(pur.total) - Number(pur.amount_paid));
    if (amount > balance) {
      throw new HttpError(409, `Amount is more than the balance (${balance})`);
    }

    await client.query(
      `INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [pur.supplier_id, id, amount, method, note || null]
    );

    const newPaid = round2(Number(pur.amount_paid) + amount);
    const updated = await client.query(
      `UPDATE purchases SET amount_paid = $1, status = $2, updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [newPaid, computeStatus(Number(pur.total), newPaid), id]
    );

    // COMMIT saves the payment and updated supplier balance together.
    await client.query('COMMIT');
    const row = updated.rows[0];
    res.status(201).json({ ...row, balance: round2(Number(row.total) - newPaid) });
  } catch (err) {
    // Keep the supplier payment row and purchase balance in sync on failure.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// PUT /api/purchases/:id/due-date    body: { due_date: 'YYYY-MM-DD' | null }
// ---------------------------------------------------------
// Read purchase id and due date from the request; return the saved date.
export async function setPurchaseDueDate(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const raw = req.body.due_date;
    const due = raw === undefined || raw === null || raw === '' ? null : raw;
    if (due !== null && !isDate(due)) {
      return res.status(400).json({ error: 'due_date must be YYYY-MM-DD' });
    }

    const r = await pool.query(
      `UPDATE purchases SET due_date = $1, updated_at = NOW()
       WHERE id = $2 AND status <> 'cancelled'
       RETURNING id, to_char(due_date, 'YYYY-MM-DD') AS due_date`,
      [due, id]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ error: 'Purchase not found or cancelled' });
    }
    res.json(r.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// POST /api/purchases/:id/cancel    body: refund_method (optional)
// Stock goes down again, so it only works while the goods are still in stock.
// ---------------------------------------------------------
// Read purchase id and optional refund method; remove received goods still in stock.
// Return the cancelled purchase and money refunded to the shop.
export async function cancelPurchase(req, res) {
  const id = Number(req.params.id);
  const method = pickMethod(req.body?.refund_method);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

  const client = await pool.connect();
  try {
    // Lock this purchase while checking its stock, payments, and return history.
    await client.query('BEGIN');

    const r = await client.query('SELECT * FROM purchases WHERE id = $1 FOR UPDATE', [id]);
    if (r.rowCount === 0) throw new HttpError(404, 'Purchase not found');

    const pur = r.rows[0];
    if (pur.status === 'cancelled') {
      throw new HttpError(409, 'Purchase is already cancelled');
    }
    if (pur.is_opening || pur.kind === 'opening') {
      if (Number(pur.amount_paid) > 0) {
        throw new HttpError(409, 'Payments were already made on this opening balance');
      }
      const updated = await client.query(
        `UPDATE purchases SET status = 'cancelled', updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id]
      );
      // COMMIT cancels the unpaid opening row without changing stock.
      await client.query('COMMIT');
      return res.json({ ...updated.rows[0], refunded: 0 });
    }

    const items = await client.query(
      `SELECT it.product_id, it.quantity, it.returned_qty, p.name
       FROM purchase_items it
       JOIN products p ON p.id = it.product_id
       WHERE it.purchase_id = $1
       ORDER BY it.product_id`,
      [id]
    );

    for (const it of items.rows) {
      const remaining = Number(it.quantity) - Number(it.returned_qty || 0);
      if (remaining <= 0) continue;
      const s = await client.query(
        'SELECT quantity FROM stock WHERE product_id = $1 AND warehouse_id = $2 FOR UPDATE',
        [it.product_id, pur.warehouse_id]
      );
      const have = s.rowCount ? s.rows[0].quantity : 0;
      if (have < remaining) {
        throw new HttpError(
          409,
          `Cannot cancel: "${it.name}" has only ${have} in stock, but ${remaining} remains from this purchase (some was sold, moved, or returned)`
        );
      }

      await client.query(
        `UPDATE stock SET quantity = quantity - $1, updated_at = NOW()
         WHERE product_id = $2 AND warehouse_id = $3`,
        [remaining, it.product_id, pur.warehouse_id]
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
         VALUES ($1, $2, $3, 'purchase_cancel', $4)`,
        [it.product_id, pur.warehouse_id, -remaining, `Cancelled ${pur.purchase_no}`]
      );

      // Restore product cost from the latest other active purchase, when one exists.
      const last = await client.query(
        `SELECT pi.unit_cost, pu.subtotal, pu.total
         FROM purchase_items pi
         JOIN purchases pu ON pu.id = pi.purchase_id
         WHERE pi.product_id = $1 AND pu.status <> 'cancelled'
           AND NOT pu.is_opening AND pu.kind <> 'opening' AND pu.id <> $2
         ORDER BY pu.purchase_date DESC, pu.id DESC
         LIMIT 1`,
        [it.product_id, id]
      );
      if (last.rowCount > 0) {
        const L = last.rows[0];
        const ratio = Number(L.subtotal) > 0 ? Number(L.total) / Number(L.subtotal) : 1;
        if (ratio > 0) {
          await client.query(
            'UPDATE products SET cost_price = $1, updated_at = NOW() WHERE id = $2',
            [round2(Number(L.unit_cost) * ratio), it.product_id]
          );
        }
      }
    }

    // Record money returned by the supplier as a negative payment.
    const paid = round2(Number(pur.amount_paid));
    if (paid > 0) {
      await client.query(
        `INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [pur.supplier_id, id, -paid, method, `Refund on cancel ${pur.purchase_no}`]
      );
    }

    const updated = await client.query(
      `UPDATE purchases SET status = 'cancelled', amount_paid = 0, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id]
    );

    // COMMIT saves removed stock, refund history, and cancellation together.
    await client.query('COMMIT');
    res.json({ ...updated.rows[0], refunded: paid });
  } catch (err) {
    // Restore stock and payments if cancellation cannot complete.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------
// POST /api/purchases/supplier/:supplierId/payments    body: amount, method, note
// Money is applied to the oldest unpaid bills first (FIFO)
// ---------------------------------------------------------
// Read supplier id, amount, and optional method/note; return each bill allocation.
export async function paySupplier(req, res) {
  const supplierId = Number(req.params.supplierId);
  const amount = round2(Number(req.body.amount));
  const method = pickMethod(req.body.method);
  const note = req.body.note || null;

  if (!Number.isInteger(supplierId)) return res.status(400).json({ error: 'Invalid id' });
  if (Number.isNaN(amount) || amount <= 0) {
    return res.status(400).json({ error: 'amount must be above 0' });
  }

  const client = await pool.connect();
  try {
    // Keep every payment row and purchase balance update in one transaction.
    await client.query('BEGIN');

    const sup = await client.query('SELECT id FROM suppliers WHERE id = $1', [supplierId]);
    if (sup.rowCount === 0) throw new HttpError(404, 'Supplier not found');

    const open = await client.query(
      `SELECT id, purchase_no, total, amount_paid
       FROM purchases
       WHERE supplier_id = $1 AND status IN ('unpaid', 'partial')
       ORDER BY created_at, id
       FOR UPDATE`,
      [supplierId]
    );

    const due = round2(open.rows.reduce((s, r) => s + Number(r.total) - Number(r.amount_paid), 0));
    if (due <= 0) throw new HttpError(409, 'We do not owe this supplier anything');
    if (amount > due) throw new HttpError(409, `Amount is more than the supplier's due (${due})`);

    // The locked oldest bills ensure each dollar is applied only once.
    let remaining = amount;
    const applied = [];
    for (const p of open.rows) {
      if (remaining <= 0) break;
      const bal = round2(Number(p.total) - Number(p.amount_paid));
      const pay = round2(Math.min(bal, remaining));
      if (pay <= 0) continue;

      const newPaid = round2(Number(p.amount_paid) + pay);
      await client.query(
        `INSERT INTO supplier_payments (supplier_id, purchase_id, amount, method, note)
         VALUES ($1, $2, $3, $4, $5)`,
        [supplierId, p.id, pay, method, note || 'Payment to supplier']
      );
      await client.query(
        `UPDATE purchases SET amount_paid = $1, status = $2, updated_at = NOW() WHERE id = $3`,
        [newPaid, computeStatus(Number(p.total), newPaid), p.id]
      );
      applied.push({ purchase_no: p.purchase_no, amount: pay });
      remaining = round2(remaining - pay);
    }

    // COMMIT saves every supplier payment allocation and bill balance together.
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
// GET /api/purchases/supplier/:supplierId/ledger?from=&to=
// ---------------------------------------------------------
// Read supplier id and optional dates; return ordered history and running balance.
export async function getSupplierLedger(req, res) {
  try {
    const supplierId = Number(req.params.supplierId);
    if (!Number.isInteger(supplierId)) return res.status(400).json({ error: 'Invalid id' });
    const from = isDate(req.query.from) ? req.query.from : null;
    const to = isDate(req.query.to) ? req.query.to : null;

    const sup = await pool.query('SELECT id, name, phone FROM suppliers WHERE id = $1', [
      supplierId,
    ]);
    if (sup.rowCount === 0) return res.status(404).json({ error: 'Supplier not found' });

    // Bills (we owe more) and payments (we owe less), oldest first.
    // Cancelled bills and their payments are left out.
    const rowsRes = await pool.query(
      `      SELECT to_char(x.d, 'YYYY-MM-DD') AS date, x.kind, x.ref_id, x.detail,
             x.bill, x.paid, x.is_opening
       FROM (
        SELECT p.purchase_date AS d, 0 AS ord, p.id AS ref_id, 'bill' AS kind,
               CASE WHEN p.is_opening OR p.kind = 'opening' THEN 'Opening balance'
                     ELSE p.purchase_no || COALESCE(' (' || p.supplier_bill_no || ')', '') END AS detail,
               p.total AS bill, 0 AS paid,
               (p.is_opening OR p.kind = 'opening') AS is_opening
         FROM purchases p
         WHERE p.supplier_id = $1 AND p.status <> 'cancelled'
         UNION ALL
         SELECT sp.created_at::date, 1, sp.id, 'payment',
               'Payment (' || p.purchase_no || ', ' || sp.method || ')', 0, sp.amount, false
         FROM supplier_payments sp
         JOIN purchases p ON p.id = sp.purchase_id
         WHERE sp.supplier_id = $1 AND p.status <> 'cancelled'
       ) x
       ORDER BY x.d, x.ord, x.ref_id`,
      [supplierId]
    );

    let running = 0;
    const all = rowsRes.rows.map((r) => {
      running = round2(running + Number(r.bill) - Number(r.paid));
      return { ...r, bill: Number(r.bill), paid: Number(r.paid), balance: running };
    });

    const before = from ? all.filter((r) => r.date < from) : [];
    const opening = before.length ? before[before.length - 1].balance : 0;
    const rows = all.filter((r) => (!from || r.date >= from) && (!to || r.date <= to));

    const open = await pool.query(
      `SELECT id, purchase_no, supplier_bill_no, kind, is_opening,
              to_char(purchase_date, 'YYYY-MM-DD') AS purchase_date,
              total, amount_paid, (total - amount_paid) AS balance, status
       FROM purchases
       WHERE supplier_id = $1 AND status IN ('unpaid', 'partial')
       ORDER BY id`,
      [supplierId]
    );

    res.json({
      supplier: sup.rows[0],
      summary: {
        total_purchases: round2(
          rows.reduce((s, r) => s + (r.is_opening ? 0 : r.bill), 0)
        ),
        total_paid: round2(rows.reduce((s, r) => s + r.paid, 0)),
        due: round2(open.rows.reduce((s, r) => s + Number(r.balance), 0)),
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
// GET /api/purchases/payables?search=    (who we have to pay, with aging)
// ---------------------------------------------------------
// Find suppliers with unpaid bills and return due amounts by age and overdue status.
export async function getPayables(req, res) {
  try {
    const search = req.query.search || null;

    const r = await pool.query(
      `SELECT s.id, s.name, s.phone,
              COUNT(*)::int AS open_bills,
              SUM(p.total - p.amount_paid) AS due,
              to_char(MIN(p.purchase_date), 'YYYY-MM-DD') AS oldest,
              COALESCE(SUM(p.total - p.amount_paid)
                FILTER (WHERE CURRENT_DATE - p.purchase_date <= 30), 0) AS age_0_30,
              COALESCE(SUM(p.total - p.amount_paid)
                FILTER (WHERE CURRENT_DATE - p.purchase_date BETWEEN 31 AND 60), 0) AS age_31_60,
              COALESCE(SUM(p.total - p.amount_paid)
                FILTER (WHERE CURRENT_DATE - p.purchase_date > 60), 0) AS age_60_plus,
              COALESCE(SUM(p.total - p.amount_paid)
                FILTER (WHERE p.due_date < CURRENT_DATE), 0) AS overdue
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.status IN ('unpaid', 'partial')
         AND ($1::text IS NULL OR s.name ILIKE '%' || $1 || '%')
       GROUP BY s.id
       ORDER BY due DESC`,
      [search]
    );

    const rows = r.rows.map((x) => ({
      ...x,
      due: round2(x.due),
      age_0_30: round2(x.age_0_30),
      age_31_60: round2(x.age_31_60),
      age_60_plus: round2(x.age_60_plus),
      overdue: round2(x.overdue),
    }));
    const sum = (k) => round2(rows.reduce((s, x) => s + x[k], 0));

    res.json({
      rows,
      totals: {
        due: sum('due'),
        age_0_30: sum('age_0_30'),
        age_31_60: sum('age_31_60'),
        age_60_plus: sum('age_60_plus'),
        overdue: sum('overdue'),
      },
    });
  } catch (err) {
    handleError(res, err);
  }
}