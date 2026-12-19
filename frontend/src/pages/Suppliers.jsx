import { useEffect, useState } from 'react';
import api from '../api/client';
import { money } from '../utils/money';
import SupplierModal from '../components/suppliers/SupplierModal';

export default function Suppliers() {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null); // null, 'new' or a supplier
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await api.get('/suppliers', { params: { search: search || undefined } });
      setRows(res.data);
      setError('');
    } catch {
      setError('Could not load suppliers');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (s) => {
    if (!window.confirm(`Delete supplier "${s.name}"?`)) return;
    try {
      await api.delete(`/suppliers/${s.id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not delete the supplier');
    }
  };

  const totalDue = rows.reduce((s, r) => s + Number(r.due), 0);

  return (
    <div>
      <div className="page-header">
        <h1 style={{ margin: 0 }}>Suppliers</h1>
        <button onClick={() => setModal('new')}>+ Add Supplier</button>
      </div>

      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <input
          placeholder="Search name or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="submit">Search</button>
      </form>

      {error && <p className="error-text">{error}</p>}
      <p className="muted">
        {rows.length} suppliers | Humne kul dena hai: <strong>{money(totalDue)}</strong>
      </p>

      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Phone</th>
            <th>Address</th>
            <th className="num">Baaqi (hum ne dena)</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan="5">No suppliers</td>
            </tr>
          )}
          {rows.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td>{s.phone || '-'}</td>
              <td>{s.address || '-'}</td>
              <td className="num">{money(s.due)}</td>
              <td>
                <button className="secondary" onClick={() => setModal(s)}>
                  Edit
                </button>
                <button className="danger" onClick={() => handleDelete(s)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {modal && (
        <SupplierModal
          supplier={modal === 'new' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            load();
          }}
        />
      )}
    </div>
  );
}