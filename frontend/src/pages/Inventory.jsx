import { useState } from 'react';
import CategoriesTab from '../components/CategoriesTab';
import StoresTab from '../components/StoresTab';
import ProductsTab from '../components/ProductsTab';
import StockTab from '../components/StockTab';
import HistoryTab from '../components/HistoryTab';

const tabs = [
  { id: 'products', label: 'Products' },
  { id: 'categories', label: 'Categories' },
  { id: 'stores', label: 'Stores' },
  { id: 'stock', label: 'Stock' },
  { id: 'history', label: 'History' },
];

export default function Inventory() {
  const [activeTab, setActiveTab] = useState('products');

  return (
    <div style={{ padding: 20 }}>
      <h1>Inventory</h1>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              padding: '8px 16px',
              cursor: 'pointer',
              border: '1px solid #888',
              background: activeTab === t.id ? '#1f4e79' : 'white',
              color: activeTab === t.id ? 'white' : 'black',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'products' && <ProductsTab />}
      {activeTab === 'categories' && <CategoriesTab />}
      {activeTab === 'stores' && <StoresTab />}
      {activeTab === 'stock' && <StockTab />}
      {activeTab === 'history' && <HistoryTab />}
    </div>
  );
}
