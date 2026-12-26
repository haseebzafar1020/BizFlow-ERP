// This file manages dated shop expenses and their categories.
// Expense routes call these handlers; cancelled expenses stay out of totals.
import pool from '../db/index.js';
import { HttpError, round2, pickMethod, isDate, handleError } from '../utils/common.js';

const DEFAULT_CATEGORIES = [
  'Rent',
  'Electricity',
  'Salary',
  'Tea and food',
  'Transport',
  'Repair',
  'Internet and phone',
  'Other',
];

function readBody(body) {
  const category = String(body.category || '').trim().slice(0, 60);
  const amount = round2(Number(body.amount));
  const note = String(body.note || '').trim() || null;
  const method = pickMethod(body.method);
  const date = isDate(body.expense_date) ? body.expense_date : null;

  if (!category) throw new HttpError(400, 'category is required');
  if (Number.isNaN(amount) || amount <= 0) {
    throw new HttpError(400, 'amount must be above 0');
  }
  return { category, amount, note, method, date };
}

// ---------------------------------------------------------
// GET /api/expenses?from=&to=&category=&search=
// Cancelled rows are listed too, but they are not counted in the totals.
// ---------------------------------------------------------
// Apply optional filters and return rows, active totals, and totals by category.
export async function getExpenses(req, res) {
  try {
    const params = [
      isDate(req.query.from) ? req.query.from : null,
      isDate(req.query.to) ? req.query.to : null,
      req.query.category || null,
      req.query.search || null,
    ];

    const where = `
      WHERE ($1::date IS NULL OR e.expense_date >= $1::date)
        AND ($2::date IS NULL OR e.expense_date <= $2::date)
        AND ($3::text IS NULL OR LOWER(e.category) = LOWER($3))
        AND ($4::text IS NULL OR e.category ILIKE '%' || $4 || '%' OR e.note ILIKE '%' || $4 || '%')`;

    const rows = await pool.query(
      `SELECT e.*, to_char(e.expense_date, 'YYYY-MM-DD') AS expense_date
       FROM expenses e
       ${where}
       ORDER BY e.expense_date DESC, e.id DESC
       LIMIT 500`,
      params
    );

    const byCat = await pool.query(
      `SELECT e.category, SUM(e.amount) AS total, COUNT(*)::int AS count
       FROM expenses e
       ${where} AND e.status = 'active'
       GROUP BY e.category
       ORDER BY total DESC`,
      params
    );

    const by_category = byCat.rows.map((x) => ({
      category: x.category,
      total: round2(x.total),
      count: x.count,
    }));

    res.json({
      rows: rows.rows,
      total: round2(by_category.reduce((s, x) => s + x.total, 0)),
      by_category,
    });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// GET /api/expenses/categories   (defaults + the ones already used)
// ---------------------------------------------------------
// Return common expense categories plus categories already in the database.
export async function getExpenseCategories(req, res) {
  try {
    const r = await pool.query(
      `SELECT category FROM expenses
       GROUP BY category
       ORDER BY COUNT(*) DESC, category`
    );
    const used = r.rows.map((x) => x.category);
    const lower = new Set(used.map((c) => c.toLowerCase()));
    const merged = [...used, ...DEFAULT_CATEGORIES.filter((c) => !lower.has(c.toLowerCase()))];
    res.json(merged);
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// POST /api/expenses   body: expense_date, category, amount, method, note
// ---------------------------------------------------------
// Read expense details from the body and return the saved expense.
export async function createExpense(req, res) {
  try {
    const b = readBody(req.body);
    const r = await pool.query(
      `INSERT INTO expenses (expense_date, category, amount, method, note)
       VALUES (COALESCE($1::date, CURRENT_DATE), $2, $3, $4, $5)
       RETURNING *, to_char(expense_date, 'YYYY-MM-DD') AS expense_date`,
      [b.date, b.category, b.amount, b.method, b.note]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// PUT /api/expenses/:id   (only an active expense can be edited)
// ---------------------------------------------------------
// Read the id from the URL and new expense details from the body.
// Return the updated expense, or 404 when it is missing or cancelled.
export async function updateExpense(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const b = readBody(req.body);
    const r = await pool.query(
      `UPDATE expenses
       SET expense_date = COALESCE($1::date, expense_date),
           category = $2, amount = $3, method = $4, note = $5, updated_at = NOW()
       WHERE id = $6 AND status = 'active'
       RETURNING *, to_char(expense_date, 'YYYY-MM-DD') AS expense_date`,
      [b.date, b.category, b.amount, b.method, b.note, id]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ error: 'Expense not found or already cancelled' });
    }
    res.json(r.rows[0]);
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// POST /api/expenses/:id/cancel
// ---------------------------------------------------------
// Read the expense id from the URL and mark an active expense cancelled.
// Return a confirmation; cancelled rows are not included in totals.
export async function cancelExpense(req, res) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });

    const r = await pool.query(
      `UPDATE expenses SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1 AND status = 'active' RETURNING id`,
      [id]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ error: 'Expense not found or already cancelled' });
    }
    res.json({ message: 'Expense cancelled' });
  } catch (err) {
    handleError(res, err);
  }
}
