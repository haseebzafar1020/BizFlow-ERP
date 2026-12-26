// This file calculates the dashboard and profit report figures.
// Dashboard routes return period totals, balances, stock values, and trends.
import pool from '../db/index.js';
import { round2, isDate, handleError, HttpError } from '../utils/common.js';

// Show a product in "low stock" when the total quantity is this or less
const LOW_STOCK = 5;

// ---------------------------------------------------------
// Numbers for one period (from..to, both included).
//
//   sales          invoices.total (after discount and returns), cancelled bills left out
//   cogs           cost of the items that were really sold (returned items are removed)
//   gross_profit   sales - cogs
//   expenses       active expenses in the period
//   net_profit     gross_profit - expenses
//
//   received       money taken from customers (refunds are negative, so already deducted)
//   paid_suppliers money given to suppliers (refunds from suppliers already deducted)
//   net_cash       received - paid_suppliers - expenses
// ---------------------------------------------------------
async function periodStats(from, to) {
  const p = [from, to];

  // Opening balances are old dues, not sales, so they are left out of sales and profit
  // but still count in balances.
  const sales = await pool.query(
    `SELECT COALESCE(SUM(total), 0) AS sales,
            COUNT(*) FILTER (WHERE total > 0)::int AS bills
     FROM invoices
     WHERE status <> 'cancelled' AND NOT is_opening
       AND created_at::date BETWEEN $1::date AND $2::date`,
    p
  );

  const cogs = await pool.query(
    `SELECT COALESCE(SUM(ii.cost_price * (ii.quantity - COALESCE(r.q, 0))), 0) AS cogs
     FROM invoice_items ii
     JOIN invoices i ON i.id = ii.invoice_id
     LEFT JOIN (
       SELECT invoice_item_id, SUM(quantity) AS q
       FROM sales_return_items
       GROUP BY invoice_item_id
     ) r ON r.invoice_item_id = ii.id
     WHERE i.status <> 'cancelled' AND NOT i.is_opening
       AND i.created_at::date BETWEEN $1::date AND $2::date`,
    p
  );

  const exp = await pool.query(
    `SELECT COALESCE(SUM(amount), 0) AS expenses
     FROM expenses
     WHERE status = 'active' AND expense_date BETWEEN $1::date AND $2::date`,
    p
  );

  const rec = await pool.query(
    `SELECT COALESCE(SUM(amount), 0) AS received
     FROM payments
     WHERE created_at::date BETWEEN $1::date AND $2::date`,
    p
  );

  const paid = await pool.query(
    `SELECT COALESCE(SUM(amount), 0) AS paid
     FROM supplier_payments
     WHERE created_at::date BETWEEN $1::date AND $2::date`,
    p
  );

  const pur = await pool.query(
    `SELECT COALESCE(SUM(total), 0) AS purchases
     FROM purchases
     WHERE kind = 'purchase' AND status <> 'cancelled' AND NOT is_opening
       AND purchase_date BETWEEN $1::date AND $2::date`,
    p
  );

  // Profit measures sold goods; cash measures money in and out during the period.
  const s = round2(sales.rows[0].sales);
  const c = round2(cogs.rows[0].cogs);
  const e = round2(exp.rows[0].expenses);
  const received = round2(rec.rows[0].received);
  const paidSuppliers = round2(paid.rows[0].paid);
  const gross = round2(s - c);

  return {
    from,
    to,
    sales: s,
    bills: sales.rows[0].bills,
    cogs: c,
    gross_profit: gross,
    margin_percent: s > 0 ? round2((gross / s) * 100) : 0,
    expenses: e,
    net_profit: round2(gross - e),
    purchases: round2(pur.rows[0].purchases),
    received,
    paid_suppliers: paidSuppliers,
    net_cash: round2(received - paidSuppliers - e),
  };
}

