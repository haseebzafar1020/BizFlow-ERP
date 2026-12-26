// This modal selects received goods to return and previews the reduced bill.
// It calls /api/purchases/:id/returns; quantity, method, and note state form the request.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { money } from '../../utils/money';

// Send goods back to the supplier; the server checks stock and updates balances.
export default function PurchaseReturnModal({ purchase, onClose, onDone }) {
  const [qtys, setQtys] = useState({});
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Let Escape close the dialog and remove the key listener when it closes.
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Spread the bill discount across returned items to preview their net value.
  const subtotal = Number(purchase.subtotal);
  const ratio = subtotal > 0 ? (subtotal - Number(purchase.discount)) / subtotal : 1;

  const left = (it) => it.quantity - (it.returned_qty || 0);
  const lineValue = (it) => Number(it.unit_cost) * Number(qtys[it.id] || 0) * ratio;

  const totalLeftAfter = purchase.items.reduce(
    (s, it) => s + left(it) - Number(qtys[it.id] || 0),
    0
  );
  const rawValue = purchase.items.reduce((s, it) => s + lineValue(it), 0);
  // Returning every remaining unit reduces the bill by its entire remaining total.
  const value = Math.min(
    totalLeftAfter === 0 && rawValue > 0 ? Number(purchase.total) : rawValue,
    Number(purchase.total)
  );
  const newTotal = Number(purchase.total) - value;
  // Refund only the amount already paid that exceeds the reduced bill total.
  const refund = Math.max(Number(purchase.amount_paid) - newTotal, 0);

  const setQty = (it, v) => {
    const n = Math.max(0, Math.min(Math.floor(Number(v)) || 0, left(it)));
    setQtys({ ...qtys, [it.id]: n || '' });
  };

  // Send only chosen item quantities; the backend checks available stock.
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const items = purchase.items
      .filter((it) => Number(qtys[it.id]) > 0)
      .map((it) => ({ purchase_item_id: it.id, quantity: Number(qtys[it.id]) }));
    if (items.length === 0) return setError('Enter a return quantity for at least one item');

    setSaving(true);
    try {
      await api.post(`/purchases/${purchase.id}/returns`, {
        items,
        refund_method: method,
        note,
      });
      onDone();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the return');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop">
      <div className="modal wide">
        <h2>Return to supplier: {purchase.purchase_no}</h2>
        <p className="muted">
          Stock goes down and the bill gets smaller. The goods must still be in stock.
        </p>

        <form onSubmit={handleSubmit}>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th className="num">Bought</th>
                <th className="num">Can return</th>
                <th className="num">Return qty</th>
                <th className="num">Value</th>
              </tr>
            </thead>
            <tbody>
              {purchase.items.map((it) => (
                <tr key={it.id}>
                  <td>{it.product_name}</td>
                  <td className="num">{it.quantity}</td>
                  <td className="num">{left(it)}</td>
                  <td className="num">
                    <input
                      type="number"
                      min="0"
                      max={left(it)}
                      disabled={left(it) === 0}
                      value={qtys[it.id] || ''}
                      onChange={(e) => setQty(it, e.target.value)}
                      style={{ width: 80 }}
                    />
                  </td>
                  <td className="num">{money(lineValue(it))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="bill-summary">
            <div className="bs-row bs-total">
              <span>Return value</span>
              <span>{money(value)}</span>
            </div>
            <div className="bs-row">
              <span>Bill total after return</span>
              <span>{money(newTotal)}</span>
            </div>
            <div className="bs-divider" />
            <div className="bs-row bs-due">
              <span>Money back from supplier</span>
              <span>{money(refund)}</span>
            </div>
            {refund > 0 && (
              <div className="bs-row bs-sub">
                <span>Received as</span>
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
              </div>
            )}
          </div>

          {refund === 0 && value > 0 && (
            <p className="muted">
              We still owe the supplier for this bill, so the return only reduces what we owe.
            </p>
          )}

          <label>
            Reason (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save return'}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
