// This modal records a payment from a customer against their unpaid invoices.
// It calls customer balance and payment APIs; state holds amount, method, result, and errors.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { money } from './InvoicesTab';

// Validate the amount, POST the payment, and tell the parent to refresh its ledger.
export default function ReceivePaymentModal({ customerId, customerName, onClose, onSaved }) {
  const [balance, setBalance] = useState(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    // GET the current customer balance before allowing the payment form to save.
    let ignore = false;
    api
      .get(`/invoices/customer/${customerId}/balance`)
      .then((response) => {
        if (!ignore) setBalance(Number(response.data.balance));
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.response?.data?.error || 'Could not load the current balance');
        }
      });
    return () => {
      ignore = true;
    };
  }, [customerId]);

  // Check that payment is positive, has cents precision, and does not exceed the due.
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
      setError('Enter an amount above 0 with no more than 2 decimal places');
      return;
    }
    if (value > balance) {
      setError('Amount is more than the balance');
      return;
    }

    setSaving(true);
    try {
      const response = await api.post(`/invoices/customer/${customerId}/payments`, {
        amount: value,
        method,
        note: note.trim(),
      });
      setResult(response.data);
      setBalance(Number(response.data.due_after));
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the payment');
    } finally {
      setSaving(false);
    }
  };

  const amountApplied = result?.applied?.reduce(
    (total, payment) => total + Number(payment.amount),
    0
  );

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <h2>Receive payment: {customerName}</h2>
        {result ? (
          <>
            <p>Applied: <strong>{money(amountApplied)}</strong></p>
            <p>New balance: <strong>{money(result.due_after)}</strong></p>
            <div className="modal-actions">
              <button type="button" onClick={onClose}>Close</button>
            </div>
          </>
        ) : (
          <>
            <p className="muted">
              Current balance: <strong>{balance === null ? 'Loading...' : money(balance)}</strong>
            </p>
            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="receive-payment-amount">Amount</label>
                <input
                  id="receive-payment-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="receive-payment-method">Method</label>
                <select
                  id="receive-payment-method"
                  value={method}
                  onChange={(event) => setMethod(event.target.value)}
                >
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="jazzcash">JazzCash</option>
                  <option value="easypaisa">Easypaisa</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="receive-payment-note">Note (optional)</label>
                <input
                  id="receive-payment-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
              {error && <p className="error-text">{error}</p>}
              <div className="modal-actions">
                <button type="submit" disabled={saving || balance === null || balance <= 0}>
                  {saving ? 'Saving...' : 'Save payment'}
                </button>
                <button type="button" className="secondary" onClick={onClose} disabled={saving}>
                  Cancel
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
