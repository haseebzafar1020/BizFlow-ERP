// This component lists products and manages product details and opening stock.
// It calls product, category, and warehouse APIs; `products`, forms, and `error`
// hold the table, dropdowns, and popup state.
import { useEffect, useState } from 'react';
import api from '../../api/client';

const emptyForm = {
  category_id: '',
  warehouse_id: '',
  name: '',
  sku: '',
  cost_price: '',
  selling_price: '',
  quantity: '',
};

// Show current products and an add popup or inline editor for the selected row.
export default function ProductsTab() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  // Is the Add Product popup open?
  const [showForm, setShowForm] = useState(false);

  // Edit mode: which row is being edited, and its new values
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});

  // GET /products refreshes rows after a product is added, edited, or hidden.
  const loadProducts = async () => {
    try {
      const res = await api.get('/products');
      setProducts(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

  // Load valid categories and warehouses for the product form.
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

  // POST product details and optional opening quantity to the selected warehouse.
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.category_id || !form.warehouse_id) {
      setError('Please select a category and a store');
      return;
    }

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
      setShowForm(false); // close the popup after saving
      loadProducts();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Edit ----------
  const startEdit = (p) => {
    setError('');
    setEditingId(p.id);
    setEditForm({
      category_id: p.category_id || '',
      name: p.name,
      sku: p.sku,
      description: p.description || '',
      cost_price: p.cost_price,
      selling_price: p.selling_price,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditForm({});
  };

  const handleEditChange = (e) => {
    setEditForm({ ...editForm, [e.target.name]: e.target.value });
  };

  // PUT replacement product details; editing does not change stock quantity.
  const saveEdit = async (id) => {
    setError('');
    try {
      await api.put(`/products/${id}`, {
        category_id: editForm.category_id ? Number(editForm.category_id) : null,
        name: editForm.name,
        sku: editForm.sku,
        description: editForm.description,
        cost_price: Number(editForm.cost_price),
        selling_price: Number(editForm.selling_price),
      });
      cancelEdit();
      loadProducts();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Delete ----------
  // Confirm before DELETE /products/:id; the backend hides the product from active lists.
  const handleDelete = async (p) => {
    if (!window.confirm(`Delete product "${p.name}"?`)) return;

    setError('');
    try {
      await api.delete(`/products/${p.id}`);
      loadProducts();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  useEffect(() => {
    // Load the table and both dropdowns when this tab first appears.
    loadProducts();
    loadDropdowns();
  }, []);

  return (
    <div>
      {/* Title and the Add Product button */}
      <div className="page-header">
        <h2>Products</h2>
        <button onClick={openForm}>+ Add Product</button>
      </div>

      {/* Errors from the table (edit, delete). Add errors show inside the popup. */}
      {error && !showForm && <p style={{ color: 'red' }}>{error}</p>}

      {/* ---------- Products table (always visible) ---------- */}
      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Name</th>
            <th>Category</th>
            <th>Cost</th>
            <th>Selling</th>
            <th>Total stock</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) =>
            editingId === p.id ? (
              <tr key={p.id}>
                <td>
                  <input name="sku" value={editForm.sku} onChange={handleEditChange} />
                </td>
                <td>
                  <input name="name" value={editForm.name} onChange={handleEditChange} />
                </td>
                <td>
                  <select
                    name="category_id"
                    value={editForm.category_id}
                    onChange={handleEditChange}
                  >
                    <option value="">No category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    name="cost_price"
                    type="number"
                    step="0.01"
                    value={editForm.cost_price}
                    onChange={handleEditChange}
                  />
                </td>
                <td>
                  <input
                    name="selling_price"
                    type="number"
                    step="0.01"
                    value={editForm.selling_price}
                    onChange={handleEditChange}
                  />
                </td>
                <td>{p.total_stock}</td>
                <td>
                  <button onClick={() => saveEdit(p.id)}>Save</button>
                  <button className="secondary" onClick={cancelEdit}>Cancel</button>
                </td>
              </tr>
            ) : (
              <tr key={p.id}>
                <td>{p.sku}</td>
                <td>{p.name}</td>
                <td>{p.category}</td>
                <td>{p.cost_price}</td>
                <td>{p.selling_price}</td>
                <td>{p.total_stock}</td>
                <td>
                  <button onClick={() => startEdit(p)}>Edit</button>
                  <button className="danger" onClick={() => handleDelete(p)}>Delete</button>
                </td>
              </tr>
            )
          )}
          {products.length === 0 && (
            <tr>
              <td colSpan="7">No products yet. Click "+ Add Product".</td>
            </tr>
          )}
        </tbody>
      </table>

      {/* This popup adds the product and optional opening stock in one request. */}
      {showForm && (
        <div className="modal-backdrop" onClick={closeForm}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add Product</h2>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 8 }}>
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

              {error && <p style={{ color: 'red', margin: 0 }}>{error}</p>}

              <div className="modal-actions">
                <button type="submit">Save Product</button>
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