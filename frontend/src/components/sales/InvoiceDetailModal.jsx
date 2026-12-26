// This modal shows one sales invoice, its payments, returns, and print view.
// It calls invoice detail, payment, cancel, and due-date APIs; local state tracks
// the bill, payment form, return dialog, and print options.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { money, statusOf } from './InvoicesTab';
import ReturnModal from './ReturnModal';
import { SHOP } from '../../config/shop';
import { PRINT_MODES, getPrintMode, setPrintMode, printBill } from '../../utils/printSettings';

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const serialText = (it) =>
  it.serials
    .map((serial) => {
      const returned = it.serial_rows?.find(
        (row) => row.serial_no.toLowerCase() === serial.toLowerCase()
      )?.returned;
      return `${serial}${returned ? ' (returned)' : ''}`;
    })
    .join(', ');

// Load the selected invoice and let the parent know after a saved bill change.
export default function InvoiceDetailModal({ id, autoPrint = false, onClose, onChanged }) {
  const [invoice, setInvoice] = useState(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [dueInput, setDueInput] = useState('');
  const [error, setError] = useState('');
  const [showReturn, setShowReturn] = useState(false);
  const [printMode, setMode] = useState(getPrintMode());
  const printedOnce = useRef(false);
  const [showDetail, setShowDetail] = useState(false);

  // GET /invoices/:id refreshes the detail and due date after changes.
  const load = async () => {
    try {
      const res = await api.get(`/invoices/${id}`);
      setInvoice(res.data);
      setDueInput(res.data.due_date || '');
    } catch {
      setError('Could not load the invoice');
    }
  };

  useEffect(() => {
    // Load the invoice whenever the selected row changes.
    load();
  }, [id]);

  // Print once, right after a new bill is saved
  useEffect(() => {
    // Print the newly saved invoice once, not on every state refresh.
    if (autoPrint && invoice && !printedOnce.current) {
      printedOnce.current = true;
      setTimeout(() => printBill(getPrintMode()), 400);
    }
  }, [autoPrint, invoice]);

  // Esc closes the popup
  useEffect(() => {
    // Keep Escape from closing the invoice while its return dialog is open.
    const onKey = (e) => {
      if (e.key === 'Escape' && !showReturn && !e.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showReturn, onClose]);

  // POST a customer payment, then refresh both the invoice and its parent list.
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

  // Confirm before cancellation; the server restores stock and records any refund.
  const handleCancel = async () => {
    const paidNow = Number(invoice?.amount_paid || 0);
    const msg = opening
      ? 'Cancel this opening balance?'
      : paidNow > 0
        ? `Cancel this invoice? Stock will be returned and ${money(paidNow)} will be refunded (${method}).`
        : 'Cancel this invoice? Stock will be returned.';
    if (!window.confirm(msg)) return;
    setError('');
    try {
      await api.post(`/invoices/${id}/cancel`, { refund_method: method });
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not cancel the invoice');
    }
  };

  // PUT the due date and reload so the invoice shows the saved value.
  const saveDue = async (value) => {
    setError('');
    try {
      await api.put(`/invoices/${id}/due-date`, { due_date: value || null });
      await load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the due date');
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
  const opening = invoice.is_opening;
  const prev = Number(invoice.previous_balance || 0);
  const payable = Number(invoice.total) + prev;
  const receivedAtSale = Number(invoice.previous_paid || 0) + Number(invoice.amount_paid);
  const appliedOld = Number(invoice.previous_paid || 0);
  const appliedNew = Number(invoice.amount_paid || 0);
  const remainingNew = Number(invoice.total) - appliedNew;
  const remainingOld = prev - appliedOld;
  const remainingAll = payable - receivedAtSale;
  const cancelled = invoice.status === 'cancelled';
  const shownStatus = statusOf(invoice);

  const todayStr = ymd(new Date());
  const overdue =
    invoice.due_date && ['unpaid', 'partial'].includes(invoice.status) && invoice.due_date < todayStr;

  // Warranty end date of a line
  const warrantyEnd = (months) => {
    const d = new Date(invoice.created_at);
    d.setMonth(d.getMonth() + months);
    return d;
  };

  return createPortal(
    <>
      <div className="modal-backdrop">
        <div className="modal wide">
          {/* Shop header: visible only when printing A4 */}
          <div className="print-only print-header">
            <h1>{SHOP.name}</h1>
            <p>{SHOP.address}</p>
            <p>Phone: {SHOP.phone}</p>
          </div>

          <h2>
            {opening ? 'Opening balance' : invoice.invoice_no}{' '}
            <span className={`badge ${shownStatus}`}>{shownStatus}</span>
          </h2>

          <p className="muted">
            {new Date(invoice.created_at).toLocaleString()} | Customer:{' '}
            <strong>{invoice.customer_name}</strong> | Store:{' '}
            <strong>{invoice.warehouse_name}</strong>
          </p>
          {invoice.due_date && (
            <p className={overdue ? 'overdue-text' : 'muted'}>
              Payment ki tareekh: <strong>{invoice.due_date}</strong>
              {overdue && ' (late ho chuki)'}
            </p>
          )}
          {invoice.note && <p>Note: {invoice.note}</p>}

          {opening ? (
            <p className="muted">Opening balance from before the software was used.</p>
          ) : invoice.items.length > 0 ? (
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
                {invoice.items.map((it) => {
                  const end = it.warranty_months > 0 ? warrantyEnd(it.warranty_months) : null;
                  const inWarranty = end && end >= new Date();
                  return (
                    <tr key={it.id}>
                      <td>
                        {it.product_name} ({it.sku})
                        {it.serials?.length > 0 && (
                          <div className="item-note">S/N: {serialText(it)}</div>
                        )}
                        {end && (
                          <div className="item-note">
                            Warranty: {it.warranty_months} month, {end.toLocaleDateString()} tak{' '}
                            <span className={inWarranty ? 'badge paid' : 'badge unpaid'}>
                              {inWarranty ? 'chal rahi hai' : 'khatam'}
                            </span>
                          </div>
                        )}
                      </td>
                      <td>{it.quantity}</td>
                      <td>{money(it.unit_price)}</td>
                      <td>{money(it.line_total)}</td>
                      <td>{it.returned_qty > 0 ? it.returned_qty : '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}

<div className="bill-summary">
  <div className="bs-row">
    <span>{opening ? 'Opening balance' : 'This bill'}</span>
    <span>{money(invoice.total)}</span>
  </div>

  {prev > 0 && (
    <div className="bs-row">
      <span>Previous balance</span>
      <span>{money(prev)}</span>
    </div>
  )}

  <div className="bs-row bs-total">
    <span>Total</span>
    <span>{money(payable)}</span>
  </div>

  <div className="bs-row bs-received">
    <span>Received</span>
    <span>{money(receivedAtSale)}</span>
  </div>

  <div className="bs-divider" />

  <div className="bs-row bs-due">
    <span>Remaining</span>
    <span>{cancelled ? '-' : money(remainingAll)}</span>
  </div>

  <button
    type="button"
    className="link-btn no-print"
    onClick={() => setShowDetail(!showDetail)}
  >
    {showDetail ? '- Hide details' : '+ Show details'}
  </button>

  {showDetail && (
    <>
      {Number(invoice.discount) > 0 && (
        <>
          <div className="bs-row bs-sub">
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
      {!cancelled && prev > 0 && (
        <>
          <div className="bs-row bs-sub">
            <span>Remaining on this bill</span>
            <span>{money(remainingNew)}</span>
          </div>
          <div className="bs-row bs-sub">
            <span>Remaining on old bills</span>
            <span>{money(remainingOld)}</span>
          </div>
        </>
      )}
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

          {canPay && (
            <div className="due-row no-print">
              <label>
                Payment ki tareekh (due date)
                <input type="date" value={dueInput} onChange={(e) => setDueInput(e.target.value)} />
              </label>
              <button
                type="button"
                className="secondary"
                onClick={() => saveDue(dueInput)}
                disabled={dueInput === (invoice.due_date || '')}
              >
                Save date
              </button>
              {invoice.due_date && (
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
            <select
              className="method-select"
              value={printMode}
              onChange={(e) => {
                setMode(e.target.value);
                setPrintMode(e.target.value);
              }}
              title="Print format"
            >
              {PRINT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => printBill(printMode)}>
              Print
            </button>
            {!cancelled && !opening && invoice.items.length > 0 && (
              <button type="button" className="secondary" onClick={() => setShowReturn(true)}>
                Return items
              </button>
            )}
            {!cancelled && (!opening || Number(invoice.amount_paid) === 0) && (
              <button className="danger" onClick={handleCancel}>
                {opening ? 'Cancel opening balance' : 'Cancel invoice'}
              </button>
            )}
            <button className="secondary" onClick={onClose}>
              Close (Esc)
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
      </div>

      {/* Thermal receipt: hidden on screen, used only for 58mm / 80mm printing */}
      <div className="receipt-print" data-width={printMode === '58' ? '58' : '80'}>
        <div className="r-center r-bold r-big">{SHOP.name}</div>
        <div className="r-center">{SHOP.address}</div>
        <div className="r-center">Tel: {SHOP.phone}</div>
        <div className="r-line" />
        <div>{opening ? 'Opening balance' : `Bill: ${invoice.invoice_no}`}</div>
        <div>Date: {new Date(invoice.created_at).toLocaleString()}</div>
        <div>Customer: {invoice.customer_name}</div>
        <div className="r-line" />

        {invoice.items.map((it) => (
          <div key={it.id} className="r-item">
            <div>{it.product_name}</div>
            {it.serials?.length > 0 && <div>S/N: {serialText(it)}</div>}
            {it.warranty_months > 0 && (
              <div>
                Warranty: {it.warranty_months} month ({warrantyEnd(it.warranty_months).toLocaleDateString()})
              </div>
            )}
            <div className="r-row">
              <span>
                {it.quantity} x {money(it.unit_price)}
              </span>
              <span>{money(it.line_total)}</span>
            </div>
          </div>
        ))}

        <div className="r-line" />

        {Number(invoice.discount) > 0 && (
          <>
            <div className="r-row">
              <span>Subtotal</span>
              <span>{money(invoice.subtotal)}</span>
            </div>
            <div className="r-row">
              <span>Discount</span>
              <span>- {money(invoice.discount)}</span>
            </div>
          </>
        )}
        {Number(invoice.returned_amount) > 0 && (
          <div className="r-row">
            <span>Returned</span>
            <span>- {money(invoice.returned_amount)}</span>
          </div>
        )}
        <div className="r-row r-bold">
          <span>Total</span>
          <span>{money(invoice.total)}</span>
        </div>
        {prev > 0 && (
          <>
            <div className="r-row">
              <span>Previous balance</span>
              <span>{money(prev)}</span>
            </div>
            <div className="r-row r-bold">
              <span>Total payable</span>
              <span>{money(payable)}</span>
            </div>
          </>
        )}
        <div className="r-row">
          <span>Received</span>
          <span>{money(receivedAtSale)}</span>
        </div>
        <div className="r-row r-bold">
          <span>Balance</span>
          <span>{cancelled ? '-' : money(remainingAll)}</span>
        </div>
        {invoice.due_date && !cancelled && <div>Payment date: {invoice.due_date}</div>}

        <div className="r-line" />
        <div className="r-center">Thank you!</div>
      </div>
    </>,
    document.body
  );
}