// This modal builds a customer sale with products, stock, payment, serials, and warranty.
// It calls customer, warehouse, stock, balance, and invoice APIs; `form` and `items`
// hold bill details while other state tracks choices, totals, and save status.
import { useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import { money } from './InvoicesTab';
import ProductPicker from './ProductPicker';
import QuickCustomerModal from './QuickCustomerModal';

const emptyItem = { product_id: '', quantity: 1, unit_price: '', serials: '', warranty: '', open: false };

const isWalkinCustomer = (c) =>
  !!c && (c.is_walkin === true || /walk[\s-]*in/i.test(c.name || ''));

const readPrintAfter = () => {
  try {
    return localStorage.getItem('printAfterSave') !== 'no';
  } catch {
    return true;
  }
};

const serialList = (it) =>
  it.serials
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return ymd(d);
};

// Validate a sale and POST it; the parent receives the saved invoice ID and print choice.
export default function NewInvoiceModal({ onClose, onSaved }) {
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockMap, setStockMap] = useState({});
  const [previous, setPrevious] = useState({ balance: 0, open_bills: 0 });
  const [applyPrevious, setApplyPrevious] = useState(true);
  const [discountType, setDiscountType] = useState('amount');
  const [discountValue, setDiscountValue] = useState('');
  const [method, setMethod] = useState('cash');
  const [dueDate, setDueDate] = useState('');
  const [printAfter, setPrintAfter] = useState(readPrintAfter());
  const [showCust, setShowCust] = useState(false);

  const [form, setForm] = useState({
    customer_id: '',
    warehouse_id: '',
    amount_paid: '',
    note: '',
  });
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const formRef = useRef(null);
  const modalRef = useRef(null);
  const receivedRef = useRef(null);

  useEffect(() => {
    // Load customers, warehouses, and products, then select the default sale location.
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
        const walkin = c.data.find(isWalkinCustomer) || c.data[0];
        setForm((f) => ({
          ...f,
          customer_id: walkin?.id || '',
          warehouse_id: w.data[0]?.id || '',
        }));
      } catch {
        setError('Could not load customers, stores or products');
      }
    };
    init();
  }, []);

  const selectedCustomer = customers.find((c) => c.id === Number(form.customer_id));
  const isWalkin = isWalkinCustomer(selectedCustomer);

  useEffect(() => {
    // Show available stock for the selected warehouse; the server checks it again on save.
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
    // Show the customer's old due so this payment can cover old bills first.
    if (!form.customer_id) return;
    if (isWalkin) {
      setPrevious({ balance: 0, open_bills: 0 });
      return;
    }
    api
      .get(`/invoices/customer/${form.customer_id}/balance`)
      .then((res) => setPrevious(res.data))
      .catch(() => setPrevious({ balance: 0, open_bills: 0 }));
  }, [form.customer_id, isWalkin]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const updateItem = (index, field, value) => {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)));
  };

  const addRow = () => setItems((prev) => [...prev, { ...emptyItem }]);
  const removeRow = (index) => setItems((prev) => prev.filter((_, i) => i !== index));

  const addRowAndFocus = () => {
    addRow();
    setTimeout(() => {
      const boxes = modalRef.current?.querySelectorAll('.picker input');
      boxes?.[boxes.length - 1]?.focus();
    }, 50);
  };

  const priceOf = (it) => {
    if (it.unit_price !== '') return Number(it.unit_price);
    const p = products.find((x) => x.id === Number(it.product_id));
    return p ? Number(p.selling_price) : 0;
  };

  const costOf = (it) => {
    const p = products.find((x) => x.id === Number(it.product_id));
    return p ? Number(p.cost_price || 0) : 0;
  };

  const lineTotal = (it) => priceOf(it) * Number(it.quantity || 0);

  // Money calculations
  const subtotal = items.reduce((sum, it) => sum + (it.product_id ? lineTotal(it) : 0), 0);
  const dv = Number(discountValue || 0);
  const discount = discountType === 'percent' ? Math.round(subtotal * dv) / 100 : dv;
  const total = Math.max(subtotal - discount, 0);

  const prevBalance = isWalkin ? 0 : Number(previous.balance || 0);
  const usedPrevious = applyPrevious ? prevBalance : 0;
  const payable = total + usedPrevious;
  const paid = Number(form.amount_paid || 0);
  const remaining = Math.max(payable - paid, 0);

  // How much of the money stays unpaid on THIS bill (old bills are paid first)
  const toOld = Math.min(paid, usedPrevious);
  const unpaidOnThisBill = Math.max(total - (paid - toOld), 0);

  // Below-cost warning
  const filledItems = items.filter((it) => it.product_id);
  const totalCost = filledItems.reduce((s, it) => s + costOf(it) * Number(it.quantity || 0), 0);
  const sellingBelowCost =
    filledItems.length > 0 &&
    (total < totalCost || filledItems.some((it) => priceOf(it) < costOf(it)));

  // Check payment, discount, walk-in, and serial rules before creating the invoice.
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');

    const filled = items.filter((it) => it.product_id);
    if (filled.length === 0) return setError('Add at least one product');
    if (discount > subtotal) return setError('Discount is more than subtotal');
    if (discountType === 'percent' && dv > 100) {
      return setError('Discount cannot be more than 100%');
    }
    if (paid > payable) return setError('Amount received is more than total payable');
    if (isWalkin && paid + 0.005 < payable) {
      return setError('Walk-in customer must pay in full');
    }
    for (const it of filled) {
      const n = serialList(it).length;
      if (n > 0 && n !== Number(it.quantity)) {
        return setError(`Serial numbers (${n}) must match the quantity (${it.quantity})`);
      }
    }

    const payload = {
      customer_id: Number(form.customer_id),
      warehouse_id: Number(form.warehouse_id),
      amount_received: paid,
      apply_to_previous: applyPrevious && !isWalkin,
      discount_type: discountType,
      discount_value: dv,
      payment_method: method,
      due_date: !isWalkin && unpaidOnThisBill > 0 && dueDate ? dueDate : undefined,
      note: form.note,
      items: filled.map((it) => ({
        product_id: Number(it.product_id),
        quantity: Number(it.quantity),
        warranty_months: Number(it.warranty || 0),
        ...(serialList(it).length > 0 && { serials: serialList(it) }),
        ...(it.unit_price !== '' && { unit_price: Number(it.unit_price) }),
      })),
    };

    setSaving(true);
    try {
      const res = await api.post('/invoices', payload);
      onSaved(res.data.id, printAfter);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the invoice');
    } finally {
      setSaving(false);
    }
  };

  // Refresh customer choices and select the customer added by the nested modal.
  const handleCustomerCreated = async (created, name) => {
    try {
      const list = await api.get('/customers');
      setCustomers(list.data);
      const id = created?.id || [...list.data].reverse().find((c) => c.name === name)?.id;
      if (id) setForm((f) => ({ ...f, customer_id: id }));
    } catch {
      /* the list will refresh next time */
    }
    setShowCust(false);
  };

  // Keyboard shortcuts: Ctrl+S save, F2 add item, F4 amount received, Esc close
  useEffect(() => {
    // Keep shortcuts on this form and remove the listener when the modal closes.
    const onKey = (e) => {
      if (showCust) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        formRef.current?.requestSubmit();
      } else if (e.key === 'F2') {
        e.preventDefault();
        addRowAndFocus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        receivedRef.current?.focus();
        receivedRef.current?.select();
      } else if (e.key === 'Escape' && !e.defaultPrevented && e.target.tagName !== 'SELECT') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const pickedIds = items.map((it) => Number(it.product_id));

  return (
    <div className="modal-backdrop">
      <div className="modal wide" ref={modalRef}>
        <h2>New Invoice</h2>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            // Enter must not save the bill by mistake (use Ctrl+S)
            if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
          }}
        >
          <div className="two-cols">
            <label>
              Customer
              <div className="inline-row">
                <select
                  name="customer_id"
                  value={form.customer_id}
                  onChange={handleChange}
                  required
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="secondary" onClick={() => setShowCust(true)}>
                  + New
                </button>
              </div>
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

          {isWalkin && (
            <p className="muted">Walk-in customer: poora payment zaroori hai, udhaar nahi.</p>
          )}

          <h3>Items</h3>
          {items.map((it, index) => (
            <div className="item-block" key={index}>
              <div className="item-row">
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

              {it.product_id && (
                <>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => updateItem(index, 'open', !it.open)}
                  >
                    {it.open ? '- Hide' : '+'} Serial / IMEI aur warranty
                    {serialList(it).length > 0 ? ` (${serialList(it).length} serials)` : ''}
                    {Number(it.warranty) > 0 ? ` | ${it.warranty} month warranty` : ''}
                  </button>

                  {it.open && (
                    <div className="item-extra">
                      <label>
                        Serial / IMEI (ek line me ek, quantity ke barabar)
                        <textarea
                          rows="3"
                          value={it.serials}
                          onChange={(e) => updateItem(index, 'serials', e.target.value)}
                        />
                      </label>
                      <label>
                        Warranty (months)
                        <input
                          type="number"
                          min="0"
                          max="120"
                          step="1"
                          value={it.warranty}
                          onChange={(e) => updateItem(index, 'warranty', e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}

          <button type="button" className="secondary" onClick={addRowAndFocus}>
            + Add item (F2)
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
              <span>Amount received now (F4)</span>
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
                  ref={receivedRef}
                  className="bs-input"
                  type="number"
                  name="amount_paid"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={form.amount_paid}
                  onChange={handleChange}
                />
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    setForm({ ...form, amount_paid: String(Math.round(payable * 100) / 100) })
                  }
                >
                  Full
                </button>
              </span>
            </div>

            <div className="bs-divider" />

            <div className="bs-row bs-due">
              <span>Remaining</span>
              <span>{money(remaining)}</span>
            </div>
          </div>

          {!isWalkin && unpaidOnThisBill > 0 && (
            <div className="due-row">
              <label>
                Payment ki tareekh (due date, optional)
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </label>
              <button type="button" className="secondary" onClick={() => setDueDate(inDays(7))}>
                +7 din
              </button>
              <button type="button" className="secondary" onClick={() => setDueDate(inDays(15))}>
                +15 din
              </button>
              <button type="button" className="secondary" onClick={() => setDueDate(inDays(30))}>
                +30 din
              </button>
              <button type="button" className="secondary" onClick={() => setDueDate('')}>
                Clear
              </button>
            </div>
          )}

          {sellingBelowCost && (
            <p className="warn-text">
              Dhyan dein: is bill par nuqsan ho raha hai (qeemat ya discount cost se kam hai).
            </p>
          )}

          <label>
            Note
            <input name="note" value={form.note} onChange={handleChange} />
          </label>

          <label className="check-row">
            <input
              type="checkbox"
              checked={printAfter}
              onChange={(e) => {
                setPrintAfter(e.target.checked);
                try {
                  localStorage.setItem('printAfterSave', e.target.checked ? 'yes' : 'no');
                } catch {
                  /* ignore */
                }
              }}
            />
            Save ke baad foran print karein
          </label>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Invoice (Ctrl+S)'}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel (Esc)
            </button>
          </div>

          <p className="muted shortcuts">
            Ctrl+S Save | F2 Add item | F4 Amount received | Esc Close
          </p>
        </form>
      </div>

      {showCust && (
        <QuickCustomerModal
          onClose={() => setShowCust(false)}
          onCreated={handleCustomerCreated}
        />
      )}
    </div>
  );
}