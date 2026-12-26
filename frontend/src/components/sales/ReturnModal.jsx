// This modal selects sold items to return and previews the bill change and refund.
// It calls /api/invoices/:id/returns; quantity, serial, method, and note state
// describe the return request.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { money } from './InvoicesTab';

// POST selected quantities or serials; the server updates stock and invoice balances.
export default function ReturnModal({ invoice, onClose, onDone }) {
  const [qtys, setQtys] = useState({});
  const [serialsByItem, setSerialsByItem] = useState({});
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const subtotal = Number(invoice.subtotal);
  const ratio = subtotal > 0 ? (subtotal - Number(invoice.discount)) / subtotal : 1;

  const left = (it) => it.quantity - (it.returned_qty || 0);
  const hasSerials = (it) => it.serial_rows?.length > 0;
  const returnQty = (it) =>
    hasSerials(it) ? (serialsByItem[it.id] || []).length : Number(qtys[it.id] || 0);
  const lineValue = (it) => Number(it.unit_price) * returnQty(it) * ratio;

  // Share the original discount across returned items, then cap value at the bill total.
  const value = Math.min(
    invoice.items.reduce((s, it) => s + lineValue(it), 0),
    Number(invoice.total)
  );
  const newTotal = Number(invoice.total) - value;
  // Refund only the paid amount that is above the reduced bill total.
  const refund = Math.max(Number(invoice.amount_paid) - newTotal, 0);

  const setQty = (it, v) => {
    const n = Math.max(0, Math.min(Number(v) || 0, left(it)));
    setQtys({ ...qtys, [it.id]: n || '' });
  };

  const setSerialSelected = (it, serialNo, checked) => {
    setSerialsByItem((current) => {
      const selected = current[it.id] || [];
      const next = checked
        ? [...selected, serialNo]
        : selected.filter((serial) => serial !== serialNo);
      return { ...current, [it.id]: next };
    });
  };

  // Send only chosen items; the backend rejects quantities or serials not sold.
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const items = invoice.items
      .filter((it) => returnQty(it) > 0)
      .map((it) => ({
        invoice_item_id: it.id,
        quantity: returnQty(it),
        ...(hasSerials(it) ? { serials: serialsByItem[it.id] || [] } : {}),
      }));
    if (items.length === 0) return setError('Enter a return quantity for at least one item');

    setSaving(true);
    try {
      await api.post(`/invoices/${invoice.id}/returns`, {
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
        <h2>Return items: {invoice.invoice_no}</h2>

        <form onSubmit={handleSubmit}>
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th className="num">Sold</th>
                <th className="num">Can return</th>
                <th className="num">Return qty</th>
                <th className="num">Value</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((it) => (
                <tr key={it.id}>
                  <td>{it.product_name}</td>
                  <td className="num">{it.quantity}</td>
                  <td className="num">{left(it)}</td>
                  <td className="num">
                    {hasSerials(it) ? (
                      <div>
                        {it.serial_rows
                          .filter((serial) => !serial.returned)
                          .map((serial) => {
                            const selected = (serialsByItem[it.id] || []).includes(
                              serial.serial_no
                            );
                            return (
                              <label key={serial.id} style={{ display: 'block' }}>
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  disabled={
                                    !selected && returnQty(it) >= left(it)
                                  }
                                  onChange={(e) =>
                                    setSerialSelected(it, serial.serial_no, e.target.checked)
                                  }
                                />
                                {serial.serial_no}
                              </label>
                            );
                          })}
                        <small>{returnQty(it)} selected</small>
                      </div>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        max={left(it)}
                        disabled={left(it) === 0}
                        value={qtys[it.id] || ''}
                        onChange={(e) => setQty(it, e.target.value)}
                        style={{ width: 80 }}
                      />
                    )}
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
              <span>Cash refund to customer</span>
              <span>{money(refund)}</span>
            </div>
            {refund > 0 && (
              <div className="bs-row bs-sub">
                <span>Refund method</span>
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