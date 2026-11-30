import { useEffect, useState } from 'react';
import api from '../api/client';

export default function Inventory() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  // Load categories from the backend
  const loadCategories = async () => {
    try {
      const res = await api.get('/categories');
      setCategories(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  // Runs when the user clicks Add
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      await api.post('/categories', { name });
      setName('');
      loadCategories();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  return (
    <div style={{ padding: 20 }}>
      <h1>Inventory</h1>

      <h2>Categories</h2>

      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Category name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      <ul>
        {categories.map((c) => (
          <li key={c.id}>{c.name}</li>
        ))}
      </ul>
    </div>
  );
}