// This component lists customers and opens edit, opening-balance, or payment forms.
// It calls /api/customers and tracks search, form fields, errors, and selected modals.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import OpeningBalanceModal from '../OpeningBalanceModal';
import ReceivePaymentModal from '../sales/ReceivePaymentModal';

const emptyForm = { name: '', phone: '', email: '', address: '' };

// Show matching customers; child modals handle balances and payments.
export default function CustomersTab() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [openingCustomer, setOpeningCustomer] = useState(null);
  const [paymentCustomer, setPaymentCustomer] = useState(null);

  // Load customers (again whenever the search text changes)
  // GET /customers reloads the list when the search text changes.
  const loadCustomers = async () => {
    try {
      const res = await api.get('/customers', { params: { search } });
      setCustomers(res.data);
    } catch (err) {
      setError('Could not load customers');
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [search]);

  // Update the form field named by the edited input.
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError('');
    setShowForm(true);
  };

  const openEdit = (c) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
    });
    setError('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  };

  // POST a new customer or PUT the selected customer, then refresh the table.
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editingId) {
        await api.put(`/customers/${editingId}`, form);
      } else {
        await api.post('/customers', form);
      }
      closeForm();
      loadCustomers();
    } catch (err) {
   console.log(err);
      setError(err.response?.data?.error || err.message || 'Something went wrong');
    }
  };

  // Confirm before DELETE /customers/:id; the API rejects customers with open bills.
  const handleDelete = async (c) => {
    if (!window.confirm(`Delete customer "${c.name}"?`)) return;
    try {
      await api.delete(`/customers/${c.id}`);
      loadCustomers();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not delete');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h2>Customers</h2>
        <div className="header-actions">
          <input
            type="text"
            placeholder="Search name or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button onClick={openAdd}>+ Add Customer</button>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Phone</th>
            <th>Email</th>
            <th>Address</th>
            <th>Opening balance</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {customers.length === 0 ? (
            <tr>
              <td colSpan="6">No customers found</td>
            </tr>
          ) : (
            customers.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>{c.phone}</td>
                <td>{c.email}</td>
                <td>{c.address}</td>
                <td>
                  {!c.is_walkin && (
                    <button
                      className="secondary small"
                      onClick={() => setOpeningCustomer(c)}
                    >
                      Opening balance
                    </button>
                  )}
                </td>
                <td>
                  <button onClick={() => openEdit(c)}>Edit</button>
                  {!c.is_walkin && !/walk[\s-]*in/i.test(c.name || '') && (
                    <button
                      className="secondary"
                      onClick={() => setPaymentCustomer(c)}
                    >
                      Receive payment
                    </button>
                  )}
                  {c.name !== 'Walk-in Customer' && (
                    <button className="danger" onClick={() => handleDelete(c)}>
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* This form is shared by add and edit; `editingId` selects the API action. */}
      {showForm && (
        <div className="modal-backdrop" onClick={closeForm}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editingId ? 'Edit Customer' : 'Add Customer'}</h2>

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label>Name *</label>
                <input name="name" value={form.name} onChange={handleChange} required />
              </div>
              <div className="field">
                <label>Phone</label>
                <input name="phone" value={form.phone} onChange={handleChange} />
              </div>
              <div className="field">
                <label>Email</label>
                <input name="email" value={form.email} onChange={handleChange} />
              </div>
              <div className="field">
                <label>Address</label>
                <input name="address" value={form.address} onChange={handleChange} />
              </div>

              {error && <p className="error">{error}</p>}

              <div className="modal-actions">
                <button type="submit">{editingId ? 'Update' : 'Save'}</button>
                <button type="button" className="secondary" onClick={closeForm}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* The shared modal adds a dated opening invoice for this customer. */}
      {openingCustomer && (
        <OpeningBalanceModal
          name={openingCustomer.name}
          balanceUrl={`/invoices/customer/${openingCustomer.id}/balance`}
          createUrl={`/customers/${openingCustomer.id}/opening-balance`}
          onClose={() => setOpeningCustomer(null)}
          onSaved={loadCustomers}
        />
      )}
      {/* The payment modal applies money to this customer's oldest unpaid bills. */}
      {paymentCustomer && (
        <ReceivePaymentModal
          customerId={paymentCustomer.id}
          customerName={paymentCustomer.name}
          onClose={() => setPaymentCustomer(null)}
          onSaved={loadCustomers}
        />
      )}
    </div>
  );
}