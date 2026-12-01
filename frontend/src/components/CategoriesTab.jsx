import { useEffect, useState } from 'react';
import api from '../api/client';

export default function CategoriesTab() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  // Edit mode: which row is being edited, and the new text
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');

  const load = async () => {
    try {
      const res = await api.get('/categories');
      setCategories(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

  // ---------- Add ----------
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/categories', { name });
      setName('');
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Edit ----------
  const startEdit = (category) => {
    setError('');
    setEditingId(category.id);
    setEditName(category.name);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditName('');
  };

  const saveEdit = async (id) => {
    setError('');
    try {
      await api.put(`/categories/${id}`, { name: editName });
      cancelEdit();
      load();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Delete ----------
  const handleDelete = async (category) => {
    if (!window.confirm(`Delete "${category.name}"?`)) return;

    setError('');
    try {
      await api.delete(`/categories/${category.id}`);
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
      <h2>Categories</h2>

      <form onSubmit={handleSubmit}>
        <input
          placeholder="Category name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      <ul>
        {categories.map((c) => (
          <li key={c.id} style={{ marginBottom: 6 }}>
            {editingId === c.id ? (
              <>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
                <button onClick={() => saveEdit(c.id)}>Save</button>
                <button onClick={cancelEdit}>Cancel</button>
              </>
            ) : (
              <>
                {c.name}{' '}
                <button onClick={() => startEdit(c)}>Edit</button>
                <button className="danger" onClick={() => handleDelete(c)}>Delete</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}