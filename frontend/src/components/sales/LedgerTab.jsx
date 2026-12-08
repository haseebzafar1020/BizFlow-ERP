import { useEffect, useState } from 'react';
import api from '../../api/client';
import { money } from './InvoicesTab';
import { createPortal } from 'react-dom';

export default function LedgerTab() {
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/customers').then((res) => {
      setCustomers(res.data);
      if (res.data[0]) setCustomerId(res.data[0].id);
    });
  }, []);

  const load = async () => {
    if (!customerId) return;
    try {
      const res = await api.get(`/invoices/customer/${customerId}/ledger`, {
        params: { from: from || undefined, to: to || undefined },
      });
      setData(res.data);
      setError('');
    } catch {
      setError('Could not load the ledger');
    }
  };

  useEffect(() => {
    load();
  }, [customerId]);

  return (
    <div>
      <div className="page-header no-print">
        <h2>Customer Ledger</h2>
        <button onClick={() => window.print()} disabled={!data}>
          Print
        </button>
      </div>

      <form
        className="filters no-print"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <button type="submit">Show</button>
      </form>

      {error && <p className="error-text">{error}</p>}

      {data && (
        <div id="ledger-print">
          <h2 className="ledger-title">
            Statement: {data.customer.name}
            {from || to ? ` (${from || 'start'} to ${to || 'today'})` : ''}
          </h2>

          <div className="cards">
            <div className="card">
              <span>Total sale</span>
              <strong>{money(data.summary.total_sale)}</strong>
            </div>
            <div className="card">
              <span>Total paid</span>
              <strong>{money(data.summary.total_paid)}</strong>
            </div>
            <div className="card due">
              <span>Baaqi (Due)</span>
              <strong>{money(data.summary.due)}</strong>
            </div>
            <div className="card">
              <span>Open bills</span>
              <strong>{data.summary.open_bills}</strong>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Detail</th>
                <th className="num">Bill (Debit)</th>
                <th className="num">Paid (Credit)</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.summary.opening_balance !== 0 && (
                <tr>
                  <td colSpan="4">Opening balance</td>
                  <td className="num">{money(data.summary.opening_balance)}</td>
                </tr>
              )}
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan="5">No entries</td>
                </tr>
              )}
              {data.rows.map((r) => (
                <tr key={`${r.kind}-${r.ref_id}`}>
                  <td>{new Date(r.date).toLocaleDateString()}</td>
                  <td>{r.detail}</td>
                  <td className="num">{r.debit ? money(r.debit) : ''}</td>
                  <td className="num">{r.credit ? money(r.credit) : ''}</td>
                  <td className="num">{money(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>Unpaid bills</h3>
          {data.open_bills.length === 0 ? (
            <p className="muted">No unpaid bills</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Bill no</th>
                  <th>Date</th>
                  <th className="num">Total</th>
                  <th className="num">Paid</th>
                  <th className="num">Baaqi</th>
                </tr>
              </thead>
              <tbody>
                {data.open_bills.map((b) => (
                  <tr key={b.id}>
                    <td>{b.invoice_no}</td>
                    <td>{new Date(b.created_at).toLocaleDateString()}</td>
                    <td className="num">{money(b.total)}</td>
                    <td className="num">{money(b.amount_paid)}</td>
                    <td className="num">{money(b.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      {data &&
  createPortal(
    <div className="print-only ledger-sheet">
      <div className="print-header">
        <h1>Asif Electronics</h1>
        <p>Halani road near lodi chock mehrabpur sindh</p>
        <p>Phone: 03092085122</p>
      </div>

      <h2>
        Statement: {data.customer.name}
        {from || to ? ` (${from || 'start'} to ${to || 'today'})` : ''}
      </h2>

      <div className="ledger-totals">
        <div><span>Total sale</span><strong>{money(data.summary.total_sale)}</strong></div>
        <div><span>Total paid</span><strong>{money(data.summary.total_paid)}</strong></div>
        <div><span>Baaqi (Due)</span><strong>{money(data.summary.due)}</strong></div>
        <div><span>Open bills</span><strong>{data.summary.open_bills}</strong></div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Detail</th>
            <th className="num">Bill</th>
            <th className="num">Paid</th>
            <th className="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          {data.summary.opening_balance !== 0 && (
            <tr>
              <td colSpan="4">Opening balance</td>
              <td className="num">{money(data.summary.opening_balance)}</td>
            </tr>
          )}
          {data.rows.map((r) => (
            <tr key={`p-${r.kind}-${r.ref_id}`}>
              <td>{new Date(r.date).toLocaleDateString()}</td>
              <td>{r.detail}</td>
              <td className="num">{r.debit ? money(r.debit) : ''}</td>
              <td className="num">{r.credit ? money(r.credit) : ''}</td>
              <td className="num">{money(r.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {data.open_bills.length > 0 && (
        <>
          <h3>Unpaid bills</h3>
          <table>
            <thead>
              <tr>
                <th>Bill no</th>
                <th>Date</th>
                <th className="num">Total</th>
                <th className="num">Paid</th>
                <th className="num">Baaqi</th>
              </tr>
            </thead>
            <tbody>
              {data.open_bills.map((b) => (
                <tr key={`pb-${b.id}`}>
                  <td>{b.invoice_no}</td>
                  <td>{new Date(b.created_at).toLocaleDateString()}</td>
                  <td className="num">{money(b.total)}</td>
                  <td className="num">{money(b.amount_paid)}</td>
                  <td className="num">{money(b.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>,
    document.body
  )}


    </div>
  );
}