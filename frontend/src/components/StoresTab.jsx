import { useEffect, useState } from 'react';
import api from '../api/client';

const emptyForm = { name: '', code: '', address: '' };

export default function StoresTab() {
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  // Edit mode: which row is being edited, and its new values
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);

  const load = async () => {
    try {
      const res = await api.get('/warehouses');
      setStores(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

  // ---------- Add ----------
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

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

  // ---------- Edit ----------
  const startEdit = (store) => {
    setError('');
    setEditingId(store.id);
    setEditForm({
      name: store.name,
      code: store.code,
      address: store.address || '',
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm(emptyForm);
  };

  const handleEditChange = (e) => {
    setEditForm({ ...editForm, [e.target.name]: e.target.value });
  };

  const saveEdit = async (id) => {
    setError('');
    try {
      await api.put(`/warehouses/${id}`, editForm);
      cancelEdit();
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Delete ----------
  const handleDelete = async (store) => {
    if (!window.confirm(`Delete store "${store.name}"?`)) return;

    setError('');
    try {
      await api.delete(`/warehouses/${store.id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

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
          <li key={s.id} style={{ marginBottom: 8 }}>
            {editingId === s.id ? (
              <>
                <input
                  name="name"
                  placeholder="Store name"
                  value={editForm.name}
                  onChange={handleEditChange}
                />
                <input
                  name="code"
                  placeholder="Code"
                  value={editForm.code}
                  onChange={handleEditChange}
                />
                <input
                  name="address"
                  placeholder="Address"
                  value={editForm.address}
                  onChange={handleEditChange}
                />
                <button onClick={() => saveEdit(s.id)}>Save</button>
                <button onClick={cancelEdit}>Cancel</button>
              </>
            ) : (
              <>
                {s.code} - {s.name}
                {s.address ? ` (${s.address})` : ''}{' '}
                <button onClick={() => startEdit(s)}>Edit</button>
               <button className="danger" onClick={() => handleDelete(s)}>Delete</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}