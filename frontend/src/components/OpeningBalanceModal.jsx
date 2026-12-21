import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../api/client';
import { money } from '../utils/money';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
};

export default function OpeningBalanceModal({
  name,
  balanceUrl,
  createUrl,
  onClose,
  onSaved,
}) {
  const [balance, setBalance] = useState(null);
  const [amount, setAmount] = useState('');
  const [asOfDate, setAsOfDate] = useState(today);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadBalance = async () => {
    try {
      const response = await api.get(balanceUrl);
      setBalance(Number(response.data.balance ?? response.data.due ?? 0));
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load the current balance');
    }
  };

  useEffect(() => {
    loadBalance();
  }, [balanceUrl]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
      setError('Enter an amount above 0 with no more than 2 decimal places');
      return;
    }

    setSaving(true);
    try {
      await api.post(createUrl, { amount: value, as_of_date: asOfDate, note });
      setAmount('');
      setNote('');
      await loadBalance();
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the opening balance');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <h2>Opening balance: {name}</h2>
        <p className="muted">
          Current balance:{' '}
          <strong>{balance === null ? 'Loading...' : money(balance)}</strong>
        </p>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="opening-amount">Amount</label>
            <input
              id="opening-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="opening-date">As-of date</label>
            <input
              id="opening-date"
              type="date"
              value={asOfDate}
              max={today()}
              onChange={(event) => setAsOfDate(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="opening-note">Note</label>
            <input
              id="opening-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          {error && <p className="error-text">{error}</p>}
          <div className="modal-actions">
            <button type="submit" disabled={saving || balance === null}>
              {saving ? 'Saving...' : 'Save opening balance'}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Close
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
