import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { money } from './InvoicesTab';
import ReturnModal from './ReturnModal';

// Change these to your own shop details (shown only on the printed bill)
const SHOP = {
  name: 'Asif Electronics ',
  address: 'Halani road near lodi chock mehrabpur sindh',
  phone: '03092085122',
};

export default function InvoiceDetailModal({ id, onClose, onChanged }) {
  const [invoice, setInvoice] = useState(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [error, setError] = useState('');
  const [showReturn, setShowReturn] = useState(false);

  const load = async () => {
    try {
      const res = await api.get(`/invoices/${id}`);
      setInvoice(res.data);
    } catch {
      setError('Could not load the invoice');
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const handlePayment = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post(`/invoices/${id}/payments`, { amount: Number(amount), method });
      setAmount('');
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the payment');
    }
  };

  const handleCancel = async () => {
    if (!window.confirm('Cancel this invoice? Stock will be returned.')) return;
    setError('');
    try {
      await api.post(`/invoices/${id}/cancel`);
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not cancel the invoice');
    }
  };

  if (!invoice) {
    return (
      <div className="modal-backdrop">
        <div className="modal wide">
          <p>{error || 'Loading...'}</p>
          <button className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    );
  }

  const canPay = invoice.status !== 'cancelled' && Number(invoice.balance) > 0;
  const prev = Number(invoice.previous_balance || 0);
  const payable = Number(invoice.total) + prev;
  const receivedAtSale = Number(invoice.previous_paid || 0) + Number(invoice.amount_paid);
  const appliedOld = Number(invoice.previous_paid || 0);
  const appliedNew = Number(invoice.amount_paid || 0);
  const remainingNew = Number(invoice.total) - appliedNew;
  const remainingOld = prev - appliedOld;
  const remainingAll = payable - receivedAtSale;

  // The modal is rendered straight into <body> so that the print CSS
  // can hide the whole app (#root) and print only the bill.
  return createPortal(
    <div className="modal-backdrop">
      <div className="modal wide">
        {/* Shop header: visible only when printing */}
        <div className="print-only print-header">
          <h1>{SHOP.name}</h1>
          <p>{SHOP.address}</p>
          <p>Phone: {SHOP.phone}</p>
        </div>

        <h2>
          {invoice.invoice_no}{' '}
          <span className={`badge ${invoice.status}`}>{invoice.status}</span>
        </h2>

        <p className="muted">
          {new Date(invoice.created_at).toLocaleString()} | Customer:{' '}
          <strong>{invoice.customer_name}</strong> | Store:{' '}
          <strong>{invoice.warehouse_name}</strong>
        </p>
        {invoice.note && <p>Note: {invoice.note}</p>}

        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Qty</th>
              <th>Price</th>
              <th>Total</th>
              <th>Returned</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((it) => (
              <tr key={it.id}>
                <td>
                  {it.product_name} ({it.sku})
                </td>
                <td>{it.quantity}</td>
                <td>{money(it.unit_price)}</td>
                <td>{money(it.line_total)}</td>
                <td>{it.returned_qty > 0 ? it.returned_qty : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="bill-summary">
          {Number(invoice.discount) > 0 && (
            <>
              <div className="bs-row">
                <span>Subtotal</span>
                <span>{money(invoice.subtotal)}</span>
              </div>
              <div className="bs-row bs-sub">
                <span>Discount</span>
                <span>- {money(invoice.discount)}</span>
              </div>
            </>
          )}

          {Number(invoice.returned_amount) > 0 && (
            <div className="bs-row bs-sub">
              <span>Returned items</span>
              <span>- {money(invoice.returned_amount)}</span>
            </div>
          )}

          <div className="bs-row">
            <span>This bill</span>
            <span>{money(invoice.total)}</span>
          </div>

          {prev > 0 && (
            <div className="bs-row">
              <span>Previous balance</span>
              <span>{money(prev)}</span>
            </div>
          )}

          <div className="bs-row bs-total">
            <span>Total payable</span>
            <span>{money(payable)}</span>
          </div>

          <div className="bs-divider" />

          <div className="bs-row bs-received">
            <span>Received</span>
            <span>- {money(receivedAtSale)}</span>
          </div>

          {appliedOld > 0 && (
            <div className="bs-row bs-sub">
              <span>Applied to old bills</span>
              <span>{money(appliedOld)}</span>
            </div>
          )}
          <div className="bs-row bs-sub">
            <span>Applied to this bill</span>
            <span>{money(appliedNew)}</span>
          </div>

          <div className="bs-divider" />

          <div className="bs-row bs-due">
            <span>Remaining balance</span>
            <span>{invoice.status === 'cancelled' ? '-' : money(remainingAll)}</span>
          </div>

          {invoice.status !== 'cancelled' && prev > 0 && (
            <>
              <div className="bs-row bs-sub">
                <span>This bill</span>
                <span>{money(remainingNew)}</span>
              </div>
              <div className="bs-row bs-sub">
                <span>Old bills</span>
                <span>{money(remainingOld)}</span>
              </div>
            </>
          )}
        </div>

        <h3>Payments</h3>

        {invoice.payments.length === 0 ? (
          <p className="muted">
            No payment on this bill yet.
            {appliedOld > 0 && ` (${money(appliedOld)} went to old bills.)`}
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {invoice.payments.map((p) => (
                <tr key={p.id}>
                  <td>{new Date(p.created_at).toLocaleString()}</td>
                  <td>{money(p.amount)}</td>
                  <td style={{ textTransform: 'capitalize' }}>{p.method || '-'}</td>
                  <td>{p.note || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Thank you line: visible only when printing */}
        <p className="print-only print-footer">Thank you for your business!</p>

        {canPay && (
          <form onSubmit={handlePayment} className="pay-form no-print">
            <select
              className="method-select"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="jazzcash">JazzCash</option>
              <option value="easypaisa">Easypaisa</option>
            </select>
            <input
              type="number"
              min="0.01"
              step="0.01"
              max={invoice.balance}
              placeholder="Amount received"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <button type="submit">Receive payment</button>
          </form>
        )}

        {error && <p className="error-text no-print">{error}</p>}

        <div className="modal-actions no-print">
          <button type="button" onClick={() => window.print()}>
            Print
          </button>
          {invoice.status !== 'cancelled' && (
            <button type="button" className="secondary" onClick={() => setShowReturn(true)}>
              Return items
            </button>
          )}
          {invoice.status !== 'cancelled' && (
            <button className="danger" onClick={handleCancel}>
              Cancel invoice
            </button>
          )}
          <button className="secondary" onClick={onClose}>
            Close
          </button>
        </div>

        {showReturn && (
          <ReturnModal
            invoice={invoice}
            onClose={() => setShowReturn(false)}
            onDone={async () => {
              setShowReturn(false);
              await load();
              onChanged();
            }}
          />
        )}
      </div>
    </div>,
    document.body
  );
}