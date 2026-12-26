// This file builds daily sales and customer receivable reports.
// Report routes call these handlers; both return calculated JSON totals.
import pool from '../db/index.js';
import { handleError } from '../utils/common.js';

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

// ---------------------------------------------------------
// GET /api/reports/daily?date=YYYY-MM-DD
// ---------------------------------------------------------
// Use the requested date or today, then return sales, returns, and cash totals.
export async function getDailyReport(req, res) {
  try {
    const d = isDate(req.query.date)
      ? req.query.date
      : (await pool.query('SELECT CURRENT_DATE::text AS d')).rows[0].d;

    // Opening balances are old dues, not sales, so they are left out of sales and profit
    // but still count in balances.
    const [bills, cancelled, returns, methods, oldDue] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) FILTER (WHERE status <> 'cancelled')::int AS bills,
                COALESCE(SUM(total + returned_amount) FILTER (
                  WHERE status <> 'cancelled' AND NOT is_opening
                ), 0) AS sale,
                COALESCE(SUM(discount) FILTER (
                  WHERE status <> 'cancelled' AND NOT is_opening
                ), 0) AS discount,
                COALESCE(SUM(total - amount_paid) FILTER (
                  WHERE status IN ('unpaid','partial') AND NOT is_opening
                ), 0) AS credit_open
         FROM invoices
         WHERE created_at::date = $1::date AND NOT is_opening`,
        [d]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS n FROM invoices
         WHERE status = 'cancelled' AND NOT is_opening
           AND updated_at::date = $1::date`,
        [d]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS n, COALESCE(SUM(total), 0) AS v
         FROM sales_returns WHERE created_at::date = $1::date`,
        [d]
      ),
      pool.query(
        `SELECT method,
                COALESCE(SUM(amount) FILTER (WHERE amount > 0), 0) AS received,
                COALESCE(-SUM(amount) FILTER (WHERE amount < 0), 0) AS refunded
         FROM payments
         WHERE created_at::date = $1::date
         GROUP BY method
         ORDER BY method`,
        [d]
      ),
      pool.query(
        `SELECT COALESCE(SUM(p.amount), 0) AS v
         FROM payments p
         JOIN invoices i ON i.id = p.invoice_id
         WHERE p.created_at::date = $1::date
           AND i.created_at::date < $1::date
           AND p.amount > 0`,
        [d]
      ),
    ]);

    const b = bills.rows[0];
    // Refund rows are negative payments, so show received and refunded separately.
    const sale = round2(b.sale);
    const returnsValue = round2(returns.rows[0].v);

    const collections = methods.rows.map((m) => ({
      method: m.method,
      received: round2(m.received),
      refunded: round2(m.refunded),
      net: round2(Number(m.received) - Number(m.refunded)),
    }));
    const received = round2(collections.reduce((s, m) => s + m.received, 0));
    const refunded = round2(collections.reduce((s, m) => s + m.refunded, 0));

    res.json({
      date: d,
      sale: {
        bills: b.bills,
        sale,
        discount: round2(b.discount),
        returns_count: returns.rows[0].n,
        returns_value: returnsValue,
        net_sale: round2(sale - returnsValue),
        cancelled: cancelled.rows[0].n,
      },
      collections,
      totals: { received, refunded, net: round2(received - refunded) },
      old_due_received: round2(oldDue.rows[0].v),
      credit_today: round2(b.credit_open),
    });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// GET /api/reports/receivables?search=
// ---------------------------------------------------------
// Group unpaid customer bills and return due amounts by age and overdue status.
export async function getReceivables(req, res) {
  try {
    const search = req.query.search || null;

    const r = await pool.query(
      `SELECT c.id, c.name, c.phone,
              COUNT(*)::int AS open_bills,
              SUM(i.total - i.amount_paid) AS due,
              MIN(i.created_at) AS oldest,
              COALESCE(SUM(i.total - i.amount_paid)
                FILTER (WHERE CURRENT_DATE - i.created_at::date <= 30), 0) AS age_0_30,
              COALESCE(SUM(i.total - i.amount_paid)
                FILTER (WHERE CURRENT_DATE - i.created_at::date BETWEEN 31 AND 60), 0) AS age_31_60,
              COALESCE(SUM(i.total - i.amount_paid)
                FILTER (WHERE CURRENT_DATE - i.created_at::date > 60), 0) AS age_60_plus,
              COALESCE(SUM(i.total - i.amount_paid)
                FILTER (WHERE i.due_date < CURRENT_DATE), 0) AS overdue
       FROM invoices i
       JOIN customers c ON c.id = i.customer_id
       WHERE i.status IN ('unpaid', 'partial')
         AND ($1::text IS NULL OR c.name ILIKE '%' || $1 || '%')
       GROUP BY c.id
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