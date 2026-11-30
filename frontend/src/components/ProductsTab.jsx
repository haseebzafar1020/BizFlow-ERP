import { useEffect, useState } from 'react';
import api from '../api/client';

const emptyForm = {
  category_id: '',
  warehouse_id: '',
  name: '',
  sku: '',
  cost_price: '',
  selling_price: '',
  quantity: '',
};

export default function ProductsTab() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  // Load the products table
  const loadProducts = async () => {
    try {
      const res = await api.get('/products');
      setProducts(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

  // Load the lists for the two dropdowns
  const loadDropdowns = async () => {
    try {
      const [catRes, storeRes] = await Promise.all([
        api.get('/categories'),
        api.get('/warehouses'),
      ]);
      setCategories(catRes.data);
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

    if (!form.category_id || !form.warehouse_id) {
      setError('Please select a category and a store');
      return;
    }

    // Inputs give text. The backend needs numbers.
    const body = {
      category_id: Number(form.category_id),
      warehouse_id: Number(form.warehouse_id),
      name: form.name,
      sku: form.sku,
      cost_price: Number(form.cost_price),
      selling_price: Number(form.selling_price),
      quantity: Number(form.quantity) || 0,
    };

    try {
      await api.post('/products', body);
      setForm(emptyForm);
      loadProducts();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // Load everything when this tab opens
  useEffect(() => {
    loadProducts();
    loadDropdowns();
  }, []);

  return (
    <div>
      <h2>Add Product</h2>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <select name="category_id" value={form.category_id} onChange={handleChange}>
          <option value="">Select category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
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

        <input name="name" placeholder="Product name" value={form.name} onChange={handleChange} />
        <input name="sku" placeholder="SKU (example: KEY-001)" value={form.sku} onChange={handleChange} />
        <input
          name="cost_price"
          type="number"
          step="0.01"
          placeholder="Cost price"
          value={form.cost_price}
          onChange={handleChange}
        />
        <input
          name="selling_price"
          type="number"
          step="0.01"
          placeholder="Selling price"
          value={form.selling_price}
          onChange={handleChange}
        />
        <input
          name="quantity"
          type="number"
          placeholder="Opening quantity"
          value={form.quantity}
          onChange={handleChange}
        />

        <button type="submit">Save Product</button>
      </form>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      <h2>Products</h2>
      <table border="1" cellPadding="6" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Name</th>
            <th>Category</th>
            <th>Cost</th>
            <th>Selling</th>
            <th>Total stock</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <td>{p.sku}</td>
              <td>{p.name}</td>
              <td>{p.category}</td>
              <td>{p.cost_price}</td>
              <td>{p.selling_price}</td>
              <td>{p.total_stock}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}