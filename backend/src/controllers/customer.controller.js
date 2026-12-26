// This file handles customer records, balances, and customer deletion.
// Customer routes call these functions and return their results as JSON.
import pool from '../db/index.js';
import {
  HttpError,
  handleError,
  isDate,
  isPositiveMoneyAmount,
  round2,
} from '../utils/common.js';

// GET /api/customers?search=ali
// Use the optional search text to find active customers by name or phone.
// Return the matching customer rows as JSON.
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
// Read the customer id from the URL and return one active customer or 404.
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
// Read contact details from the body and return the newly saved customer.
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

// Add an old amount the customer owes as a dated, unpaid opening invoice.
// The URL supplies the customer id; the body supplies amount, date, and note.
// Return the opening invoice; the transaction keeps the row complete or absent.
export const createCustomerOpeningBalance = async (req, res) => {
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
    // Keep the customer check and opening invoice insert in one transaction.
    await client.query('BEGIN');

    // Prevent a concurrent change while checking this customer's eligibility.
    const customer = await client.query(
      'SELECT id, is_walkin FROM customers WHERE id = $1 AND is_active = true FOR UPDATE',
      [req.params.id]
    );
    if (customer.rowCount === 0) throw new HttpError(404, 'Customer not found');
    if (customer.rows[0].is_walkin) {
      throw new HttpError(409, 'Opening balance cannot be added to the walk-in customer');
    }

    const todayResult = await client.query('SELECT CURRENT_DATE::text AS today');
    const asOfDate = rawDate || todayResult.rows[0].today;
    if (asOfDate > todayResult.rows[0].today) {
      throw new HttpError(400, 'as_of_date cannot be in the future');
    }

    // Opening balances need a real active warehouse to satisfy the invoice record.
    const warehouse = await client.query(
      'SELECT id FROM warehouses WHERE is_active = true ORDER BY id LIMIT 1'
    );
    if (warehouse.rowCount === 0) {
      throw new HttpError(409, 'An active warehouse is required to add an opening balance');
    }

    // Mark this invoice as an opening row so sales reports can leave it out.
    const number = await client.query(
      `SELECT 'OB-' || LPAD(nextval('invoice_opening_no_seq')::text, 6, '0') AS invoice_no`
    );
    const invoice = await client.query(
      `INSERT INTO invoices
         (invoice_no, customer_id, warehouse_id, subtotal, discount, total, amount_paid,
          status, due_date, note, created_at, is_opening)
       VALUES ($1, $2, $3, $4, 0, $4, 0, 'unpaid', NULL, $5, $6::date::timestamp, true)
       RETURNING *`,
      [number.rows[0].invoice_no, req.params.id, warehouse.rows[0].id, amount, note, asOfDate]
    );

    // COMMIT makes the opening invoice permanent after all checks pass.
    await client.query('COMMIT');
    res.status(201).json(invoice.rows[0]);
  } catch (err) {
    // ROLLBACK removes all work if any check or insert fails.
    await client.query('ROLLBACK');
    handleError(res, err);
  } finally {
    client.release();
  }
};

// PUT /api/customers/:id
// Read the id from the URL and contact details from the body.
// Return the updated active customer or 404.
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
// Hide a customer instead of removing history; unpaid bills block deletion.
// Read the id from the URL and return a confirmation or a conflict.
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