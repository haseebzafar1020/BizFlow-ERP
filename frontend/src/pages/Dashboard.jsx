import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { money } from '../utils/money';
import ProfitReport from '../components/dashboard/ProfitReport';

// One row of 4 small cards for a period (today or this month)
function PeriodCards({ title, s }) {
  return (
    <>
      <h3 className="section-title">{title}</h3>
      <div className="stat-cards">
        <div className="stat">
          <span>Sales</span>
          <strong>{money(s.sales)}</strong>
          <small>{s.bills} bills</small>
        </div>
        <div className="stat">
          <span>Gross profit</span>
          <strong>{money(s.gross_profit)}</strong>
          <small>{s.margin_percent}% of sales</small>
        </div>
        <div className="stat">
          <span>Expenses</span>
          <strong>{money(s.expenses)}</strong>
        </div>
        <div className={`stat ${s.net_profit < 0 ? 'loss' : 'profit'}`}>
          <span>{s.net_profit < 0 ? 'Net loss' : 'Net profit'}</span>
          <strong>{money(s.net_profit)}</strong>
          <small>after expenses</small>
        </div>
      </div>
    </>
  );
}

function TrendChart({ trend }) {
  const max = Math.max(1, ...trend.map((d) => Math.max(d.sales, d.expenses)));
  return (
    <div>
      <div className="bars">
        {trend.map((d) => (
          <div className="bar-col" key={d.date} title={`${d.date}  Sales ${money(d.sales)}  Expenses ${money(d.expenses)}`}>
            <div className="bar-pair">
              <div className="bar sales" style={{ height: `${(d.sales / max) * 100}%` }} />
              <div className="bar exp" style={{ height: `${(d.expenses / max) * 100}%` }} />
            </div>
            <span className="bar-label">{d.date.slice(8)}</span>
          </div>
        ))}
      </div>
      <p className="muted small-text">
        <span className="dot sales" /> Sales <span className="dot exp" /> Expenses (day of month)
      </p>
    </div>
  );
}

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await api.get('/dashboard');
      setD(res.data);
      setError('');
    } catch {
      setError('Could not load the dashboard');
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!d) return <p>{error || 'Loading...'}</p>;

  return (
    <div>
      <div className="page-header">
        <h2>Dashboard</h2>
        <button className="secondary" onClick={load}>
          Refresh
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}

      <PeriodCards title={`Today (${d.today.from})`} s={d.today} />
      <div className="stat-cards" style={{ marginTop: 10 }}>
        <div className="stat">
          <span>Money received today</span>
          <strong>{money(d.today.received)}</strong>
          <small>from customers</small>
        </div>
        <div className="stat">
          <span>Paid to suppliers today</span>
          <strong>{money(d.today.paid_suppliers)}</strong>
        </div>
      </div>

      <PeriodCards title="This month" s={d.month} />

      <h3 className="section-title">Lena Dena</h3>
      <div className="big-cards">
        <Link to="/transactions" className="big-card get link-card">
          <span>To receive (from customers)</span>
          <strong>{money(d.receivable.due)}</strong>
          <small>
            {d.receivable.people} customers
            {d.receivable.overdue > 0 && ` | Overdue: ${money(d.receivable.overdue)}`}
          </small>
        </Link>
        <Link to="/transactions" className="big-card give link-card">
          <span>To pay (to suppliers)</span>
          <strong>{money(d.payable.due)}</strong>
          <small>
            {d.payable.people} suppliers
            {d.payable.overdue > 0 && ` | Overdue: ${money(d.payable.overdue)}`}
          </small>
        </Link>
      </div>

      <div className="two-col">
        <div>
          <h3 className="section-title">Stock</h3>
          <div className="bill-summary wide-summary">
            <div className="bs-row">
              <span>Pieces in stock</span>
              <span>{d.stock.pieces}</span>
            </div>
            <div className="bs-row">
              <span>Value at cost price</span>
              <span>{money(d.stock.at_cost)}</span>
            </div>
            <div className="bs-row bs-sub">
              <span>Value at selling price</span>
              <span>{money(d.stock.at_selling)}</span>
            </div>
          </div>

          <h3 className="section-title">Low stock (now {d.low_stock_limit} or less)</h3>
          {d.low_stock.length === 0 ? (
            <p className="muted">Everything is well stocked</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">In stock</th>
                </tr>
              </thead>
              <tbody>
                {d.low_stock.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.name} <span className="muted">({p.sku})</span>
                    </td>
                    <td className="num">
                      {p.quantity === 0 ? <span className="late-tag">out</span> : p.quantity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div>
          <h3 className="section-title">Last 14 days</h3>
          <TrendChart trend={d.trend} />
        </div>
      </div>

      <hr className="section-line" />
      <ProfitReport />
    </div>
  );
}
