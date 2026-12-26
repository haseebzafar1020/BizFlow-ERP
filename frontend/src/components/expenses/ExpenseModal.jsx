// This modal creates or edits one dated shop expense.
// It calls /api/expenses and keeps the form values, save state, and error locally.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { ymd } from '../../utils/dates';

// Pass an expense to edit it; pass null to add one. Close and save use parent callbacks.
export default function ExpenseModal({ expense, categories, onClose, onSaved }) {
  const editing = Boolean(expense);
  const [date, setDate] = useState(expense?.expense_date || ymd(new Date()));
  const [category, setCategory] = useState(expense?.category || '');
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '');
  const [method, setMethod] = useState(expense?.method || 'cash');
  const [note, setNote] = useState(expense?.note || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Let Escape close this dialog, and remove the listener when it leaves the page.
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // POST a new expense or PUT the existing one, then let the parent refresh its list.
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!category.trim()) return setError('Choose or type a category');
    if (!(Number(amount) > 0)) return setError('Amount must be above 0');

    const body = {
      expense_date: date,
      category: category.trim(),
      amount: Number(amount),
      method,
      note,
    };

    setSaving(true);
    try {
      if (editing) await api.put(`/expenses/${expense.id}`, body);
      else await api.post('/expenses', body);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the expense');
    } finally {
      setSaving(false);
    }
  };

  // Render outside the page layout so the backdrop covers the full window.
  return createPortal(
    <div className="modal-backdrop">
      <div className="modal">
        <h2>{editing ? 'Edit expense' : 'New expense'}</h2>

        <form onSubmit={handleSubmit} className="form-grid">
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>

          <label>
            Category
            <input
              list="expense-categories"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Rent, Electricity, Salary..."
              autoFocus
              required
            />
            <datalist id="expense-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label>
            Amount
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>

          <label>
            Paid with
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="jazzcash">JazzCash</option>
              <option value="easypaisa">Easypaisa</option>
            </select>
          </label>

          <label>
            Note (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save'}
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
