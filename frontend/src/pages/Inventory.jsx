// This page switches between product, category, warehouse, stock, and history views.
// Each tab owns its API calls; `activeTab` selects the visible tab.
import { useState } from 'react';
import CategoriesTab from '../components/inventory/CategoriesTab';
import StoresTab from '../components/inventory/StoresTab';
import ProductsTab from '../components/inventory/ProductsTab';
import StockTab from '../components/inventory/StockTab';
import HistoryTab from '../components/inventory/HistoryTab';

const tabs = [
  { id: 'products', label: 'Products' },
  { id: 'categories', label: 'Categories' },
  { id: 'stores', label: 'Stores' },
  { id: 'stock', label: 'Stock' },
  { id: 'history', label: 'History' },
];

// Render one inventory tab at a time; the buttons only change local tab state.
export default function Inventory() {
  const [activeTab, setActiveTab] = useState('products');

  return (
    <div>
      <h1>Inventory</h1>

      <div className="tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={activeTab === t.id ? 'tab active' : 'tab'}
            onClick={() => setActiveTab(t.id)}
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