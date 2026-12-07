import { useEffect, useState } from 'react';
import api from '../../api/client';
import NewInvoiceModal from './NewInvoiceModal';
import InvoiceDetailModal from './InvoiceDetailModal';

export const money = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function InvoicesTab() {
  const [invoices, setInvoices] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await api.get('/invoices', {
        params: { status: status || undefined, search: search || undefined },
      });
      setInvoices(res.data);
      setError('');
    } catch {
      setError('Could not load invoices');
    }
  };

  // Reload when the status filter changes
  useEffect(() => {
    load();
  }, [status]);

  const handleSearch = (e) => {
    e.preventDefault();
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h2>Invoices</h2>
        <button onClick={() => setShowNew(true)}>+ New Invoice</button>
      </div>

      <form className="filters" onSubmit={handleSearch}>
        <input
          placeholder="Search bill no or customer"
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
        <button type="submit">Search</button>
      </form>

      {error && <p className="error-text">{error}</p>}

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
              <td>{new Date(inv.created_at).toLocaleDateString()}</td>
              <td>{inv.customer_name}</td>
              <td>{inv.warehouse_name}</td>
              <td>{money(inv.total)}</td>
              <td>{money(inv.amount_paid)}</td>
              <td>{inv.status === 'cancelled' ? '-' : money(inv.balance)}</td>
              <td>
                <span className={`badge ${inv.status}`}>{inv.status}</span>
              </td>
              <td>
                <button className="secondary" onClick={() => setDetailId(inv.id)}>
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
          onSaved={() => {
            setShowNew(false);
            load();
          }}
        />
      )}

      {detailId && (
        <InvoiceDetailModal
          id={detailId}
          onClose={() => setDetailId(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}