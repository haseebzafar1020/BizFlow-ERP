import { useEffect, useState } from 'react';
import api from '../../api/client';

export default function CategoriesTab() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  // Is the Add Category popup open?
  const [showForm, setShowForm] = useState(false);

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

  // ---------- Open and close the popup ----------
  const openForm = () => {
    setError('');
    setName('');
    setShowForm(true);
  };

  const closeForm = () => {
    setError('');
    setShowForm(false);
  };

  // ---------- Add ----------
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/categories', { name });
      setShowForm(false);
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
      {/* Title and the Add button */}
      <div className="page-header">
        <h2>Categories</h2>
        <button onClick={openForm}>+ Add Category</button>
      </div>

      {error && !showForm && <p style={{ color: 'red' }}>{error}</p>}

      {/* ---------- List (always visible) ---------- */}
      <ul>
        {categories.map((c) => (
          <li key={c.id}>
            {editingId === c.id ? (
              <>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} />
                <button onClick={() => saveEdit(c.id)}>Save</button>
                <button className="secondary" onClick={cancelEdit}>Cancel</button>
              </>
            ) : (
              <>
                {c.name}
                <button onClick={() => startEdit(c)}>Edit</button>
                <button className="danger" onClick={() => handleDelete(c)}>Delete</button>
              </>
            )}
          </li>
        ))}
        {categories.length === 0 && <li>No categories yet. Click "+ Add Category".</li>}
      </ul>

      {/* ---------- Add Category popup ---------- */}
      {showForm && (
        <div className="modal-backdrop" onClick={closeForm}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add Category</h2>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 8 }}>
              <input
                placeholder="Category name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />

              {error && <p style={{ color: 'red', margin: 0 }}>{error}</p>}

              <div className="modal-actions">
                <button type="submit">Save Category</button>
                <button type="button" className="secondary" onClick={closeForm}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}