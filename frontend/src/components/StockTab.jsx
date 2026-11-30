import { useEffect, useState } from 'react';
import api from '../api/client';

const emptyForm = { product_id: '', warehouse_id: '', quantity: '' };

export default function StockTab() {
  const [stockRows, setStockRows] = useState([]);
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  // Load the stock table
  const loadStock = async () => {
    try {
      const res = await api.get('/stock');
      setStockRows(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

  // Load the lists for the two dropdowns
  const loadDropdowns = async () => {
    try {
      const [productRes, storeRes] = await Promise.all([
        api.get('/products'),
        api.get('/warehouses'),
      ]);
      setProducts(productRes.data);
      setStores(storeRes.data);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.product_id || !form.warehouse_id) {
      setError('Please select a product and a store');
      return;
    }

    try {
      await api.post('/stock', {
        product_id: Number(form.product_id),
        warehouse_id: Number(form.warehouse_id),
        quantity: Number(form.quantity),
      });
      setForm(emptyForm);
      loadStock();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // Load everything when this tab opens
  useEffect(() => {
    loadStock();
    loadDropdowns();
  }, []);

  return (
    <div>
      <h2>Add Stock</h2>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <select name="product_id" value={form.product_id} onChange={handleChange}>
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} - {p.name}
            </option>
          ))}
        </select>

        <select name="warehouse_id" value={form.warehouse_id} onChange={handleChange}>
          <option value="">Select store</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} - {s.name}
            </option>
          ))}
        </select>

        <input
          name="quantity"
          type="number"
          min="1"
          placeholder="Quantity to add"
          value={form.quantity}
          onChange={handleChange}
        />

        <button type="submit">Add Stock</button>
      </form>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      <h2>Stock by Store</h2>
      <table border="1" cellPadding="6" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Product</th>
            <th>Store</th>
            <th>Quantity</th>
          </tr>
        </thead>
        <tbody>
          {stockRows.map((s) => (
            <tr key={s.id}>
              <td>{s.sku}</td>
              <td>{s.name}</td>
              <td>{s.warehouse}</td>
              <td>{s.quantity}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}