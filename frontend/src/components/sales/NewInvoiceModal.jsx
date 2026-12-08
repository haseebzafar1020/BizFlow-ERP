import { useEffect, useState } from 'react';
import api from '../../api/client';
import { money } from './InvoicesTab';
import ProductPicker from './ProductPicker';

const emptyItem = { product_id: '', quantity: 1, unit_price: '' };

export default function NewInvoiceModal({ onClose, onSaved }) {
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockMap, setStockMap] = useState({});
  const [previous, setPrevious] = useState({ balance: 0, open_bills: 0 });
  const [applyPrevious, setApplyPrevious] = useState(true);
  const [discountType, setDiscountType] = useState('amount'); // 'amount' or 'percent'
  const [discountValue, setDiscountValue] = useState('');
  const [method, setMethod] = useState('cash');
  

  const [form, setForm] = useState({
    customer_id: '',
    warehouse_id: '',
    amount_paid: '',
    note: '',
  });
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const [c, w, p] = await Promise.all([
          api.get('/customers'),
          api.get('/warehouses'),
          api.get('/products'),
        ]);
        setCustomers(c.data);
        setWarehouses(w.data);
        setProducts(p.data);
        setForm((f) => ({
          ...f,
          customer_id: c.data[0]?.id || '',
          warehouse_id: w.data[0]?.id || '',
        }));
      } catch {
        setError('Could not load customers, stores or products');
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (!form.warehouse_id) return;
    api
      .get(`/stock/warehouse/${form.warehouse_id}`)
      .then((res) => {
        const map = {};
        res.data.forEach((s) => {
          map[s.product_id] = Number(s.quantity);
        });
        setStockMap(map);
      })
      .catch(() => setStockMap({}));
  }, [form.warehouse_id]);

  useEffect(() => {
    if (!form.customer_id) return;
    api
      .get(`/invoices/customer/${form.customer_id}/balance`)
      .then((res) => setPrevious(res.data))
      .catch(() => setPrevious({ balance: 0, open_bills: 0 }));
  }, [form.customer_id]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const updateItem = (index, field, value) => {
    setItems(items.map((it, i) => (i === index ? { ...it, [field]: value } : it)));
  };

  const addRow = () => setItems([...items, { ...emptyItem }]);
  const removeRow = (index) => setItems(items.filter((_, i) => i !== index));

  const priceOf = (it) => {
    if (it.unit_price !== '') return Number(it.unit_price);
    const p = products.find((x) => x.id === Number(it.product_id));
    return p ? Number(p.selling_price) : 0;
  };

  const lineTotal = (it) => priceOf(it) * Number(it.quantity || 0);

  // Money calculations
  const subtotal = items.reduce((sum, it) => sum + (it.product_id ? lineTotal(it) : 0), 0);
  const dv = Number(discountValue || 0);
  const discount = discountType === 'percent' ? Math.round(subtotal * dv) / 100 : dv;
  const total = Math.max(subtotal - discount, 0);

  const prevBalance = Number(previous.balance || 0);
  const usedPrevious = applyPrevious ? prevBalance : 0;
  const payable = total + usedPrevious;
  const paid = Number(form.amount_paid || 0);
  const remaining = Math.max(payable - paid, 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const filled = items.filter((it) => it.product_id);
    if (filled.length === 0) return setError('Add at least one product');
    if (discount > subtotal) return setError('Discount is more than subtotal');
    if (discountType === 'percent' && dv > 100) {
      return setError('Discount cannot be more than 100%');
    }
    if (paid > payable) return setError('Amount received is more than total payable');

    const payload = {
      customer_id: Number(form.customer_id),
      warehouse_id: Number(form.warehouse_id),
      amount_received: paid,
      apply_to_previous: applyPrevious,
      discount_type: discountType,
      discount_value: dv,
      payment_method: method,
      note: form.note,
      items: filled.map((it) => ({
        product_id: Number(it.product_id),
        quantity: Number(it.quantity),
        ...(it.unit_price !== '' && { unit_price: Number(it.unit_price) }),
      })),
    };

    setSaving(true);
    try {
      await api.post('/invoices', payload);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the invoice');
    } finally {
      setSaving(false);
    }
  };

  const pickedIds = items.map((it) => Number(it.product_id));

  return (
    <div className="modal-backdrop">
      <div className="modal wide">
        <h2>New Invoice</h2>

        <form onSubmit={handleSubmit}>
          <div className="two-cols">
            <label>
              Customer
              <select name="customer_id" value={form.customer_id} onChange={handleChange} required>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Store
              <select name="warehouse_id" value={form.warehouse_id} onChange={handleChange} required>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <h3>Items</h3>
          {items.map((it, index) => (
            <div className="item-row" key={index}>
              <ProductPicker
                products={products}
                stockMap={stockMap}
                value={it.product_id}
                pickedIds={pickedIds}
                onChange={(id) => updateItem(index, 'product_id', id)}
              />

              <input
                type="number"
                min="1"
                step="1"
                value={it.quantity}
                onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                title="Quantity"
              />

              <input
                type="number"
                min="0"
                step="0.01"
                placeholder={it.product_id ? String(priceOf(it)) : 'Price'}
                value={it.unit_price}
                onChange={(e) => updateItem(index, 'unit_price', e.target.value)}
                title="Unit price (leave empty for default)"
              />

              <span className="line-total">{it.product_id ? money(lineTotal(it)) : '-'}</span>

              <button
                type="button"
                className="danger"
                onClick={() => removeRow(index)}
                disabled={items.length === 1}
              >
                X
              </button>
            </div>
          ))}

          <button type="button" className="secondary" onClick={addRow}>
            + Add item
          </button>

          {prevBalance > 0 && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={applyPrevious}
                onChange={(e) => setApplyPrevious(e.target.checked)}
              />
              Purane baaqi me bhi lagayen (pehle purane bills, phir naya)
            </label>
          )}

          <div className="bill-summary">
            <div className="bs-row">
              <span>Subtotal</span>
              <span>{money(subtotal)}</span>
            </div>

            <div className="bs-row">
              <span>Discount</span>
              <span className="discount-box">
                <select value={discountType} onChange={(e) => setDiscountType(e.target.value)}>
                  <option value="amount">Rs</option>
                  <option value="percent">%</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                />
              </span>
            </div>

            {discount > 0 && (
              <div className="bs-row bs-sub">
                <span>Discount amount</span>
                <span>- {money(discount)}</span>
              </div>
            )}

            <div className="bs-row bs-total">
              <span>This bill</span>
              <span>{money(total)}</span>
            </div>

            {prevBalance > 0 && (
              <div className="bs-row">
                <span>
                  Previous balance
                  {previous.open_bills ? ` (${previous.open_bills} bills)` : ''}
                  {!applyPrevious && ' - not included'}
                </span>
                <span>{money(prevBalance)}</span>
              </div>
            )}

            <div className="bs-row bs-total">
              <span>Total payable</span>
              <span>{money(payable)}</span>
            </div>

            <div className="bs-divider" />

          <div className="bs-row bs-received">
  <span>Amount received now</span>
  <span className="discount-box">
    <select
      className="method-select"
      value={method}
      onChange={(e) => setMethod(e.target.value)}
    >
      <option value="cash">Cash</option>
      <option value="bank">Bank</option>
      <option value="jazzcash">JazzCash</option>
      <option value="easypaisa">Easypaisa</option>
    </select>
    <input
      className="bs-input"
      type="number"
      name="amount_paid"
      min="0"
      step="0.01"
      placeholder="0"
      value={form.amount_paid}
      onChange={handleChange}
    />
  </span>
</div>

            <div className="bs-divider" />

            <div className="bs-row bs-due">
              <span>Remaining</span>
              <span>{money(remaining)}</span>
            </div>
          </div>

          <label>
            Note
            <input name="note" value={form.note} onChange={handleChange} />
          </label>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Invoice'}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}