// ---------------------------------------------------------
// GET /api/dashboard
// Today, this month, who owes what, stock value, low stock, last 14 days
// ---------------------------------------------------------
// Return today's and month's figures plus current balances, stock, and sales trend.
export async function getDashboard(req, res) {
  try {
    const d = await pool.query(
      `SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today,
              to_char(date_trunc('month', CURRENT_DATE), 'YYYY-MM-DD') AS month_start`
    );
    const { today, month_start } = d.rows[0];

    const [todayStats, monthStats] = await Promise.all([
      periodStats(today, today),
      periodStats(month_start, today),
    ]);

    const rec = await pool.query(
      `SELECT COALESCE(SUM(total - amount_paid), 0) AS due,
              COALESCE(SUM(total - amount_paid) FILTER (WHERE due_date < CURRENT_DATE), 0) AS overdue,
              COUNT(DISTINCT customer_id)::int AS people
       FROM invoices WHERE status IN ('unpaid', 'partial')`
    );

    const pay = await pool.query(
      `SELECT COALESCE(SUM(total - amount_paid), 0) AS due,
              COALESCE(SUM(total - amount_paid) FILTER (WHERE due_date < CURRENT_DATE), 0) AS overdue,
              COUNT(DISTINCT supplier_id)::int AS people
       FROM purchases WHERE status IN ('unpaid', 'partial')`
    );

    const stock = await pool.query(
      `SELECT COALESCE(SUM(s.quantity * p.cost_price), 0) AS at_cost,
              COALESCE(SUM(s.quantity * p.selling_price), 0) AS at_selling,
              COALESCE(SUM(s.quantity), 0)::int AS pieces
       FROM stock s
       JOIN products p ON p.id = s.product_id
       WHERE p.is_active = true`
    );

    const low = await pool.query(
      `SELECT p.id, p.name, p.sku, COALESCE(SUM(s.quantity), 0)::int AS quantity
       FROM products p
       LEFT JOIN stock s ON s.product_id = p.id
       WHERE p.is_active = true
       GROUP BY p.id
       HAVING COALESCE(SUM(s.quantity), 0) <= $1
       ORDER BY quantity, p.name
       LIMIT 10`,
      [LOW_STOCK]
    );

    const trend = await pool.query(
      `WITH d AS (
         SELECT generate_series(CURRENT_DATE - 13, CURRENT_DATE, '1 day')::date AS day
       )
       SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
              COALESCE((SELECT SUM(total) FROM invoices
                        WHERE status <> 'cancelled' AND NOT is_opening
                          AND created_at::date = d.day), 0) AS sales,
              COALESCE((SELECT SUM(amount) FROM expenses
                        WHERE status = 'active' AND expense_date = d.day), 0) AS expenses
       FROM d
       ORDER BY d.day`
    );

    res.json({
      today: todayStats,
      month: monthStats,
      receivable: {
        due: round2(rec.rows[0].due),
        overdue: round2(rec.rows[0].overdue),
        people: rec.rows[0].people,
      },
      payable: {
        due: round2(pay.rows[0].due),
        overdue: round2(pay.rows[0].overdue),
        people: pay.rows[0].people,
      },
      stock: {
        at_cost: round2(stock.rows[0].at_cost),
        at_selling: round2(stock.rows[0].at_selling),
        pieces: stock.rows[0].pieces,
      },
      low_stock_limit: LOW_STOCK,
      low_stock: low.rows,
      trend: trend.rows.map((x) => ({
        date: x.date,
        sales: round2(x.sales),
        expenses: round2(x.expenses),
      })),
    });
  } catch (err) {
    handleError(res, err);
  }
}

// ---------------------------------------------------------
// GET /api/dashboard/profit?from=&to=     (default: this month)
// Profit and loss for any date range, expenses by category, best products
// ---------------------------------------------------------
// Read optional from/to dates and return profit, cash, categories, and top products.
export async function getProfit(req, res) {
  try {
    const d = await pool.query(
      `SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today,
              to_char(date_trunc('month', CURRENT_DATE), 'YYYY-MM-DD') AS month_start`
    );
    const from = isDate(req.query.from) ? req.query.from : d.rows[0].month_start;
    const to = isDate(req.query.to) ? req.query.to : d.rows[0].today;
    if (from > to) throw new HttpError(400, 'From date should not be after To date');

    const stats = await periodStats(from, to);

    const cats = await pool.query(
      `SELECT category, SUM(amount) AS total, COUNT(*)::int AS count
       FROM expenses
       WHERE status = 'active' AND expense_date BETWEEN $1::date AND $2::date
       GROUP BY category
       ORDER BY total DESC`,
      [from, to]
    );

    // Best products: pieces sold (returns removed), sales and profit.
    // The bill discount is shared between the items.
    const top = await pool.query(
      `SELECT p.id, p.name, p.sku,
              SUM(ii.quantity - COALESCE(r.q, 0))::int AS qty,
              SUM((ii.quantity - COALESCE(r.q, 0)) * ii.unit_price
                  * CASE WHEN i.subtotal > 0 THEN (i.subtotal - i.discount) / i.subtotal ELSE 1 END
                 ) AS sales,
              SUM((ii.quantity - COALESCE(r.q, 0)) * (
                    ii.unit_price
                    * CASE WHEN i.subtotal > 0 THEN (i.subtotal - i.discount) / i.subtotal ELSE 1 END
                    - ii.cost_price)
                 ) AS profit
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       JOIN products p ON p.id = ii.product_id
       LEFT JOIN (
         SELECT invoice_item_id, SUM(quantity) AS q
         FROM sales_return_items
         GROUP BY invoice_item_id
       ) r ON r.invoice_item_id = ii.id
       WHERE i.status <> 'cancelled' AND NOT i.is_opening
         AND i.created_at::date BETWEEN $1::date AND $2::date
       GROUP BY p.id
       HAVING SUM(ii.quantity - COALESCE(r.q, 0)) > 0
       ORDER BY profit DESC
       LIMIT 10`,
      [from, to]
    );

    res.json({
      ...stats,
      expenses_by_category: cats.rows.map((x) => ({
        category: x.category,
        total: round2(x.total),
        count: x.count,
      })),
      top_products: top.rows.map((x) => ({
        id: x.id,
        name: x.name,
        sku: x.sku,
        qty: x.qty,
        sales: round2(x.sales),
        profit: round2(x.profit),
      })),
    });
  } catch (err) {
    handleError(res, err);
  }
}
