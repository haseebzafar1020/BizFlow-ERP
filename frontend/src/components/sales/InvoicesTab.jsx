import { useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import NewInvoiceModal from './NewInvoiceModal';
import InvoiceDetailModal from './InvoiceDetailModal';

export const money = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function InvoicesTab() {
  const [invoices, setInvoices] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [autoPrint, setAutoPrint] = useState(false);
  const [error, setError] = useState('');
  const searchRef = useRef(null);

  const load = async () => {
    if (from && to && from > to) {
      setError('From date should not be after To date');
      return;
    }
    try {
      const res = await api.get('/invoices', {
        params: {
          status: status || undefined,
          search: search || undefined,
          from: from || undefined,
          to: to || undefined,
          limit: 500,
        },
      });
      setInvoices(res.data);
      setError('');
    } catch {
      setError('Could not load invoices');
    }
  };

  // Reload when a filter changes
  useEffect(() => {
    load();
  }, [status, from, to]);

  // Shortcuts: N = new invoice, / = search
  useEffect(() => {
    const onKey = (e) => {
      if (showNew || detailId) return;
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setShowNew(true);
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showNew, detailId]);

  const handleSearch = (e) => {
    e.preventDefault();
    load();
  };

  const setRange = (f, t) => {
    setFrom(f);
    setTo(t);
  };
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  // Totals of the listed bills (cancelled bills are left out)
  const live = invoices.filter((i) => i.status !== 'cancelled');
  const sumTotal = live.reduce((s, i) => s + Number(i.total), 0);
  const sumPaid = live.reduce((s, i) => s + Number(i.amount_paid), 0);

  return (
    <div>
      <div className="page-header">
        <h2>Invoices</h2>
        <button onClick={() => setShowNew(true)}>+ New Invoice (N)</button>
      </div>

      <form className="filters filters-wrap" onSubmit={handleSearch}>
        <input
          ref={searchRef}
          placeholder="Search bill no or customer ( / )"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All status</option>
          <option value="paid">Paid</option>
          <option value="partial">Partial</option>
          <option value="unpaid">Unpaid</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <label className="date-field">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="date-field">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>

        <button type="submit">Search</button>
      </form>

      <div className="quick-dates">
        <button type="button" className="secondary" onClick={() => setRange(ymd(today), ymd(today))}>
          Today
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => setRange(ymd(yesterday), ymd(yesterday))}
        >
          Yesterday
        </button>
        <button type="button" className="secondary" onClick={() => setRange(ymd(monthStart), ymd(today))}>
          This month
        </button>
        <button type="button" className="secondary" onClick={() => setRange('', '')}>
          Clear dates
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      <p className="muted list-summary">
        {invoices.length} bills | Sale: <strong>{money(sumTotal)}</strong> | Paid:{' '}
        <strong>{money(sumPaid)}</strong> | Baaqi: <strong>{money(sumTotal - sumPaid)}</strong>
      </p>

      <table>
        <thead>
          <tr>
            <th>Bill no</th>
            <th>Date</th>
            <th>Customer</th>
            <th>Store</th>
            <th>Total</th>
            <th>Paid</th>
            <th>Balance</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {invoices.length === 0 && (
            <tr>
              <td colSpan="9">No invoices found</td>
            </tr>
          )}
          {invoices.map((inv) => (
            <tr key={inv.id}>
              <td>{inv.invoice_no}</td>
              <td>{new Date(inv.created_at).toLocaleString()}</td>
              <td>{inv.customer_name}</td>
              <td>{inv.warehouse_name}</td>
              <td>{money(inv.total)}</td>
              <td>{money(inv.amount_paid)}</td>
              <td>{inv.status === 'cancelled' ? '-' : money(inv.balance)}</td>
              <td>
                <span className={`badge ${inv.status}`}>{inv.status}</span>
              </td>
              <td>
                <button
                  className="secondary"
                  onClick={() => {
                    setAutoPrint(false);
                    setDetailId(inv.id);
                  }}
                >
                  View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {showNew && (
        <NewInvoiceModal
          onClose={() => setShowNew(false)}
          onSaved={(id, print) => {
            setShowNew(false);
            load();
            if (id && print) {
              setAutoPrint(true);
              setDetailId(id);
            }
          }}
        />
      )}

      {detailId && (
        <InvoiceDetailModal
          id={detailId}
          autoPrint={autoPrint}
          onClose={() => {
            setDetailId(null);
            setAutoPrint(false);
          }}
          onChanged={load}
        />
      )}
    </div>
  );
}