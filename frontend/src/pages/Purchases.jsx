// This page switches between purchases, supplier ledger, and payables.
// It reads a ledger supplier from the URL; child tabs load their own API data.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PurchasesTab from '../components/purchases/PurchasesTab';
import SupplierLedgerTab from '../components/purchases/SupplierLedgerTab';
import PayablesTab from '../components/purchases/PayablesTab';

const TABS = [
  { id: 'purchases', label: 'Purchases' },
  { id: 'ledger', label: 'Supplier Ledger' },
  { id: 'payables', label: 'Payables' },
];

// Render the selected purchase view and pass ledger navigation to child tabs.
export default function Purchases() {
  const [params] = useSearchParams();
  const ledgerParam = params.get('ledger');
  const [tab, setTab] = useState(ledgerParam ? 'ledger' : 'purchases');
  const [ledgerSupplier, setLedgerSupplier] = useState(ledgerParam ? Number(ledgerParam) : null);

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