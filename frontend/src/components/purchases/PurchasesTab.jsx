// This tab lists, searches, filters, and opens supplier purchase bills.
// It calls /api/purchases; `rows`, filters, page, and modal IDs drive the table.
import { useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import { money } from '../../utils/money';
import { ymd } from '../../utils/dates';
import NewPurchaseModal from './NewPurchaseModal';
import PurchaseDetailModal from './PurchaseDetailModal';

const PAGE_SIZE = 50;

// Show paged purchases and open the create or detail modal when requested.
export default function PurchasesTab() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total_count: 0, sum_total: 0, sum_paid: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [error, setError] = useState('');
  const searchRef = useRef(null);

  const todayStr = ymd(new Date());

  // GET /purchases applies the current search, date, and status filters.
  const load = async (p = page) => {
    if (from && to && from > to) {
      setError('From date should not be after To date');
      return;
    }
    try {
      const res = await api.get('/purchases', {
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
      setRows(res.data.rows);
      setMeta(res.data);
      setError('');
    } catch {
      setError('Could not load purchases');
    }
  };

  useEffect(() => {
    // Reload when a server-side filter or page changes.
    load(page);
  }, [status, from, to, page]);

  // Shortcuts: N = new purchase, / = search
  useEffect(() => {
    // Ignore shortcuts while typing or while a purchase modal is open.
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

  const isOverdue = (p) =>
    p.due_date && ['unpaid', 'partial'].includes(p.status) && p.due_date < todayStr;

  return (
    <div>
      <div className="page-header">
        <h2>Purchases</h2>
        <button onClick={() => setShowNew(true)}>+ New Purchase (N)</button>
      </div>

      <form
        className="filters filters-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 1) setPage(1);
          else load(1);
        }}
      >
        <input
          ref={searchRef}
          placeholder="Purchase no, supplier ya supplier ka bill no ( / )"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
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
        <button type="button" className="secondary" onClick={() => setRange(ymd(yesterday), ymd(yesterday))}>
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
        {meta.total_count} bills | Khareed: <strong>{money(meta.sum_total)}</strong> | Diye:{' '}
        <strong>{money(meta.sum_paid)}</strong> | Baaqi:{' '}
        <strong>{money(meta.sum_total - meta.sum_paid)}</strong>
      </p>

      <table>
        <thead>
          <tr>
            <th>Purchase no</th>
            <th>Date</th>
            <th>Supplier</th>
            <th>Supplier bill</th>
            <th>Store</th>
            <th className="num">Total</th>
            <th className="num">Paid</th>
            <th className="num">Balance</th>
            <th>Due date</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan="11">No purchases found</td>
            </tr>
          )}
          {rows.map((p) => (
            <tr key={p.id}>
              <td>{p.purchase_no}</td>
              <td>{p.purchase_date}</td>
              <td>{p.supplier_name}</td>
              <td>
                {p.is_opening || p.kind === 'opening'
                  ? 'Opening balance'
                  : p.supplier_bill_no || '-'}
              </td>
              <td>{p.warehouse_name || '-'}</td>
              <td className="num">{money(p.total)}</td>
              <td className="num">{money(p.amount_paid)}</td>
              <td className="num">{p.status === 'cancelled' ? '-' : money(p.balance)}</td>
              <td className={isOverdue(p) ? 'overdue-text' : ''}>
                {p.due_date || '-'}
                {isOverdue(p) && ' (late)'}
              </td>
              <td>
                <span className={`badge ${p.status}`}>{p.status}</span>
                {(p.is_opening || p.kind === 'opening') && (
                  <span className="badge opening" style={{ marginLeft: 6 }}>
                    opening
                  </span>
                )}
              </td>
              <td>
                <button className="secondary" onClick={() => setDetailId(p.id)}>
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
        <NewPurchaseModal
          onClose={() => setShowNew(false)}
          onSaved={(id) => {
            setShowNew(false);
            load(page);
            if (id) setDetailId(id);
          }}
        />
      )}

      {detailId && (
        <PurchaseDetailModal
          id={detailId}
          onClose={() => setDetailId(null)}
          onChanged={() => load(page)}
        />
      )}
    </div>
  );
}