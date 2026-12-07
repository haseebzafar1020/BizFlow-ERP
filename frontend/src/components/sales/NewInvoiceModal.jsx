import { useEffect, useState } from 'react';
import api from '../../api/client';
import { money } from './InvoicesTab';

const emptyItem = { product_id: '', quantity: 1, unit_price: '' };

export default function NewInvoiceModal({ onClose, onSaved }) {
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockMap, setStockMap] = useState({}); // product_id -> quantity in chosen store

  const [form, setForm] = useState({
    customer_id: '',
    warehouse_id: '',
    amount_paid: '',
    note: '',
  });
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Load dropdown data once
  useEffect(() => {
    const init = async () => {
      try {
        const [c, w, p] = await Promise.all([
          api.get('/customers'),
          api.get('/warehouses'),
          api.get('/products'),
        ]);
        setCustomers(c.data);
        setWarehouses(w.data);
        setProducts(p.data);
        setForm((f) => ({
          ...f,
          customer_id: c.data[0]?.id || '',
          warehouse_id: w.data[0]?.id || '',
        }));
      } catch {
        setError('Could not load customers, stores or products');
      }
    };
    init();
  }, []);

  // Load the stock of the chosen store
  useEffect(() => {
    if (!form.warehouse_id) return;
    api
      .get(`/stock/warehouse/${form.warehouse_id}`)
      .then((res) => {
        const map = {};
        res.data.forEach((s) => {
          map[s.product_id] = Number(s.quantity);
        });
        setStockMap(map);
      })
      .catch(() => setStockMap({}));
  }, [form.warehouse_id]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const updateItem = (index, field, value) => {
    setItems(items.map((it, i) => (i === index ? { ...it, [field]: value } : it)));
  };

  const addRow = () => setItems([...items, { ...emptyItem }]);
  const removeRow = (index) => setItems(items.filter((_, i) => i !== index));

  // Price used for a row: typed price, otherwise product selling price
  const priceOf = (it) => {
    if (it.unit_price !== '') return Number(it.unit_price);
    const p = products.find((x) => x.id === Number(it.product_id));
    return p ? Number(p.selling_price) : 0;
  };

  const lineTotal = (it) => priceOf(it) * Number(it.quantity || 0);
  const total = items.reduce((sum, it) => sum + (it.product_id ? lineTotal(it) : 0), 0);
  const paid = Number(form.amount_paid || 0);
  const balance = total - paid;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const filled = items.filter((it) => it.product_id);
    if (filled.length === 0) return setError('Add at least one product');
    if (paid > total) return setError('Amount paid is more than total');

    const payload = {
      customer_id: Number(form.customer_id),
      warehouse_id: Number(form.warehouse_id),
      amount_paid: paid,
      note: form.note,
      items: filled.map((it) => ({
        product_id: Number(it.product_id),
        quantity: Number(it.quantity),
        ...(it.unit_price !== '' && { unit_price: Number(it.unit_price) }),
      })),
    };

    setSaving(true);
    try {
      await api.post('/invoices', payload);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the invoice');
    } finally {
      setSaving(false);
    }
  };

  // Products already picked in other rows (hidden to avoid duplicates)
  const pickedIds = items.map((it) => Number(it.product_id));

  return (
    <div className="modal-backdrop">
      <div className="modal wide">
        <h2>New Invoice</h2>

        <form onSubmit={handleSubmit}>
          <div className="two-cols">
            <label>
              Customer
              <select name="customer_id" value={form.customer_id} onChange={handleChange} required>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Store
              <select name="warehouse_id" value={form.warehouse_id} onChange={handleChange} required>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <h3>Items</h3>
          {items.map((it, index) => (
            <div className="item-row" key={index}>
              <select
                value={it.product_id}
                onChange={(e) => updateItem(index, 'product_id', e.target.value)}
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    disabled={pickedIds.includes(p.id) && Number(it.product_id) !== p.id}
                  >
                    {p.name} ({p.sku}) - in stock: {stockMap[p.id] ?? 0}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="1"
                step="1"
                value={it.quantity}
                onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                title="Quantity"
              />

              <input
                type="number"
                min="0"
                step="0.01"
                placeholder={it.product_id ? String(priceOf(it)) : 'Price'}
                value={it.unit_price}
                onChange={(e) => updateItem(index, 'unit_price', e.target.value)}
                title="Unit price (leave empty for default)"
              />

              <span className="line-total">{it.product_id ? money(lineTotal(it)) : '-'}</span>

              <button
                type="button"
                className="danger"
                onClick={() => removeRow(index)}
                disabled={items.length === 1}
              >
                X
              </button>
            </div>
          ))}

          <button type="button" className="secondary" onClick={addRow}>
            + Add item
          </button>

          <div className="summary">
            <div>
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <label>
              Amount paid now
              <input
                type="number"
                name="amount_paid"
                min="0"
                step="0.01"
                value={form.amount_paid}
                onChange={handleChange}
              />
            </label>
            <div>
              <span>Balance</span>
              <strong>{money(balance < 0 ? 0 : balance)}</strong>
            </div>
          </div>

          <label>
            Note
            <input name="note" value={form.note} onChange={handleChange} />
          </label>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Invoice'}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}