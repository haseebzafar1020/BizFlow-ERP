import { useEffect, useState } from 'react';
import api from '../api/client';

const emptyAddForm = { product_id: '', warehouse_id: '', quantity: '' };
const emptyAdjustForm = { product_id: '', warehouse_id: '', new_quantity: '', reason: '' };
const emptyTransferForm = {
  product_id: '',
  from_warehouse_id: '',
  to_warehouse_id: '',
  quantity: '',
  note: '',
};

export default function StockTab() {
  const [stockRows, setStockRows] = useState([]);
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [addForm, setAddForm] = useState(emptyAddForm);
  const [adjustForm, setAdjustForm] = useState(emptyAdjustForm);
  const [transferForm, setTransferForm] = useState(emptyTransferForm);

  const loadStock = async () => {
    try {
      const res = await api.get('/stock');
      setStockRows(res.data);
    } catch (err) {
      setError(err.message);
    }
  };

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

  // ---------- Add Stock ----------
  const handleAddChange = (e) => {
    setAddForm({ ...addForm, [e.target.name]: e.target.value });
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!addForm.product_id || !addForm.warehouse_id) {
      setError('Please select a product and a store');
      return;
    }

    try {
      await api.post('/stock', {
        product_id: Number(addForm.product_id),
        warehouse_id: Number(addForm.warehouse_id),
        quantity: Number(addForm.quantity),
      });
      setAddForm(emptyAddForm);
      setMessage('Stock added');
      loadStock();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Adjust Stock ----------
  const handleAdjustChange = (e) => {
    setAdjustForm({ ...adjustForm, [e.target.name]: e.target.value });
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!adjustForm.product_id || !adjustForm.warehouse_id) {
      setError('Please select a product and a store');
      return;
    }
    if (adjustForm.new_quantity === '') {
      setError('Please enter the new quantity');
      return;
    }

    try {
      const res = await api.post('/stock/adjust', {
        product_id: Number(adjustForm.product_id),
        warehouse_id: Number(adjustForm.warehouse_id),
        new_quantity: Number(adjustForm.new_quantity),
        reason: adjustForm.reason,
      });

      const { old_quantity, new_quantity, change } = res.data;
      setMessage(
        `Adjusted: ${old_quantity} -> ${new_quantity} (change ${change > 0 ? '+' : ''}${change})`
      );
      setAdjustForm(emptyAdjustForm);
      loadStock();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Transfer Stock ----------
  const handleTransferChange = (e) => {
    setTransferForm({ ...transferForm, [e.target.name]: e.target.value });
  };

  // How many pieces the "from" store has (shown under the form)
  const availableInFromStore = stockRows.find(
    (s) =>
      String(s.product_id) === String(transferForm.product_id) &&
      String(s.warehouse_id) === String(transferForm.from_warehouse_id)
  )?.quantity;

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!transferForm.product_id || !transferForm.from_warehouse_id || !transferForm.to_warehouse_id) {
      setError('Please select a product, a From store and a To store');
      return;
    }

    try {
      const res = await api.post('/stock/transfer', {
        product_id: Number(transferForm.product_id),
        from_warehouse_id: Number(transferForm.from_warehouse_id),
        to_warehouse_id: Number(transferForm.to_warehouse_id),
        quantity: Number(transferForm.quantity),
        note: transferForm.note,
      });

      setMessage(
        `Transferred ${res.data.quantity}. From store now: ${res.data.from.quantity}, To store now: ${res.data.to.quantity}`
      );
      setTransferForm(emptyTransferForm);
      loadStock();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  };

  useEffect(() => {
    loadStock();
    loadDropdowns();
  }, []);

  return (
    <div>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      {message && <p style={{ color: 'green' }}>{message}</p>}

      {/* ---------- Add Stock ---------- */}
      <h2>Add Stock</h2>
      <form onSubmit={handleAddSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <select name="product_id" value={addForm.product_id} onChange={handleAddChange}>
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} - {p.name}
            </option>
          ))}
        </select>

        <select name="warehouse_id" value={addForm.warehouse_id} onChange={handleAddChange}>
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
          value={addForm.quantity}
          onChange={handleAddChange}
        />

        <button type="submit">Add Stock</button>
      </form>

      {/* ---------- Adjust Stock ---------- */}
      <h2>Adjust Stock</h2>
      <p style={{ margin: 0, color: '#555' }}>
        Use this after counting. It sets the exact quantity, not adds to it.
      </p>
      <form onSubmit={handleAdjustSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <select name="product_id" value={adjustForm.product_id} onChange={handleAdjustChange}>
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} - {p.name}
            </option>
          ))}
        </select>

        <select name="warehouse_id" value={adjustForm.warehouse_id} onChange={handleAdjustChange}>
          <option value="">Select store</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} - {s.name}
            </option>
          ))}
        </select>

        <input
          name="new_quantity"
          type="number"
          min="0"
          placeholder="New quantity (exact number)"
          value={adjustForm.new_quantity}
          onChange={handleAdjustChange}
        />

        <input
          name="reason"
          placeholder="Reason (example: stock count)"
          value={adjustForm.reason}
          onChange={handleAdjustChange}
        />

        <button type="submit">Adjust Stock</button>
      </form>

      {/* ---------- Transfer Stock ---------- */}
      <h2>Transfer Stock</h2>
      <p style={{ margin: 0, color: '#555' }}>
        Move quantity from one store to another. The total stays the same.
      </p>
      <form onSubmit={handleTransferSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <select name="product_id" value={transferForm.product_id} onChange={handleTransferChange}>
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} - {p.name}
            </option>
          ))}
        </select>

        <select
          name="from_warehouse_id"
          value={transferForm.from_warehouse_id}
          onChange={handleTransferChange}
        >
          <option value="">From store</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} - {s.name}
            </option>
          ))}
        </select>

        {transferForm.product_id && transferForm.from_warehouse_id && (
          <small>Available in From store: {availableInFromStore ?? 0}</small>
        )}

        <select
          name="to_warehouse_id"
          value={transferForm.to_warehouse_id}
          onChange={handleTransferChange}
        >
          <option value="">To store</option>
          {stores
            .filter((s) => String(s.id) !== String(transferForm.from_warehouse_id))
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} - {s.name}
              </option>
            ))}
        </select>

        <input
          name="quantity"
          type="number"
          min="1"
          placeholder="Quantity to transfer"
          value={transferForm.quantity}
          onChange={handleTransferChange}
        />

        <input
          name="note"
          placeholder="Note (optional)"
          value={transferForm.note}
          onChange={handleTransferChange}
        />

        <button type="submit">Transfer Stock</button>
      </form>

      {/* ---------- Stock table ---------- */}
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