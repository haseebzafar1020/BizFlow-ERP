import { useEffect, useState } from 'react';
import api from '../../api/client';

const typeLabels = {
  opening: 'Opening stock',
  add: 'Stock added',
  adjustment: 'Adjustment',
  transfer_in: 'Transfer in',
  transfer_out: 'Transfer out',
};

export default function HistoryTab() {
  const [rows, setRows] = useState([]);
  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [productId, setProductId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [error, setError] = useState('');

  // Load the dropdown lists once
  useEffect(() => {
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
    loadDropdowns();
  }, []);

  // Load the history again whenever a filter changes
  useEffect(() => {
    const loadHistory = async () => {
      try {
        setError('');
        const res = await api.get('/stock/movements', {
          params: {
            product_id: productId || undefined,
            warehouse_id: warehouseId || undefined,
          },
        });
        setRows(res.data);
      } catch (err) {
        setError(err.message);
      }
    };
    loadHistory();
  }, [productId, warehouseId]);

  return (
    <div>
      <h2>Stock History</h2>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <select value={productId} onChange={(e) => setProductId(e.target.value)}>
          <option value="">All products</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} - {p.name}
            </option>
          ))}
        </select>

        <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
          <option value="">All stores</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} - {s.name}
            </option>
          ))}
        </select>
      </div>

      {error && <p style={{ color: 'red' }}>{error}</p>}

      <table border="1" cellPadding="6" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>Date</th>
            <th>SKU</th>
            <th>Product</th>
            <th>Store</th>
            <th>Change</th>
            <th>Type</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{new Date(r.created_at).toLocaleString()}</td>
              <td>{r.sku}</td>
              <td>{r.product}</td>
              <td>{r.warehouse}</td>
              <td style={{ color: r.quantity_change < 0 ? 'red' : 'green', fontWeight: 'bold' }}>
                {r.quantity_change > 0 ? '+' : ''}
                {r.quantity_change}
              </td>
              <td>{typeLabels[r.type] || r.type}</td>
              <td>{r.reason}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan="7">No history found</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}