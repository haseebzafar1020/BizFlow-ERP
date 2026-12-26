// This modal records supplier purchases, received stock, discounts, and payments.
// It calls supplier, warehouse, stock, balance, and purchase APIs; form and item state
// hold the bill while other state tracks prior dues, modal choices, and saving.
import { useEffect, useRef, useState } from 'react';
import api from '../../api/client';
import { money } from '../../utils/money';
import { ymd, inDays } from '../../utils/dates';
import ProductPicker from '../sales/ProductPicker';
import SupplierModal from '../suppliers/SupplierModal';
import QuickProductModal from './QuickProductModal';

const emptyItem = { product_id: '', quantity: 1, unit_cost: '' };

// Validate and POST a purchase; the parent receives the saved purchase ID.
export default function NewPurchaseModal({ onClose, onSaved }) {
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [stockMap, setStockMap] = useState({});
  const [previous, setPrevious] = useState({ balance: 0, open_bills: 0 });
  const [applyPrevious, setApplyPrevious] = useState(true);
  const [discountType, setDiscountType] = useState('amount');
  const [discountValue, setDiscountValue] = useState('');
  const [method, setMethod] = useState('cash');
  const [dueDate, setDueDate] = useState('');
  const [showSupplier, setShowSupplier] = useState(false);
  const [showProduct, setShowProduct] = useState(false);

  const [form, setForm] = useState({
    supplier_id: '',
    warehouse_id: '',
    supplier_bill_no: '',
    purchase_date: ymd(new Date()),
    amount_paid: '',
    note: '',
  });
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const formRef = useRef(null);
  const modalRef = useRef(null);
  const paidRef = useRef(null);

  useEffect(() => {
    // Load suppliers, warehouses, and products, then choose the first available options.
    const init = async () => {
      try {
        const [s, w, p] = await Promise.all([
          api.get('/suppliers'),
          api.get('/warehouses'),
          api.get('/products'),
        ]);
        setSuppliers(s.data);
        setWarehouses(w.data);
        setProducts(p.data);
        setForm((f) => ({
          ...f,
          supplier_id: s.data[0]?.id || '',
          warehouse_id: w.data[0]?.id || '',
        }));
      } catch {
        setError('Could not load suppliers, stores or products');
      }
    };
    init();
  }, []);

  // Stock of the chosen warehouse is shown in the product list.
  useEffect(() => {
    // Show current stock for the chosen warehouse; purchase save adds received units.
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

  // What we already owe the chosen supplier
  useEffect(() => {
    // Load old supplier dues so payment can be applied to older bills first.
    if (!form.supplier_id) return;
    api
      .get(`/purchases/supplier/${form.supplier_id}/balance`)
      .then((res) => setPrevious(res.data))
      .catch(() => setPrevious({ balance: 0, open_bills: 0 }));
  }, [form.supplier_id]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const updateItem = (index, field, value) =>
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)));

  const addRow = () => setItems((prev) => [...prev, { ...emptyItem }]);
  const removeRow = (index) => setItems((prev) => prev.filter((_, i) => i !== index));

  const addRowAndFocus = () => {
    addRow();
    setTimeout(() => {
      const boxes = modalRef.current?.querySelectorAll('.picker input');
      boxes?.[boxes.length - 1]?.focus();
    }, 50);
  };

  const productOf = (it) => products.find((x) => x.id === Number(it.product_id));
  const costOf = (it) => {
    if (it.unit_cost !== '') return Number(it.unit_cost);
    return Number(productOf(it)?.cost_price || 0);
  };
  const lineTotal = (it) => costOf(it) * Number(it.quantity || 0);

  // Money
  const subtotal = items.reduce((s, it) => s + (it.product_id ? lineTotal(it) : 0), 0);
  const dv = Number(discountValue || 0);
  const discount = discountType === 'percent' ? Math.round(subtotal * dv) / 100 : dv;
  const total = Math.max(subtotal - discount, 0);

  const prevBalance = Number(previous.balance || 0);
  const usedPrevious = applyPrevious ? prevBalance : 0;
  const payable = total + usedPrevious;
  const paid = Number(form.amount_paid || 0);
  const remaining = Math.max(payable - paid, 0);

  const toOld = Math.min(paid, usedPrevious);
  const unpaidOnThisBill = Math.max(total - (paid - toOld), 0);

  // Warn when the supplier's price is higher than our last cost
  const dearItems = items.filter((it) => {
    const p = productOf(it);
    return p && it.unit_cost !== '' && Number(p.cost_price) > 0 && Number(it.unit_cost) > Number(p.cost_price);
  });

  // Check quantities, discount, and paid amount before creating the purchase.
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');

    const filled = items.filter((it) => it.product_id);
    if (filled.length === 0) return setError('Add at least one product');
    if (discount > subtotal) return setError('Discount is more than subtotal');
    if (discountType === 'percent' && dv > 100) return setError('Discount cannot be more than 100%');
    if (paid > payable) return setError('Paid amount is more than total payable');

    const payload = {
      supplier_id: Number(form.supplier_id),
      warehouse_id: Number(form.warehouse_id),
      supplier_bill_no: form.supplier_bill_no,
      purchase_date: form.purchase_date,
      amount_paid: paid,
      payment_method: method,
      apply_to_previous: applyPrevious,
      discount_type: discountType,
      discount_value: dv,
      due_date: unpaidOnThisBill > 0 && dueDate ? dueDate : undefined,
      note: form.note,
      items: filled.map((it) => ({
        product_id: Number(it.product_id),
        quantity: Number(it.quantity),
        ...(it.unit_cost !== '' && { unit_cost: Number(it.unit_cost) }),
      })),
    };

    setSaving(true);
    try {
      const res = await api.post('/purchases', payload);
      onSaved(res.data.id);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the purchase');
    } finally {
      setSaving(false);
    }
  };

  // Reload suppliers and select the supplier created in the nested modal.
  const handleSupplierCreated = async (created) => {
    try {
      const list = await api.get('/suppliers');
      setSuppliers(list.data);
      if (created?.id) setForm((f) => ({ ...f, supplier_id: created.id }));
    } catch {
      /* refreshed next time */
    }
    setShowSupplier(false);
  };

  // After a quick product is created: reload the list and put it in the first empty row
  const handleProductCreated = async (created, sku) => {
    try {
      const res = await api.get('/products');
      setProducts(res.data);
      const p =
        res.data.find((x) => String(x.sku).toLowerCase() === String(sku).toLowerCase()) ||
        res.data.find((x) => x.id === created?.id);
      if (p) {
        setItems((prev) => {
          const idx = prev.findIndex((it) => !it.product_id);
          if (idx >= 0) return prev.map((it, i) => (i === idx ? { ...it, product_id: p.id } : it));
          return [...prev, { ...emptyItem, product_id: p.id }];
        });
      }
    } catch {
      /* refreshed next time */
    }
    setShowProduct(false);
  };

  // Shortcuts: Ctrl+S save, F2 add item, F4 amount paid, Esc close
  useEffect(() => {
    // Keep shortcuts on this form and remove the listener when the modal closes.
    const onKey = (e) => {
      if (showSupplier || showProduct) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        formRef.current?.requestSubmit();
      } else if (e.key === 'F2') {
        e.preventDefault();
        addRowAndFocus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        paidRef.current?.focus();
        paidRef.current?.select();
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
        <h2>New Purchase</h2>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
          }}
        >
          <div className="two-cols">
            <label>
              Supplier
              <div className="inline-row">
                <select name="supplier_id" value={form.supplier_id} onChange={handleChange} required>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="secondary" onClick={() => setShowSupplier(true)}>
                  + New
                </button>
              </div>
            </label>

            <label>
              Store (maal kahan aaya)
              <select name="warehouse_id" value={form.warehouse_id} onChange={handleChange} required>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="two-cols">
            <label>
              Supplier ka bill no (optional)
              <input name="supplier_bill_no" value={form.supplier_bill_no} onChange={handleChange} />
            </label>
            <label>
              Tareekh
              <input type="date" name="purchase_date" value={form.purchase_date} onChange={handleChange} />
            </label>
          </div>

          <h3>
            Items{' '}
            <button type="button" className="link-btn" onClick={() => setShowProduct(true)}>
              + New product
            </button>
          </h3>

          {items.map((it, index) => (
            <div className="item-row" key={index}>
              <ProductPicker
                products={products}
                stockMap={stockMap}
                value={it.product_id}
                pickedIds={pickedIds}
                allowOutOfStock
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
                placeholder={it.product_id ? String(costOf(it)) : 'Cost'}
                value={it.unit_cost}
                onChange={(e) => updateItem(index, 'unit_cost', e.target.value)}
                title="Khareed ki qeemat (khali chhor den to pichli cost lagegi)"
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

          <button type="button" className="secondary" onClick={addRowAndFocus}>
            + Add item (F2)
          </button>

          {dearItems.length > 0 && (
            <p className="warn-text">
              Dhyan dein: {dearItems.length} item ki qeemat pichli khareed se zyada hai.
            </p>
          )}

          {prevBalance > 0 && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={applyPrevious}
                onChange={(e) => setApplyPrevious(e.target.checked)}
              />
              Diye hue paise pehle purane baaqi me lagayen (pehle purane bills, phir naya)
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
                  Purana baaqi{previous.open_bills ? ` (${previous.open_bills} bills)` : ''}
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
              <span>Paise diye abhi (F4)</span>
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
                  ref={paidRef}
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
              <span>Remaining (baaqi)</span>
              <span>{money(remaining)}</span>
            </div>
          </div>

          {unpaidOnThisBill > 0 && (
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

          <label>
            Note
            <input name="note" value={form.note} onChange={handleChange} />
          </label>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Purchase (Ctrl+S)'}
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel (Esc)
            </button>
          </div>

          <p className="muted shortcuts">Ctrl+S Save | F2 Add item | F4 Paise diye | Esc Close</p>
        </form>
      </div>

      {showSupplier && (
        <SupplierModal onClose={() => setShowSupplier(false)} onSaved={handleSupplierCreated} />
      )}
      {showProduct && (
        <QuickProductModal onClose={() => setShowProduct(false)} onCreated={handleProductCreated} />
      )}
    </div>
  );
}