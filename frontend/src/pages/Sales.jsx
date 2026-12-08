import { useState } from 'react';
import InvoicesTab from '../components/sales/InvoicesTab';
import LedgerTab from '../components/sales/LedgerTab';

export default function Sales() {
  const [tab, setTab] = useState('invoices');

  return (
    <div>
      <h1 className="no-print">Sales</h1>
      <div className="tabs no-print">
        <button
          className={tab === 'invoices' ? 'tab active' : 'tab'}
          onClick={() => setTab('invoices')}
        >
          Invoices
        </button>
        <button
          className={tab === 'ledger' ? 'tab active' : 'tab'}
          onClick={() => setTab('ledger')}
        >
          Customer Ledger
        </button>
      </div>

      {tab === 'invoices' && <InvoicesTab />}
      {tab === 'ledger' && <LedgerTab />}
    </div>
  );
}