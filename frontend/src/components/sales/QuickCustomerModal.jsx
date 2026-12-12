import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';

export default function QuickCustomerModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) return setError('Name is required');

    setSaving(true);
    setError('');
    try {
      const res = await api.post('/customers', {
        name: name.trim(),
        phone: phone.trim() || undefined,
      });
      onCreated(res.data?.customer || res.data, name.trim());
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
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <label>
            Phone (optional)
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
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