import pool from '../db/index.js';
import { handleError } from '../utils/common.js';

// GET /api/customers?search=ali
export const getCustomers = async (req, res) => {
  try {
    const search = req.query.search ? req.query.search.trim() : null;
    const result = await pool.query(
      `SELECT * FROM customers
       WHERE is_active = true
         AND ($1::text IS NULL OR name ILIKE '%' || $1 || '%' OR phone ILIKE '%' || $1 || '%')
       ORDER BY name`,
      [search]
    );
    res.json(result.rows);
  } catch (err) {
    handleError(res, err);
  }
};

// GET /api/customers/:id
export const getCustomerById = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM customers WHERE id = $1 AND is_active = true',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
};

// POST /api/customers
export const createCustomer = async (req, res) => {
  try {
    const { name, phone, email, address } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }
    const result = await pool.query(
      `INSERT INTO customers (name, phone, email, address)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [name.trim(), phone || null, email || null, address || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
};

// PUT /api/customers/:id
export const updateCustomer = async (req, res) => {
  try {
    const { name, phone, email, address } = req.body || {};
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }
    const result = await pool.query(
      `UPDATE customers
       SET name = $1, phone = $2, email = $3, address = $4, updated_at = NOW()
       WHERE id = $5 AND is_active = true
       RETURNING *`,
      [name.trim(), phone || null, email || null, address || null, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
};

// DELETE /api/customers/:id  (soft delete)
export const deleteCustomer = async (req, res) => {
  try {
    const found = await pool.query(
      'SELECT name, is_walkin FROM customers WHERE id = $1 AND is_active = true',
      [req.params.id]
    );
    if (found.rows.length === 0) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    if (found.rows[0].is_walkin) {
      return res.status(409).json({ error: 'Walk-in Customer cannot be deleted' });
    }

    const openBills = await pool.query(
      `SELECT 1 FROM invoices
       WHERE customer_id = $1 AND status IN ('unpaid', 'partial')
       LIMIT 1`,
      [req.params.id]
    );
    if (openBills.rowCount > 0) {
      return res.status(409).json({
        error: 'This customer has unpaid bills. Receive the payment first.',
      });
    }

    await pool.query(
      'UPDATE customers SET is_active = false, updated_at = NOW() WHERE id = $1',
      [req.params.id]
    );
    res.json({ message: 'Customer deleted' });
  } catch (err) {
    handleError(res, err);
  }
};