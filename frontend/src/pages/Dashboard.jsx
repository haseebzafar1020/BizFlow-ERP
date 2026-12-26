// This page shows shop sales, cash, balances, stock alerts, and profit details.
// It calls /api/dashboard; `d`, `error`, and `openPanel` hold the response and view.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { money } from '../utils/money';
import ProfitReport from '../components/dashboard/ProfitReport';

// Keep a report title and its short explanation together.
function SectionHeading({ title, hint }) {
  return (
    <div>
      <h3 className="section-title">{title}</h3>
      <p className="section-hint">{hint}</p>
    </div>
  );
}

// Show sales, expenses, and profit cards for the period passed by the dashboard.
function PeriodCards({ title, hint, s }) {
  return (
    <section>
      <SectionHeading title={title} hint={hint} />
      <div className="stat-cards">
        <div className="stat">
          <span>Sales</span>
          <strong>{money(s.sales)}</strong>
          <small>{s.bills} {s.bills === 1 ? 'bill' : 'bills'}</small>
        </div>
        <div className="stat">
          <span>Expenses</span>
          <strong>{money(s.expenses)}</strong>
        </div>
        <div className={`stat ${s.net_profit < 0 ? 'loss' : 'profit'}`}>
          <span>Profit</span>
          <strong>{money(s.net_profit)}</strong>
          <small>after expenses</small>
          <small>before expenses: {money(s.gross_profit)}</small>
          <small>{s.margin_percent}% of sales</small>
        </div>
      </div>
    </section>
  );
}

// Draw sales and expense bars from the daily trend returned by the API.
function TrendChart({ trend }) {
  const max = Math.max(1, ...trend.map((d) => Math.max(d.sales, d.expenses)));
  return (
    <div>
      <div className="bars">
        {trend.map((d) => {
          const dateLabel = new Date(`${d.date}T00:00:00`).toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          });
          return (
            <div
              className="bar-col"
              key={d.date}
              title={`${dateLabel} · Sales ${money(d.sales)} · Expenses ${money(d.expenses)}`}
            >
              <div className="bar-pair">
                <div className="bar sales" style={{ height: `${(d.sales / max) * 100}%` }} />
                <div className="bar exp" style={{ height: `${(d.expenses / max) * 100}%` }} />
              </div>
              <span className="bar-label">{d.date.slice(8)}</span>
            </div>
          );
        })}
      </div>
      <div className="chart-legend" aria-label="Chart legend">
        <span><span className="dot sales" />Sales</span>
        <span><span className="dot exp" />Expenses</span>
      </div>
    </div>
  );
}

// Load the dashboard once and let the user open its monthly, trend, or product panels.
export default function Dashboard() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [openPanel, setOpenPanel] = useState(null);

  // GET /dashboard refreshes the figures and the visible error message.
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

  const todayLabel = new Date(`${d.today.from}T00:00:00`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  // Keep only one detail panel open at a time.
  const togglePanel = (panel) => {
    setOpenPanel((current) => (current === panel ? null : panel));
  };
  const lowStockCount = d.low_stock.length === 10 ? '10+' : d.low_stock.length;

  return (
    <div className="dashboard-page">
      {(d.low_stock.length > 0 || d.receivable.overdue > 0) && (
        <div className="dashboard-alert-strip" role="status">
          {d.low_stock.length > 0 && (
            <span>
              {lowStockCount} {d.low_stock.length === 1 ? 'item' : 'items'} almost out of stock
            </span>
          )}
          {d.receivable.overdue > 0 && (
            <span>Overdue customer payments: {money(d.receivable.overdue)}</span>
          )}
        </div>
      )}

      <div className="page-header">
        <h2>Dashboard</h2>
        <button className="secondary small" onClick={load}>
          Refresh
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}

      <section className="dashboard-section">
        <div className="dashboard-section-label">
          <span>TODAY</span>
          <time dateTime={d.today.from}>{todayLabel}</time>
        </div>
        <div className="dashboard-owner-cards">
          <div className="stat dashboard-owner-card text-success">
            <span>Money in</span>
            <strong>{money(d.today.received)}</strong>
            <small>Cash received from customers today</small>
          </div>
          <div className="stat dashboard-owner-card text-danger">
            <span>Money out</span>
            <strong>{money(d.today.paid_suppliers + d.today.expenses)}</strong>
            <small>Cash paid to suppliers and expenses today</small>
          </div>
          <div className="stat dashboard-owner-card text-accent">
            <span>Profit</span>
            <strong>{money(d.today.net_profit)}</strong>
            <small>
              after expenses · from {money(d.today.sales)} sales, {d.today.bills}{' '}
              {d.today.bills === 1 ? 'bill' : 'bills'}
            </small>
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-label">UDHAAR (LENA DENA)</div>
        <div className="big-cards dashboard-lena-dena dashboard-udhaar-cards">
          <Link to="/transactions" className="big-card get link-card">
            <span>You will get</span>
            <strong>{money(d.receivable.due)}</strong>
            <small>
              from {d.receivable.people}{' '}
              {d.receivable.people === 1 ? 'customer' : 'customers'}
            </small>
          </Link>
          <Link to="/transactions" className="big-card give link-card">
            <span>You have to give</span>
            <strong>{money(d.payable.due)}</strong>
            <small>
              to {d.payable.people} {d.payable.people === 1 ? 'supplier' : 'suppliers'}
            </small>
          </Link>
        </div>
      </section>

      <div className="dashboard-stock-row">
        <strong>Stock in shop</strong>
        <span>
          {d.stock.pieces} pieces, worth {money(d.stock.at_cost)}
        </span>
      </div>

      <div className="dashboard-toggles" role="group" aria-label="More dashboard details">
        <button
          type="button"
          className={openPanel === 'month' ? 'active' : 'secondary'}
          aria-expanded={openPanel === 'month'}
          aria-controls="dashboard-month"
          onClick={() => togglePanel('month')}
        >
          This month
        </button>
        <button
          type="button"
          className={openPanel === 'trend' ? 'active' : 'secondary'}
          aria-expanded={openPanel === 'trend'}
          aria-controls="dashboard-trend"
          onClick={() => togglePanel('trend')}
        >
          Last 14 days chart
        </button>
        <button
          type="button"
          className={openPanel === 'products' ? 'active' : 'secondary'}
          aria-expanded={openPanel === 'products'}
          aria-controls="dashboard-products"
          onClick={() => togglePanel('products')}
        >
          Best products
        </button>
      </div>

      <section id="dashboard-month" className="dashboard-panel" hidden={openPanel !== 'month'}>
        <PeriodCards
          title="This month"
          hint={`Sales, profit and expenses from ${d.month.from} through ${d.month.to}.`}
          s={d.month}
        />
      </section>
      <section id="dashboard-trend" className="dashboard-panel" hidden={openPanel !== 'trend'}>
        <SectionHeading title="Last 14 days" hint="Daily sales compared with expenses." />
        <TrendChart trend={d.trend} />
      </section>
      <section id="dashboard-products" className="dashboard-panel" hidden={openPanel !== 'products'}>
        <ProfitReport />
      </section>
    </div>
  );
}
