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
  <>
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

    <div>
      {activeTab === 'products' && <ProductsTab />}
      {activeTab === 'categories' && <CategoriesTab />}
      {activeTab === 'stores' && <StoresTab />}
      {activeTab === 'stock' && <StockTab />}
      {activeTab === 'history' && <HistoryTab />}
    </div>
  </>

);
}