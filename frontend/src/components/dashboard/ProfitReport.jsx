// This component shows profit, cash movement, best products, and expenses by category.
// It calls /api/dashboard/profit; `from`, `to`, `data`, and `error` drive the report.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { money } from '../../utils/money';
import { ymd } from '../../utils/dates';

const firstOfMonth = (d) => ymd(new Date(d.getFullYear(), d.getMonth(), 1));
const lastOfMonth = (d) => ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));

// Load and display profit and loss for any date range.
export default function ProfitReport() {
  const now = new Date();
  const [from, setFrom] = useState(firstOfMonth(now));
  const [to, setTo] = useState(ymd(now));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // GET /dashboard/profit recalculates the report for the chosen dates.
  const load = async () => {
    if (!from || !to) return;
    if (from > to) {
      setError('From date should not be after To date');
      return;
    }
    try {
      const res = await api.get('/dashboard/profit', { params: { from, to } });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load the profit report');
    }
  };

  useEffect(() => {
    load();
  }, [from, to]);

  // Set a quick date range; the date effect reloads the report after this change.
  const preset = (a, b) => {
    setFrom(a);
    setTo(b);
  };

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);

  return (
    <div className="profit-report">
      <div className="page-header">
        <h3>Profit report</h3>
      </div>

      <div className="filters no-print">
        <button className="secondary" onClick={() => preset(ymd(today), ymd(today))}>
          Today
        </button>
        <button className="secondary" onClick={() => preset(ymd(yesterday), ymd(yesterday))}>
          Yesterday
        </button>
        <button className="secondary" onClick={() => preset(firstOfMonth(today), ymd(today))}>
          This month
        </button>
        <button
          className="secondary"
          onClick={() => preset(firstOfMonth(lastMonth), lastOfMonth(lastMonth))}
        >
          Last month
        </button>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>

      {error && <p className="error-text">{error}</p>}

      {data && (
        <>
          <p className="muted">
            {data.from} to {data.to}
          </p>

          <div className="two-col">
            <div className="bill-summary wide-summary">
              <div className="bs-row">
                <span>Sales ({data.bills} bills)</span>
                <span>{money(data.sales)}</span>
              </div>
              <div className="bs-row bs-sub">
                <span>Cost of items sold</span>
                <span>- {money(data.cogs)}</span>
              </div>
              <div className="bs-row bs-total">
                <span>Gross profit ({data.margin_percent}%)</span>
                <span>{money(data.gross_profit)}</span>
              </div>
              <div className="bs-row bs-sub">
                <span>Expenses</span>
                <span>- {money(data.expenses)}</span>
              </div>
              <div className="bs-divider" />
              <div className={`bs-row bs-due ${data.net_profit < 0 ? 'loss' : 'profit'}`}>
                <span>{data.net_profit < 0 ? 'Net loss' : 'Net profit'}</span>
                <span>{money(data.net_profit)}</span>
              </div>
            </div>

            <div className="bill-summary wide-summary">
              <div className="bs-row">
                <span>Money received from customers</span>
                <span>{money(data.received)}</span>
              </div>
              <div className="bs-row bs-sub">
                <span>Paid to suppliers</span>
                <span>- {money(data.paid_suppliers)}</span>
              </div>
              <div className="bs-row bs-sub">
                <span>Expenses paid</span>
                <span>- {money(data.expenses)}</span>
              </div>
              <div className="bs-divider" />
              <div className={`bs-row bs-due ${data.net_cash < 0 ? 'loss' : 'profit'}`}>
                <span>Money in hand changed by</span>
                <span>{money(data.net_cash)}</span>
              </div>
              <p className="muted small-text">
                Goods bought in this period: {money(data.purchases)}
              </p>
            </div>
          </div>

          <div className="two-col">
            <div>
              <h3 className="section-title">Best products</h3>
              <p className="section-hint">Products with the most profit in this date range.</p>
              {data.top_products.length === 0 ? (
                <p className="muted">No sales in this period</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th className="num">Sold</th>
                      <th className="num">Sales</th>
                      <th className="num">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top_products.map((p) => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td className="num">{p.qty}</td>
                        <td className="num">{money(p.sales)}</td>
                        <td className="num">{money(p.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div>
              <h4>Expenses by category</h4>
              {data.expenses_by_category.length === 0 ? (
                <p className="muted">No expenses in this period</p>
              ) : (
                <table>
                  <tbody>
                    {data.expenses_by_category.map((c) => (
                      <tr key={c.category}>
                        <td>{c.category}</td>
                        <td className="num">{money(c.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <p className="muted small-text">
            Profit uses the cost price saved on each bill when it was sold. Returned items are
            removed from both sales and cost.
          </p>
        </>
      )}
    </div>
  );
}
