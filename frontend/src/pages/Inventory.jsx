import { useState } from 'react';
import CategoriesTab from '../components/CategoriesTab';
import StoresTab from '../components/StoresTab';

const tabs = [
  { id: 'categories', label: 'Categories' },
  { id: 'stores', label: 'Stores' },
];

export default function Inventory() {
  const [activeTab, setActiveTab] = useState('categories');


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

      {activeTab === 'categories' && <CategoriesTab />}
      {activeTab === 'stores' && <StoresTab />}
    </div>
  );
}