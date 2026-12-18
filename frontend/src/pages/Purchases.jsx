import { useState } from 'react';
import PurchasesTab from '../components/purchases/PurchasesTab';
import SupplierLedgerTab from '../components/purchases/SupplierLedgerTab';
import PayablesTab from '../components/purchases/PayablesTab';

const TABS = [
  { id: 'purchases', label: 'Purchases' },
  { id: 'ledger', label: 'Supplier Ledger' },
  { id: 'payables', label: 'Payables' },
];

export default function Purchases() {
  const [tab, setTab] = useState('purchases');
  const [ledgerSupplier, setLedgerSupplier] = useState(null);

  return (
    <div>
      <h1 className="no-print">Purchases</h1>
      <div className="tabs no-print">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? 'tab active' : 'tab'}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'purchases' && <PurchasesTab />}
      {tab === 'ledger' && (
        <SupplierLedgerTab key={ledgerSupplier || 'none'} initialSupplierId={ledgerSupplier} />
      )}
      {tab === 'payables' && (
        <PayablesTab
          onOpenLedger={(id) => {
            setLedgerSupplier(id);
            setTab('ledger');
          }}
        />
      )}
    </div>
  );
}