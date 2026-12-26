// This small modal adds a customer without leaving the sale or customer page.
// It calls /api/customers and sends the saved customer back through `onCreated`.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';

// Save basic customer details and return the new record to the parent form.
export default function QuickCustomerModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '' });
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

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  // POST the customer's contact details, then return the new customer to the caller.
  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!form.name.trim()) return setError('Name is required');

    setSaving(true);
    setError('');
    try {
      const res = await api.post('/customers', {
        name: form.name.trim(),
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        address: form.address.trim() || undefined,
      });
      onCreated(res.data?.customer || res.data, form.name.trim());
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create the customer');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" style={{ zIndex: 200 }}>
      <div className="modal">
        <h2>New customer</h2>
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

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save customer'}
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