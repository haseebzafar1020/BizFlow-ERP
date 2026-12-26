// This tab lists supplier balances, age ranges, and overdue bills.
// It calls /api/purchases/payables and links each supplier to their ledger.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { money } from '../../utils/money';
import PrintPortal from '../sales/PrintPortal';

const daysSince = (d) => Math.max(Math.floor((Date.now() - new Date(d).getTime()) / 86400000), 0);

// Show filtered amounts the shop owes; `data` and `search` drive the table.
export default function PayablesTab({ onOpenLedger }) {
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // GET /purchases/payables refreshes matching supplier dues.
  const load = async () => {
    try {
      const res = await api.get('/purchases/payables', { params: { search: search || undefined } });
      setData(res.data);
      setError('');
    } catch {
      setError('Could not load the list');
    }
  };

  useEffect(() => {
    // Load balances when this tab first appears.
    load();
  }, []);

  const table = (withButton) =>
    data && (
      <table>
        <thead>
          <tr>
            <th>Supplier</th>
            <th>Phone</th>
            <th className="num">Bills</th>
            <th className="num">Baaqi</th>
            <th className="num">0-30 din</th>
            <th className="num">31-60 din</th>
            <th className="num">60+ din</th>
            <th className="num">Overdue</th>
            <th className="num">Purana (din)</th>
            {withButton && <th></th>}
          </tr>
        </thead>
        <tbody>
          {data.rows.length === 0 && (
            <tr>
              <td colSpan="10">Kisi ko kuch dena nahi</td>
            </tr>
          )}
          {data.rows.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td>
              <td>{r.phone || '-'}</td>
              <td className="num">{r.open_bills}</td>
              <td className="num">
                <strong>{money(r.due)}</strong>
              </td>
              <td className="num">{r.age_0_30 ? money(r.age_0_30) : '-'}</td>
              <td className="num">{r.age_31_60 ? money(r.age_31_60) : '-'}</td>
              <td className="num">{r.age_60_plus ? money(r.age_60_plus) : '-'}</td>
              <td className={r.overdue > 0 ? 'num overdue-text' : 'num'}>
                {r.overdue ? money(r.overdue) : '-'}
              </td>
              <td className="num">{daysSince(r.oldest)}</td>
              {withButton && (
                <td>
                  <button className="secondary" onClick={() => onOpenLedger(r.id)}>
                    Ledger
                  </button>
                </td>
              )}
            </tr>
          ))}
          <tr className="table-total">
            <td colSpan="3">Total</td>
            <td className="num">{money(data.totals.due)}</td>
            <td className="num">{money(data.totals.age_0_30)}</td>
            <td className="num">{money(data.totals.age_31_60)}</td>
            <td className="num">{money(data.totals.age_60_plus)}</td>
            <td className="num">{money(data.totals.overdue)}</td>
            <td colSpan={withButton ? 2 : 1}></td>
          </tr>
        </tbody>
      </table>
    );

  return (
    <div>
      <div className="page-header no-print">
        <h2>Payables (kis ko kitna dena hai)</h2>
        <button onClick={() => window.print()} disabled={!data}>
          Print
        </button>
      </div>

      <form
        className="filters no-print"
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
      >
        <input placeholder="Supplier ka naam" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button type="submit">Search</button>
      </form>

      {error && <p className="error-text no-print">{error}</p>}
      {data && (
        <p className="muted no-print">
          {data.rows.length} suppliers | Kul dena hai: <strong>{money(data.totals.due)}</strong>
        </p>
      )}

      <div className="no-print">{table(true)}</div>
      {data && (
        <PrintPortal title={`Payables (${new Date().toLocaleDateString()})`}>{table(false)}</PrintPortal>
      )}
    </div>
  );
}