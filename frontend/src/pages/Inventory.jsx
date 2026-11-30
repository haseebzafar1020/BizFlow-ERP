import { useEffect, useState } from 'react';
import api from '../api/client';

const emptyProduct = {
  category_id: '',
  warehouse_id: '',
  name: '',
  sku: '',
  cost_price: '',
  selling_price: '',
  quantity: '',
};

export default function Inventory() {
  // ---------- Categories ----------
  const [categories, setCategories] = useState([]);
  const [categoryName, setCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');

  const loadCategories = async () => {
    try {
      const res = await api.get('/categories');
      setCategories(res.data);
    } catch (err) {
      setCategoryError(err.message);
    }
  };

  const handleCategorySubmit = async (e) => {
    e.preventDefault();
    setCategoryError('');
    try {
      await api.post('/categories', { name: categoryName });
      setCategoryName('');
      loadCategories();
    } catch (err) {
      setCategoryError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Stores ----------
  const [warehouses, setWarehouses] = useState([]);
  const [storeForm, setStoreForm] = useState({ name: '', code: '', address: '' });
  const [storeError, setStoreError] = useState('');

  const loadWarehouses = async () => {
    try {
      const res = await api.get('/warehouses');
      setWarehouses(res.data);
    } catch (err) {
      setStoreError(err.message);
    }
  };

  const handleStoreChange = (e) => {
    setStoreForm({ ...storeForm, [e.target.name]: e.target.value });
  };

  const handleStoreSubmit = async (e) => {
    e.preventDefault();
    setStoreError('');
    try {
      await api.post('/warehouses', storeForm);
      setStoreForm({ name: '', code: '', address: '' });
      loadWarehouses();
    } catch (err) {
      setStoreError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Stock ----------
  const [stockRows, setStockRows] = useState([]);
  const [stockForm, setStockForm] = useState({ product_id: '', warehouse_id: '', quantity: '' });
  const [stockError, setStockError] = useState('');

  const loadStock = async () => {
    try {
      const res = await api.get('/stock');
      setStockRows(res.data);
    } catch (err) {
      setStockError(err.message);
    }
  };

  // ---------- Products ----------
  const [products, setProducts] = useState([]);
  const [productForm, setProductForm] = useState(emptyProduct);
  const [productError, setProductError] = useState('');

  const loadProducts = async () => {
    try {
      const res = await api.get('/products');
      setProducts(res.data);
    } catch (err) {
      setProductError(err.message);
    }
  };

  const handleProductChange = (e) => {
    setProductForm({ ...productForm, [e.target.name]: e.target.value });
  };

  const handleProductSubmit = async (e) => {
    e.preventDefault();
    setProductError('');

    if (!productForm.category_id || !productForm.warehouse_id) {
      setProductError('Please select a category and a store');
      return;
    }

    // Inputs give text. The backend needs numbers.
    const body = {
      category_id: Number(productForm.category_id),
      warehouse_id: Number(productForm.warehouse_id),
      name: productForm.name,
      sku: productForm.sku,
      cost_price: Number(productForm.cost_price),
      selling_price: Number(productForm.selling_price),
      quantity: Number(productForm.quantity) || 0,
    };

    try {
      await api.post('/products', body);
      setProductForm(emptyProduct);
      loadProducts();
      loadStock();
    } catch (err) {
      setProductError(err.response?.data?.message || err.message);
    }
  };

  // ---------- Stock handlers ----------
  const handleStockChange = (e) => {
    setStockForm({ ...stockForm, [e.target.name]: e.target.value });
  };

  const handleStockSubmit = async (e) => {
    e.preventDefault();
    setStockError('');

    if (!stockForm.product_id || !stockForm.warehouse_id) {
      setStockError('Please select a product and a store');
      return;
    }

    try {
      await api.post('/stock', {
        product_id: Number(stockForm.product_id),
        warehouse_id: Number(stockForm.warehouse_id),
        quantity: Number(stockForm.quantity),
      });
      setStockForm({ product_id: '', warehouse_id: '', quantity: '' });
      loadStock();
      loadProducts(); // total stock changes too
    } catch (err) {
      setStockError(err.response?.data?.message || err.message);
    }
  };

  // Load everything when the page opens
  useEffect(() => {
    loadCategories();
    loadWarehouses();
    loadProducts();
    loadStock();
  }, []);

  return (
    <div style={{ padding: 20 }}>
      <h1>Inventory</h1>

      {/* Categories */}
      <h2>Categories</h2>
      <form onSubmit={handleCategorySubmit}>
        <input
          type="text"
          placeholder="Category name"
          value={categoryName}
          onChange={(e) => setCategoryName(e.target.value)}
        />
        <button type="submit">Add</button>
      </form>
      {categoryError && <p style={{ color: 'red' }}>{categoryError}</p>}
      <ul>
        {categories.map((c) => (
          <li key={c.id}>{c.name}</li>
        ))}
      </ul>

      {/* Stores */}
      <h2>Stores</h2>
      <form onSubmit={handleStoreSubmit}>
        <input name="name" placeholder="Store name" value={storeForm.name} onChange={handleStoreChange} />
        <input name="code" placeholder="Code (example: MAIN)" value={storeForm.code} onChange={handleStoreChange} />
        <input name="address" placeholder="Address (optional)" value={storeForm.address} onChange={handleStoreChange} />
        <button type="submit">Add</button>
      </form>
      {storeError && <p style={{ color: 'red' }}>{storeError}</p>}
      <ul>
        {warehouses.map((w) => (
          <li key={w.id}>
            {w.code} - {w.name}
          </li>
        ))}
      </ul>

      {/* Add Product */}
      <h2>Add Product</h2>
      <form onSubmit={handleProductSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <select name="category_id" value={productForm.category_id} onChange={handleProductChange}>
          <option value="">Select category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <select name="warehouse_id" value={productForm.warehouse_id} onChange={handleProductChange}>
          <option value="">Select store</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
          ))}
        </select>

        <input name="name" placeholder="Product name" value={productForm.name} onChange={handleProductChange} />
        <input name="sku" placeholder="SKU (example: KEY-001)" value={productForm.sku} onChange={handleProductChange} />
        <input name="cost_price" type="number" step="0.01" placeholder="Cost price" value={productForm.cost_price} onChange={handleProductChange} />
        <input name="selling_price" type="number" step="0.01" placeholder="Selling price" value={productForm.selling_price} onChange={handleProductChange} />
        <input name="quantity" type="number" placeholder="Opening quantity" value={productForm.quantity} onChange={handleProductChange} />

        <button type="submit">Save Product</button>
      </form>
      {productError && <p style={{ color: 'red' }}>{productError}</p>}

      <h2>Products</h2>
      <table border="1" cellPadding="6" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Name</th>
            <th>Category</th>
            <th>Cost</th>
            <th>Selling</th>
            <th>Total stock</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <td>{p.sku}</td>
              <td>{p.name}</td>
              <td>{p.category}</td>
              <td>{p.cost_price}</td>
              <td>{p.selling_price}</td>
              <td>{p.total_stock}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Add Stock */}
      <h2>Add Stock</h2>
      <form onSubmit={handleStockSubmit} style={{ display: 'grid', gap: 8, maxWidth: 400 }}>
        <select name="product_id" value={stockForm.product_id} onChange={handleStockChange}>
          <option value="">Select product</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.sku} - {p.name}</option>
          ))}
        </select>

        <select name="warehouse_id" value={stockForm.warehouse_id} onChange={handleStockChange}>
          <option value="">Select store</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
          ))}
        </select>

        <input
          name="quantity"
          type="number"
          min="1"
          placeholder="Quantity to add"
          value={stockForm.quantity}
          onChange={handleStockChange}
        />

        <button type="submit">Add Stock</button>
      </form>
      {stockError && <p style={{ color: 'red' }}>{stockError}</p>}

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