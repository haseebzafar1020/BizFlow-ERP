import { useEffect, useState } from 'react';
import api from '../api/client';

const emptyForm = { name: '', code: '', address: '' };

export default function StoresTab() {
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  // Load the list from the backend
  const load = async () => {
    try {
      const res = await api.get('/warehouses');
      setStores(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

  // One handler for all three inputs.
  // The input "name" must match the key in the form.
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  // Runs when the user clicks Add
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/warehouses', form);
      setForm(emptyForm);
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // Load the list when this tab opens
  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      <h2>Stores</h2>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <input
          name="name"
          placeholder="Store name"
          value={form.name}
          onChange={handleChange}
        />
        <input
          name="code"
          placeholder="Code (example: MAIN)"
          value={form.code}
          onChange={handleChange}
        />
        <input
          name="address"
          placeholder="Address (optional)"
          value={form.address}
          onChange={handleChange}
        />
        <button type="submit">Add Store</button>
      </form>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      <ul>
        {stores.map((s) => (
          <li key={s.id}>
            {s.code} - {s.name}
          </li>
        ))}
      </ul>
    </div>
  );
}