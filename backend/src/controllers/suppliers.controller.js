import pool from '../db/index.js';
import { HttpError, round2, handleError } from '../utils/common.js';

const DUE_SQL = `COALESCE((SELECT SUM(p.total - p.amount_paid)
                           FROM purchases p
                           WHERE p.supplier_id = s.id AND p.status IN ('unpaid', 'partial')), 0)`;

// GET /api/suppliers?search=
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
export async function createSupplier(req, res) {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim() || null;
  const email = String(req.body.email || '').trim() || null;
  const address = String(req.body.address || '').trim() || null;
  const opening = round2(Number(req.body.opening_balance || 0));

  if (!name) return res.status(400).json({ error: 'name is required' });
  if (Number.isNaN(opening) || opening < 0) {
    return res.status(400).json({ error: 'opening_balance must be 0 or more' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const s = await client.query(
      `INSERT INTO suppliers (name, phone, email, address, opening_balance)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name, phone, email, address, opening]
    );
    const supplier = s.rows[0];

    // Old dues become one special "opening" purchase (no items, no stock)
    if (opening > 0) {
      await client.query(
        `INSERT INTO purchases
           (kind, supplier_id, subtotal, total, amount_paid, status, note)
         VALUES ('opening', $1, $2, $2, 0, 'unpaid', 'Opening balance')`,
        [supplier.id, opening]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ ...supplier, due: opening });
  } catch (err) {
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
}

// PUT /api/suppliers/:id  (opening balance is not changed here)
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