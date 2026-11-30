import { useEffect, useState } from 'react';
import api from '../api/client';

export default function Inventory() {
  // ---------- Categories ----------
  const [categories, setCategories] = useState([]);
  const [categoryName, setCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');

  const loadCategories = async () => {
    try {
      const res = await api.get('/categories');
      setCategories(res.data);
    } catch (err) {
      setCategoryError(err.message);
    }
  };

  const handleCategorySubmit = async (e) => {
    e.preventDefault();
    setCategoryError('');
    try {
      await api.post('/categories', { name: categoryName });
      setCategoryName('');
      loadCategories();
    } catch (err) {
      setCategoryError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Stores (warehouses) ----------
  const [warehouses, setWarehouses] = useState([]);
  const [storeForm, setStoreForm] = useState({ name: '', code: '', address: '' });
  const [storeError, setStoreError] = useState('');

  const loadWarehouses = async () => {
    try {
      const res = await api.get('/warehouses');
      setWarehouses(res.data);
    } catch (err) {
      setStoreError(err.message);
    }
  };

  // One handler for all three inputs. The input "name" must match the key.
  const handleStoreChange = (e) => {
    setStoreForm({ ...storeForm, [e.target.name]: e.target.value });
  };

  const handleStoreSubmit = async (e) => {
    e.preventDefault();
    setStoreError('');
    try {
      await api.post('/warehouses', storeForm);
      setStoreForm({ name: '', code: '', address: '' });
      loadWarehouses();
    } catch (err) {
      setStoreError(err.response?.data?.message || err.message);
    }
  };

  // Load both lists when the page opens
  useEffect(() => {
    loadCategories();
    loadWarehouses();
  }, []);

  return (
    <div style={{ padding: 20 }}>
      <h1>Inventory</h1>

      {/* Categories */}
      <h2>Categories</h2>
      <form onSubmit={handleCategorySubmit}>
        <input
          type="text"
          placeholder="Category name"
          value={categoryName}
          onChange={(e) => setCategoryName(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>
      {categoryError && <p style={{ color: 'red' }}>{categoryError}</p>}
      <ul>
        {categories.map((c) => (
          <li key={c.id}>{c.name}</li>
        ))}
      </ul>

      {/* Stores */}
      <h2>Stores</h2>
      <form onSubmit={handleStoreSubmit}>
        <input
          type="text"
          name="name"
          placeholder="Store name"
          value={storeForm.name}
          onChange={handleStoreChange}
        />
        <input
          type="text"
          name="code"
          placeholder="Code (example: MAIN)"
          value={storeForm.code}
          onChange={handleStoreChange}
        />
        <input
          type="text"
          name="address"
          placeholder="Address (optional)"
          value={storeForm.address}
          onChange={handleStoreChange}
        />
        <button type="submit">Add</button>
      </form>
      {storeError && <p style={{ color: 'red' }}>{storeError}</p>}
      <ul>
        {warehouses.map((w) => (
          <li key={w.id}>
            {w.code} - {w.name}
          </li>
        ))}
      </ul>
    </div>
  );
}