// This tab lists, searches, filters, and opens sales invoices.
// It calls /api/invoices; `invoices`, filters, page, and modal IDs drive the table.
import { useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import NewInvoiceModal from './NewInvoiceModal';
import InvoiceDetailModal from './InvoiceDetailModal';

// Format an amount for invoice tables and summaries.
export const money = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

// A fully returned bill shows as "returned", a partly returned one keeps its status
// Keep the original status unless the full bill value has been returned.
export const statusOf = (inv) =>
  inv.status !== 'cancelled' && Number(inv.returned_amount) > 0 && Number(inv.total) === 0
    ? 'returned'
    : inv.status;

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PAGE_SIZE = 50;

// Show paged invoices and open the create or detail modal when requested.
export default function InvoicesTab() {
  const [invoices, setInvoices] = useState([]);
  const [meta, setMeta] = useState({ total_count: 0, sum_total: 0, sum_paid: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [autoPrint, setAutoPrint] = useState(false);
  const [error, setError] = useState('');
  const searchRef = useRef(null);

  const todayStr = ymd(new Date());

  // GET /invoices applies the current search, date, and status filters.
  const load = async (p = page) => {
    if (from && to && from > to) {
      setError('From date should not be after To date');
      return;
    }
    try {
      const res = await api.get('/invoices', {
        params: {
          status: status && status !== 'overdue' ? status : undefined,
          overdue: status === 'overdue' ? 1 : undefined,
          search: search || undefined,
          from: from || undefined,
          to: to || undefined,
          page: p,
          page_size: PAGE_SIZE,
        },
      });
      setInvoices(res.data.rows);
      setMeta(res.data);
      setError('');
    } catch {
      setError('Could not load invoices');
    }
  };

  useEffect(() => {
    // Reload when a server-side filter or page changes.
    load(page);
  }, [status, from, to, page]);

  // Shortcuts: N = new invoice, / = search
  useEffect(() => {
    // Ignore shortcuts while typing or while an invoice modal is open.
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
    if (page !== 1) setPage(1);
    else load(1);
  };

  const changeStatus = (v) => {
    setStatus(v);
    setPage(1);
  };
  const setRange = (f, t) => {
    setFrom(f);
    setTo(t);
    setPage(1);
  };

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  const totalPages = Math.max(Math.ceil(meta.total_count / PAGE_SIZE), 1);
  const isOverdue = (inv) =>
    inv.due_date && ['unpaid', 'partial'].includes(inv.status) && inv.due_date < todayStr;

  return (
    <div>
      <div className="page-header">
        <h2>Invoices</h2>
        <button onClick={() => setShowNew(true)}>+ New Invoice (N)</button>
      </div>

      <form className="filters filters-wrap" onSubmit={handleSearch}>
        <input
          ref={searchRef}
          placeholder="Bill no, customer ya serial / IMEI ( / )"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={status} onChange={(e) => changeStatus(e.target.value)}>
          <option value="">All status</option>
          <option value="paid">Paid</option>
          <option value="partial">Partial</option>
          <option value="unpaid">Unpaid</option>
          <option value="overdue">Overdue</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <label className="date-field">
          From
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="date-field">
          To
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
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
        {meta.total_count} bills | Sale: <strong>{money(meta.sum_total)}</strong> | Paid:{' '}
        <strong>{money(meta.sum_paid)}</strong> | Baaqi:{' '}
        <strong>{money(meta.sum_total - meta.sum_paid)}</strong>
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
            <th>Due date</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {invoices.length === 0 && (
            <tr>
              <td colSpan="10">No invoices found</td>
            </tr>
          )}
          {invoices.map((inv) => (
            <tr key={inv.id}>
              <td>
                {inv.invoice_no}
                {inv.is_opening && (
                  <div className="badge opening" style={{ width: 'fit-content', marginTop: 4 }}>
                    Opening balance
                  </div>
                )}
              </td>
              <td>{new Date(inv.created_at).toLocaleString()}</td>
              <td>{inv.customer_name}</td>
              <td>{inv.warehouse_name}</td>
              <td>{money(inv.total)}</td>
              <td>{money(inv.amount_paid)}</td>
              <td>{inv.status === 'cancelled' ? '-' : money(inv.balance)}</td>
              <td className={isOverdue(inv) ? 'overdue-text' : ''}>
                {inv.due_date ? inv.due_date : '-'}
                {isOverdue(inv) && ' (late)'}
              </td>
              <td>
                <span className={`badge ${statusOf(inv)}`}>{statusOf(inv)}</span>
                {Number(inv.returned_amount) > 0 && statusOf(inv) !== 'returned' && (
                  <span className="badge returned" style={{ marginLeft: 6 }}>
                    part return
                  </span>
                )}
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

      <div className="pager">
        <button className="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          &lt; Pichla
        </button>
        <span>
          Page {page} of {totalPages}
        </span>
        <button className="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
          Agla &gt;
        </button>
      </div>

      {showNew && (
        <NewInvoiceModal
          onClose={() => setShowNew(false)}
          onSaved={(id, print) => {
            setShowNew(false);
            load(page);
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
          onChanged={() => load(page)}
        />
      )}
    </div>
  );
}