// This page switches between invoices, customer ledger, receivables, and daily close.
// A ledger customer can come from the URL; each child tab loads its own API data.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import InvoicesTab from '../components/sales/InvoicesTab';
import LedgerTab from '../components/sales/LedgerTab';
import DailyTab from '../components/sales/DailyTab';
import ReceivablesTab from '../components/sales/ReceivablesTab';

const TABS = [
  { id: 'invoices', label: 'Invoices' },
  { id: 'ledger', label: 'Customer Ledger' },
  { id: 'receivables', label: 'Receivables' },
  { id: 'daily', label: 'Daily closing' },
];

// Render the selected sales view and pass customer selection to the ledger tab.
export default function Sales() {
  const [params] = useSearchParams();
  const ledgerParam = params.get('ledger');
  const [tab, setTab] = useState(ledgerParam ? 'ledger' : 'invoices');
  const [ledgerCustomer, setLedgerCustomer] = useState(ledgerParam ? Number(ledgerParam) : null);

  return (
    <div>
      <h1 className="no-print">Sales</h1>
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

      {tab === 'invoices' && <InvoicesTab />}
      {tab === 'ledger' && (
        <LedgerTab key={ledgerCustomer || 'none'} initialCustomerId={ledgerCustomer} />
      )}
      {tab === 'receivables' && (
        <ReceivablesTab
          onOpenLedger={(id) => {
            setLedgerCustomer(id);
            setTab('ledger');
          }}
        />
      )}
      {tab === 'daily' && <DailyTab />}
    </div>
  );
}