// This file manages suppliers, balances owed, and supplier history.
// Supplier routes call these handlers and return their results as JSON.
import pool from '../db/index.js';
import {
  HttpError,
  handleError,
  isDate,
  isPositiveMoneyAmount,
  round2,
} from '../utils/common.js';

const DUE_SQL = `COALESCE((SELECT SUM(p.total - p.amount_paid)
                           FROM purchases p
                           WHERE p.supplier_id = s.id AND p.status IN ('unpaid', 'partial')), 0)`;

// GET /api/suppliers?search=
// Find active suppliers by optional name or phone text and include each open balance.
export async function getSuppliers(req, res) {
  try {
    const search = req.query.search || null;
    const r = await pool.query(
      `SELECT s.*, ${DUE_SQL} AS due
       FROM suppliers s
       WHERE s.is_active = true
         AND ($1::text IS NULL OR s.name ILIKE '%' || $1 || '%' OR s.phone ILIKE '%' || $1 || '%')
       ORDER BY s.name`,
      [search]
    );
    res.json(r.rows.map((x) => ({ ...x, due: Number(x.due) })));
  } catch (err) {
    handleError(res, err);
  }
}

// GET /api/suppliers/:id
// Read the supplier id from the URL and return that supplier with its unpaid balance.
export async function getSupplier(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const r = await pool.query(
      `SELECT s.*, ${DUE_SQL} AS due FROM suppliers s WHERE s.id = $1`,
      [id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json({ ...r.rows[0], due: Number(r.rows[0].due) });
  } catch (err) {
    handleError(res, err);
  }
}

// POST /api/suppliers
// body: name, phone, email, address, opening_balance (money we already owe him)
// Save the supplier and, when needed, one opening purchase with no stock items.
// Return the supplier and starting amount owed.
export async function createSupplier(req, res) {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim() || null;
  const email = String(req.body.email || '').trim() || null;
  const address = String(req.body.address || '').trim() || null;
  const rawOpening = req.body.opening_balance;
  const numericOpening = Number(rawOpening || 0);
  const opening = round2(numericOpening);

  if (!name) return res.status(400).json({ error: 'name is required' });
  if (
    !Number.isFinite(numericOpening) ||
    numericOpening < 0 ||
    (numericOpening > 0 && !isPositiveMoneyAmount(rawOpening))
  ) {
    return res
      .status(400)
      .json({ error: 'opening_balance must be 0 or more with at most 2 decimal places' });
  }

  const client = await pool.connect();
  try {
    // Keep the supplier and its opening amount together in one transaction.
    await client.query('BEGIN');

    const s = await client.query(
      `INSERT INTO suppliers (name, phone, email, address, opening_balance)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name, phone, email, address, opening]
    );
    const supplier = s.rows[0];

    // Old dues become one special "opening" purchase (no items, no stock)
    if (opening > 0) {
      const number = await client.query(
        `SELECT 'OBP-' || LPAD(nextval('purchase_opening_no_seq')::text, 6, '0') AS purchase_no`
      );
      await client.query(
        `INSERT INTO purchases
           (purchase_no, kind, is_opening, supplier_id, subtotal, total, amount_paid, status, note)
         VALUES ($1, 'opening', true, $2, $3, $3, 0, 'unpaid', 'Opening balance')`,
        [number.rows[0].purchase_no, supplier.id, opening]
      );
    }

    // COMMIT saves the supplier and opening amount as one business action.
    await client.query('COMMIT');
    res.status(201).json({ ...supplier, due: opening });
  } catch (err) {
    // Do not leave a supplier without its opening amount if an insert fails.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// Add a dated opening purchase for a balance the shop already owes.
// The URL supplies the supplier id; the body supplies amount, date, and note.
// Return the new opening row, which has no items and does not add stock.
export async function createSupplierOpeningBalance(req, res) {
  const rawAmount = req.body?.amount;
  const rawDate = req.body?.as_of_date;
  const note = String(req.body?.note || '').trim() || null;
  if (!isPositiveMoneyAmount(rawAmount)) {
    return res.status(400).json({ error: 'amount must be above 0 with at most 2 decimal places' });
  }
  if (rawDate != null && rawDate !== '' && !isDate(rawDate)) {
    return res.status(400).json({ error: 'as_of_date must be a valid YYYY-MM-DD date' });
  }

  const amount = round2(Number(rawAmount));
  const client = await pool.connect();
  try {
    // Lock the supplier while validating and writing this opening row.
    await client.query('BEGIN');

    const supplier = await client.query(
      'SELECT id FROM suppliers WHERE id = $1 AND is_active = true FOR UPDATE',
      [req.params.id]
    );
    if (supplier.rowCount === 0) throw new HttpError(404, 'Supplier not found');

    const todayResult = await client.query('SELECT CURRENT_DATE::text AS today');
    const asOfDate = rawDate || todayResult.rows[0].today;
    if (asOfDate > todayResult.rows[0].today) {
      throw new HttpError(400, 'as_of_date cannot be in the future');
    }

    // Tag this row as opening so normal purchase totals can exclude it.
    const number = await client.query(
      `SELECT 'OBP-' || LPAD(nextval('purchase_opening_no_seq')::text, 6, '0') AS purchase_no`
    );
    const purchase = await client.query(
      `INSERT INTO purchases
         (purchase_no, kind, is_opening, supplier_id, purchase_date, subtotal, discount,
          total, amount_paid, status, note, created_at)
       VALUES ($1, 'opening', true, $2, $3::date, $4, 0, $4, 0, 'unpaid', $5, $3::date::timestamp)
       RETURNING *`,
      [number.rows[0].purchase_no, req.params.id, asOfDate, amount, note]
    );

    // COMMIT makes the dated opening row permanent after validation succeeds.
    await client.query('COMMIT');
    res.status(201).json(purchase.rows[0]);
  } catch (err) {
    // Roll back the opening row if validation or insertion fails.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// PUT /api/suppliers/:id  (opening balance is not changed here)
// Read the supplier id and new contact details; return the updated supplier.
export async function updateSupplier(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'name is required' });

    const r = await pool.query(
      `UPDATE suppliers
       SET name = $1, phone = $2, email = $3, address = $4, updated_at = NOW()
       WHERE id = $5 AND is_active = true
       RETURNING *`,
      [
        name,
        String(req.body.phone || '').trim() || null,
        String(req.body.email || '').trim() || null,
        String(req.body.address || '').trim() || null,
        id,
      ]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json(r.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
}

// DELETE /api/suppliers/:id  (soft delete, blocked while we still owe him)
// Read the supplier id and hide the row only after all open bills are paid.
export async function deleteSupplier(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const due = await pool.query(
      `SELECT COALESCE(SUM(total - amount_paid), 0) AS due
       FROM purchases WHERE supplier_id = $1 AND status IN ('unpaid', 'partial')`,
      [id]
    );
    if (Number(due.rows[0].due) > 0) {
      throw new HttpError(409, 'This supplier still has an unpaid balance');
    }

    const r = await pool.query(
      `UPDATE suppliers SET is_active = false, updated_at = NOW()
       WHERE id = $1 AND is_active = true RETURNING id`,
      [id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: 'Supplier not found' });
    res.json({ message: 'Supplier deleted' });
  } catch (err) {
    handleError(res, err);
  }
}