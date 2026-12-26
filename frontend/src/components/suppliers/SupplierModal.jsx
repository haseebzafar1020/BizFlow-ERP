// This modal adds or edits supplier contact details and an optional opening due.
// It calls /api/suppliers; `supplier` selects edit mode and `form` holds the fields.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';

// Save the supplier and notify the parent; opening due is only sent when adding one.
export default function SupplierModal({ supplier, onClose, onSaved }) {
  const editing = !!supplier;
  const [form, setForm] = useState({
    name: supplier?.name || '',
    phone: supplier?.phone || '',
    email: supplier?.email || '',
    address: supplier?.address || '',
    opening_balance: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Let Escape close the dialog and remove the key listener when it closes.
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // POST a new supplier or PUT edits, then tell the parent to refresh.
  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!form.name.trim()) return setError('Name is required');

    const body = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
    };
    if (!editing && form.opening_balance !== '') {
      body.opening_balance = Number(form.opening_balance);
    }

    setSaving(true);
    setError('');
    try {
      const res = editing
        ? await api.put(`/suppliers/${supplier.id}`, body)
        : await api.post('/suppliers', body);
      onSaved(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the supplier');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" style={{ zIndex: 200 }}>
      <div className="modal">
        <h2>{editing ? 'Edit supplier' : 'New supplier'}</h2>
        <form onSubmit={handleSubmit}>
          <label>
            Name
            <input name="name" value={form.name} onChange={handleChange} autoFocus />
          </label>
          <label>
            Phone (optional)
            <input name="phone" value={form.phone} onChange={handleChange} />
          </label>
          <label>
            Email (optional)
            <input type="email" name="email" value={form.email} onChange={handleChange} />
          </label>
          <label>
            Address (optional)
            <input name="address" value={form.address} onChange={handleChange} />
          </label>
          {!editing && (
            <label>
              Opening balance (optional)
              <input
                type="number"
                min="0"
                step="0.01"
                name="opening_balance"
                value={form.opening_balance}
                onChange={handleChange}
              />
            </label>
          )}

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save supplier'}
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