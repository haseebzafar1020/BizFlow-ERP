// This small modal adds a product without leaving the purchase form.
// It calls category and product APIs, then gives the saved product to its parent.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';

// Save a product's name, SKU, category, and prices, then return it to the purchase form.
export default function QuickProductModal({ onClose, onCreated }) {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category_id: '',
    cost_price: '',
    selling_price: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Load category choices and select the first category when one is available.
    api.get('/categories').then((res) => {
      setCategories(res.data);
      setForm((f) => ({ ...f, category_id: res.data[0]?.id || '' }));
    });
  }, []);

  useEffect(() => {
    // Let Escape close the dialog and remove the key listener when it closes.
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // POST the product and return it to the parent so it can be added to the bill.
  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!form.name.trim() || !form.sku.trim()) return setError('Name and SKU are required');

    setSaving(true);
    setError('');
    try {
      const res = await api.post('/products', {
        name: form.name.trim(),
        sku: form.sku.trim(),
        category_id: form.category_id ? Number(form.category_id) : undefined,
        cost_price: Number(form.cost_price || 0),
        selling_price: Number(form.selling_price || 0),
      });
      onCreated(res.data?.product || res.data, form.sku.trim());
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create the product');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" style={{ zIndex: 200 }}>
      <div className="modal">
        <h2>New product</h2>
        <form onSubmit={handleSubmit}>
          <label>
            Name
            <input name="name" value={form.name} onChange={handleChange} autoFocus />
          </label>
          <label>
            SKU
            <input name="sku" value={form.sku} onChange={handleChange} />
          </label>
          <label>
            Category
            <select name="category_id" value={form.category_id} onChange={handleChange}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="two-cols">
            <label>
              Cost price
              <input
                type="number"
                min="0"
                step="0.01"
                name="cost_price"
                value={form.cost_price}
                onChange={handleChange}
              />
            </label>
            <label>
              Selling price
              <input
                type="number"
                min="0"
                step="0.01"
                name="selling_price"
                value={form.selling_price}
                onChange={handleChange}
              />
            </label>
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save product'}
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