// This page lists expenses and filters them by date, category, or text.
// It calls /api/expenses and /api/expenses/categories; state holds filters and rows.
import { useEffect, useState } from 'react';
import api from '../api/client';
import { money } from '../utils/money';
import { ymd } from '../utils/dates';
import ExpenseModal from '../components/expenses/ExpenseModal';

const monthStart = () => {
  const d = new Date();
  return ymd(new Date(d.getFullYear(), d.getMonth(), 1));
};

// Show totals and expense rows; ExpenseModal handles adding or editing a row.
export default function Expenses() {
  const [data, setData] = useState({ rows: [], total: 0, by_category: [] });
  const [categories, setCategories] = useState([]);
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(ymd(new Date()));
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null); // null | 'new' | expense object
  const [error, setError] = useState('');

  // GET /expenses uses the current filters; reject a backwards date range first.
  const load = async () => {
    if (from && to && from > to) {
      setError('From date should not be after To date');
      return;
    }
    try {
      const res = await api.get('/expenses', {
        params: {
          from: from || undefined,
          to: to || undefined,
          category: category || undefined,
          search: search || undefined,
        },
      });
      setData(res.data);
      setError('');
    } catch {
      setError('Could not load the expenses');
    }
  };

  // Load saved and common category names for the filter and expense form.
  const loadCategories = async () => {
    try {
      const res = await api.get('/expenses/categories');
      setCategories(res.data);
    } catch {
      /* the list is only a suggestion */
    }
  };

  useEffect(() => {
    load();
    loadCategories();
  }, []);

  // Confirm before POST /expenses/:id/cancel; cancelled expenses stay in history.
  const handleCancel = async (ex) => {
    if (!window.confirm(`Cancel this expense (${ex.category}, ${money(ex.amount)})?`)) return;
    try {
      await api.post(`/expenses/${ex.id}/cancel`);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not cancel the expense');
    }
  };

  const setThisMonth = () => {
    setFrom(monthStart());
    setTo(ymd(new Date()));
  };
  const setToday = () => {
    setFrom(ymd(new Date()));
    setTo(ymd(new Date()));
  };

  return (
    <div>
      <div className="page-header">
        <h2>Expenses</h2>
        <button onClick={() => setModal('new')}>+ New expense</button>
      </div>

      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          placeholder="Search note or category"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="submit">Show</button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setToday();
          }}
        >
          Today
        </button>
        <button type="button" className="secondary" onClick={setThisMonth}>
          This month
        </button>
      </form>

      {error && <p className="error-text">{error}</p>}

      <div className="cards">
        <div className="card due">
          <span>Total expenses</span>
          <strong>{money(data.total)}</strong>
        </div>
        {data.by_category.slice(0, 3).map((c) => (
          <div className="card" key={c.category}>
            <span>{c.category}</span>
            <strong>{money(c.total)}</strong>
          </div>
        ))}
      </div>

      <div className="two-col">
        <div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Note</th>
                <th>Paid with</th>
                <th className="num">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan="6">No expenses in this period</td>
                </tr>
              )}
              {data.rows.map((ex) => {
                const off = ex.status === 'cancelled';
                return (
                  <tr key={ex.id} className={off ? 'row-cancelled' : ''}>
                    <td>{ex.expense_date}</td>
                    <td>
                      {ex.category} {off && <span className="badge cancelled">cancelled</span>}
                    </td>
                    <td>{ex.note || '-'}</td>
                    <td style={{ textTransform: 'capitalize' }}>{ex.method}</td>
                    <td className="num">{money(ex.amount)}</td>
                    <td className="num">
                      {!off && (
                        <>
                          <button className="secondary small" onClick={() => setModal(ex)}>
                            Edit
                          </button>{' '}
                          <button className="danger small" onClick={() => handleCancel(ex)}>
                            Cancel
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.rows.length >= 500 && (
            <p className="muted">Showing the latest 500. Narrow the dates to see older ones.</p>
          )}
        </div>

        <div>
          <h3>By category</h3>
          {data.by_category.length === 0 ? (
            <p className="muted">Nothing yet</p>
          ) : (
            <table>
              <tbody>
                {data.by_category.map((c) => (
                  <tr key={c.category}>
                    <td>
                      {c.category}
                      <div className="mini-bar">
                        <div
                          style={{ width: `${data.total > 0 ? (c.total / data.total) * 100 : 0}%` }}
                        />
                      </div>
                    </td>
                    <td className="num">{money(c.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modal && (
        <ExpenseModal
          expense={modal === 'new' ? null : modal}
          categories={categories}
          onClose={() => setModal(null)}
          onSaved={async () => {
            setModal(null);
            await load();
            loadCategories();
          }}
        />
      )}
    </div>
  );
}
