// This modal shows one supplier purchase, its payments, returns, and print view.
// It calls purchase detail, payment, cancel, and due-date APIs; state tracks the bill
// and its payment and return forms.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { money } from '../../utils/money';
import { ymd } from '../../utils/dates';
import { SHOP } from '../../config/shop';
import PurchaseReturnModal from './PurchaseReturnModal';

// Load the selected purchase and refresh the parent after saved bill changes.
export default function PurchaseDetailModal({ id, onClose, onChanged }) {
  const [purchase, setPurchase] = useState(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [dueInput, setDueInput] = useState('');
  const [error, setError] = useState('');
  const [showReturn, setShowReturn] = useState(false);

  // GET /purchases/:id refreshes the detail and due date after changes.
  const load = async () => {
    try {
      const res = await api.get(`/purchases/${id}`);
      setPurchase(res.data);
      setDueInput(res.data.due_date || '');
    } catch {
      setError('Could not load the purchase');
    }
  };

  useEffect(() => {
    // Load the purchase whenever the selected row changes.
    load();
  }, [id]);

  useEffect(() => {
    // Let Escape close this detail dialog.
    const onKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // POST a supplier payment, then refresh the purchase and its parent list.
  const handlePayment = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post(`/purchases/${id}/payments`, { amount: Number(amount), method });
      setAmount('');
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the payment');
    }
  };

  // Confirm before cancellation; the server removes received stock and records refunds.
  const handleCancel = async () => {
    const paidNow = Number(purchase?.amount_paid || 0);
    const msg = opening
      ? 'Cancel this opening balance?'
      : paidNow > 0
        ? `Cancel this purchase? Stock will go down again and ${money(paidNow)} will come back from the supplier (${method}).`
        : 'Cancel this purchase? Stock will go down again.';
    if (!window.confirm(msg)) return;
    setError('');
    try {
      await api.post(`/purchases/${id}/cancel`, { refund_method: method });
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not cancel the purchase');
    }
  };

  // PUT the due date and reload so the purchase shows the saved value.
  const saveDue = async (value) => {
    setError('');
    try {
      await api.put(`/purchases/${id}/due-date`, { due_date: value || null });
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the due date');
    }
  };

  if (!purchase) {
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

  const opening = purchase.is_opening || purchase.kind === 'opening';
  const cancelled = purchase.status === 'cancelled';
  const canPay = !cancelled && Number(purchase.balance) > 0;
  const canReturn =
    !cancelled && !opening && purchase.items.some((it) => it.quantity > (it.returned_qty || 0));
  const prev = Number(purchase.previous_balance || 0);
  const payable = Number(purchase.total) + prev;
  const paidAtPurchase = Number(purchase.previous_paid || 0) + Number(purchase.amount_paid);
  const remainingAll = payable - paidAtPurchase;
  const appliedOld = Number(purchase.previous_paid || 0);
  const appliedNew = Number(purchase.amount_paid || 0);
  const overdue =
    purchase.due_date && ['unpaid', 'partial'].includes(purchase.status) && purchase.due_date < ymd(new Date());

  return createPortal(
    <div className="modal-backdrop">
      <div className="modal wide">
        <div className="print-only print-header">
          <h1>{SHOP.name}</h1>
          <p>{SHOP.address}</p>
          <p>Phone: {SHOP.phone}</p>
        </div>

        <h2>
          {purchase.purchase_no} <span className={`badge ${purchase.status}`}>{purchase.status}</span>
          {opening && <span className="badge opening">opening</span>}
        </h2>

        <p className="muted">
          {purchase.purchase_date} | Supplier: <strong>{purchase.supplier_name}</strong>
          {!opening && (
            <>
              {' '}| Store: <strong>{purchase.warehouse_name}</strong>
            </>
          )}
          {purchase.supplier_bill_no && (
            <>
              {' '}| Supplier bill: <strong>{purchase.supplier_bill_no}</strong>
            </>
          )}
        </p>
        {purchase.due_date && (
          <p className={overdue ? 'overdue-text' : 'muted'}>
            Due date: <strong>{purchase.due_date}</strong>
            {overdue && ' (overdue)'}
          </p>
        )}
        {purchase.note && <p>Note: {purchase.note}</p>}

        {opening ? (
          <p className="muted">This is an old balance from before the software was used. It has no items.</p>
        ) : purchase.items.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th className="num">Qty</th>
                <th className="num">Cost</th>
                <th className="num">Total</th>
                <th className="num">Returned</th>
              </tr>
            </thead>
            <tbody>
              {purchase.items.map((it) => (
                <tr key={it.id}>
                  <td>
                    {it.product_name} ({it.sku})
                  </td>
                  <td className="num">{it.quantity}</td>
                  <td className="num">{money(it.unit_cost)}</td>
                  <td className="num">{money(it.line_total)}</td>
                  <td className="num">{it.returned_qty > 0 ? it.returned_qty : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        <div className="bill-summary">
          {Number(purchase.discount) > 0 && (
            <>
              <div className="bs-row">
                <span>Subtotal</span>
                <span>{money(purchase.subtotal)}</span>
              </div>
              <div className="bs-row bs-sub">
                <span>Discount</span>
                <span>- {money(purchase.discount)}</span>
              </div>
            </>
          )}

          {Number(purchase.returned_amount) > 0 && (
            <div className="bs-row bs-sub">
              <span>Returned to supplier</span>
              <span>- {money(purchase.returned_amount)}</span>
            </div>
          )}

          <div className="bs-row">
            <span>{opening ? 'Opening balance' : 'This bill'}</span>
            <span>{money(purchase.total)}</span>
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
            <span>Paid</span>
            <span>- {money(paidAtPurchase)}</span>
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
            <span>{cancelled ? '-' : money(remainingAll)}</span>
          </div>
        </div>

        <h3>Payments</h3>
        {purchase.payments.length === 0 ? (
          <p className="muted">
            No payment on this bill yet.
            {appliedOld > 0 && ` (${money(appliedOld)} went to old bills.)`}
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="num">Amount</th>
                <th>Method</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {purchase.payments.map((p) => (
                <tr key={p.id}>
                  <td>{new Date(p.created_at).toLocaleString()}</td>
                  <td className="num">{money(p.amount)}</td>
                  <td style={{ textTransform: 'capitalize' }}>{p.method}</td>
                  <td>{p.note || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {canPay && (
          <form onSubmit={handlePayment} className="pay-form no-print">
            <select className="method-select" value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="jazzcash">JazzCash</option>
              <option value="easypaisa">Easypaisa</option>
            </select>
            <input
              type="number"
              min="0.01"
              step="0.01"
              max={purchase.balance}
              placeholder="Amount paid"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <button type="submit">Pay supplier</button>
          </form>
        )}

        {canPay && (
          <div className="due-row no-print">
            <label>
              Due date
              <input type="date" value={dueInput} onChange={(e) => setDueInput(e.target.value)} />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={() => saveDue(dueInput)}
              disabled={dueInput === (purchase.due_date || '')}
            >
              Save date
            </button>
            {purchase.due_date && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDueInput('');
                  saveDue('');
                }}
              >
                Clear
              </button>
            )}
          </div>
        )}

        {error && <p className="error-text no-print">{error}</p>}

        <div className="modal-actions no-print">
          <button type="button" onClick={() => window.print()}>
            Print
          </button>
          {canReturn && (
            <button type="button" className="secondary" onClick={() => setShowReturn(true)}>
              Return items
            </button>
          )}
          {!cancelled && (!opening || Number(purchase.amount_paid) === 0) && (
            <button className="danger" onClick={handleCancel}>
              {opening ? 'Cancel opening balance' : 'Cancel purchase'}
            </button>
          )}
          <button className="secondary" onClick={onClose}>
            Close (Esc)
          </button>
        </div>

        {showReturn && (
          <PurchaseReturnModal
            purchase={purchase}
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