import { useEffect, useState } from 'react';
import api from '../../api/client';

const emptyForm = { name: '', code: '', address: '' };

export default function StoresTab() {
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  // Is the Add Store popup open?
  const [showForm, setShowForm] = useState(false);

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

  // ---------- Open and close the popup ----------
  const openForm = () => {
    setError('');
    setForm(emptyForm);
    setShowForm(true);
  };

  const closeForm = () => {
    setError('');
    setShowForm(false);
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
      setShowForm(false);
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
      {/* Title and the Add button */}
      <div className="page-header">
        <h2>Stores</h2>
        <button onClick={openForm}>+ Add Store</button>
      </div>

      {error && !showForm && <p style={{ color: 'red' }}>{error}</p>}

      {/* ---------- List (always visible) ---------- */}
      <ul>
        {stores.map((s) => (
          <li key={s.id}>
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
                <button className="secondary" onClick={cancelEdit}>Cancel</button>
              </>
            ) : (
              <>
                <span>
                  {s.code} - {s.name}
                  {s.address ? ` (${s.address})` : ''}
                </span>
                <button onClick={() => startEdit(s)}>Edit</button>
                <button className="danger" onClick={() => handleDelete(s)}>Delete</button>
              </>
            )}
          </li>
        ))}
        {stores.length === 0 && <li>No stores yet. Click "+ Add Store".</li>}
      </ul>

      {/* ---------- Add Store popup ---------- */}
      {showForm && (
        <div className="modal-backdrop" onClick={closeForm}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add Store</h2>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 8 }}>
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

              {error && <p style={{ color: 'red', margin: 0 }}>{error}</p>}

              <div className="modal-actions">
                <button type="submit">Save Store</button>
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