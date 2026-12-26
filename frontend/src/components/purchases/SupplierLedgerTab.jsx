// This tab shows one supplier's purchases, payments, opening due, and unpaid bills.
// It calls supplier and ledger APIs; `supplierId`, dates, and `data` drive the report.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { money } from '../../utils/money';
import PrintPortal from '../sales/PrintPortal';

// Select a supplier, review their statement, and record payments against old bills first.
export default function SupplierLedgerTab({ initialSupplierId }) {
  const [suppliers, setSuppliers] = useState([]);
  const [supplierId, setSupplierId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const [showPay, setShowPay] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');

  useEffect(() => {
    // Load suppliers and choose the requested supplier or the first available one.
    api.get('/suppliers').then((res) => {
      setSuppliers(res.data);
      setSupplierId(initialSupplierId || res.data[0]?.id || '');
    });
  }, []);

  // GET the selected supplier's ledger for the chosen date range.
  const load = async () => {
    if (!supplierId) return;
    try {
      const res = await api.get(`/purchases/supplier/${supplierId}/ledger`, {
        params: { from: from || undefined, to: to || undefined },
      });
      setData(res.data);
      setError('');
    } catch {
      setError('Could not load the ledger');
    }
  };

  useEffect(() => {
    // Reload when the selected supplier changes.
    load();
  }, [supplierId]);

  // POST a supplier payment, then reload the ledger to show the new balance.
  const handlePay = async (e) => {
    e.preventDefault();
    setPayError('');
    try {
      await api.post(`/purchases/supplier/${supplierId}/payments`, {
        amount: Number(payAmount),
        method: payMethod,
        note: payNote || undefined,
      });
      setPayAmount('');
      setPayNote('');
      setShowPay(false);
      await load();
    } catch (err) {
      setPayError(err.response?.data?.error || 'Could not save the payment');
    }
  };

  const title = data
    ? `Supplier statement: ${data.supplier.name}${from || to ? ` (${from || 'start'} to ${to || 'today'})` : ''}`
    : '';

  const report = data && (
    <>
      <div className="cards">
        <div className="card">
          <span>Total khareed</span>
          <strong>{money(data.summary.total_purchases)}</strong>
        </div>
        <div className="card">
          <span>Total diye</span>
          <strong>{money(data.summary.total_paid)}</strong>
        </div>
        <div className="card due">
          <span>Baaqi (hum ne dena)</span>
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
            <th className="num">Bill (hum ne dena)</th>
            <th className="num">Diye</th>
            <th className="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          {data.summary.opening_balance !== 0 && (
            <tr>
              <td colSpan="4">Opening balance (is muddat se pehle ka)</td>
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
              <td>{r.date}</td>
              <td>{r.detail}</td>
              <td className="num">{r.bill ? money(r.bill) : ''}</td>
              <td className="num">{r.paid ? money(r.paid) : ''}</td>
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
              <th>Purchase no</th>
              <th>Date</th>
              <th>Supplier bill</th>
              <th className="num">Total</th>
              <th className="num">Paid</th>
              <th className="num">Baaqi</th>
            </tr>
          </thead>
          <tbody>
            {data.open_bills.map((b) => (
              <tr key={b.id}>
                <td>{b.purchase_no}</td>
                <td>{b.purchase_date}</td>
                <td>
                  {b.is_opening || b.kind === 'opening'
                    ? 'Opening balance'
                    : b.supplier_bill_no || '-'}
                </td>
                <td className="num">{money(b.total)}</td>
                <td className="num">{money(b.amount_paid)}</td>
                <td className="num">{money(b.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );

  return (
    <div>
      <div className="page-header no-print">
        <h2>Supplier Ledger</h2>
        <div className="header-actions">
          <button onClick={() => setShowPay(!showPay)} disabled={!data || data.summary.due <= 0}>
            Pay supplier
          </button>
          <button className="secondary" onClick={() => window.print()} disabled={!data}>
            Print
          </button>
        </div>
      </div>

      <form
        className="filters no-print"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <button type="submit">Show</button>
      </form>

      {showPay && data && (
        <form className="pay-form no-print" onSubmit={handlePay}>
          <input
            type="number"
            min="0.01"
            step="0.01"
            max={data.summary.due}
            placeholder={`Amount (baaqi ${money(data.summary.due)})`}
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            required
          />
          <button type="button" className="secondary" onClick={() => setPayAmount(String(data.summary.due))}>
            Full due
          </button>
          <select className="method-select" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
            <option value="cash">Cash</option>
            <option value="bank">Bank</option>
            <option value="jazzcash">JazzCash</option>
            <option value="easypaisa">Easypaisa</option>
          </select>
          <input placeholder="Note (optional)" value={payNote} onChange={(e) => setPayNote(e.target.value)} />
          <button type="submit">Save</button>
        </form>
      )}
      {payError && <p className="error-text no-print">{payError}</p>}
      {error && <p className="error-text no-print">{error}</p>}

      {data && (
        <div className="no-print">
          <h2 className="ledger-title">{title}</h2>
          {report}
        </div>
      )}
      {data && <PrintPortal title={title}>{report}</PrintPortal>}
    </div>
  );
}