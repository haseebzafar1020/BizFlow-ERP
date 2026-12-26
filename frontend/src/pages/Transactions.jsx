// This page compares money owed by customers with money owed to suppliers.
// It calls /api/reports/receivables and /api/purchases/payables.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { money } from '../utils/money';

// Show both balances and link each person to their ledger; `rec` and `pay` hold data.
export default function Transactions() {
  const navigate = useNavigate();
  const [rec, setRec] = useState(null); // customers owe us
  const [pay, setPay] = useState(null); // we owe suppliers
  const [error, setError] = useState('');

  // Load both account totals together so the page can show their net difference.
  const load = async () => {
    try {
      const [r, p] = await Promise.all([
        api.get('/reports/receivables'),
        api.get('/purchases/payables'),
      ]);
      setRec(r.data);
      setPay(p.data);
      setError('');
    } catch {
      setError('Could not load the numbers');
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (!rec || !pay) return <p>{error || 'Loading...'}</p>;

  const toGet = Number(rec.totals.due);
  const toGive = Number(pay.totals.due);
  const net = toGet - toGive;

  return (
    <div>
      <div className="page-header">
        <h1 style={{ margin: 0 }}>Lena Dena</h1>
        <button className="secondary" onClick={load}>
          Refresh
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      <div className="big-cards">
        <div className="big-card get">
          <span>Mujhe milenge (customers se)</span>
          <strong>{money(toGet)}</strong>
          {Number(rec.totals.overdue) > 0 && (
            <small>Is me se late: {money(rec.totals.overdue)}</small>
          )}
        </div>
        <div className="big-card give">
          <span>Mujhe dene hain (suppliers ko)</span>
          <strong>{money(toGive)}</strong>
          {Number(pay.totals.overdue) > 0 && (
            <small>Is me se late: {money(pay.totals.overdue)}</small>
          )}
        </div>
      </div>

      <p className="net-line">
        {net >= 0 ? 'Net: lene zyada hain' : 'Net: dene zyada hain'}{' '}
        <strong>{money(Math.abs(net))}</strong>
      </p>

      <div className="two-lists">
        <div>
          <h3>Kis se lene hain</h3>
          <table>
            <tbody>
              {rec.rows.length === 0 && (
                <tr>
                  <td>Kisi ka baaqi nahi</td>
                </tr>
              )}
              {rec.rows.map((r) => (
                <tr
                  key={r.id}
                  className="click-row"
                  onClick={() => navigate(`/sales?ledger=${r.id}`)}
                >
                  <td>
                    {r.name}
                    {Number(r.overdue) > 0 && <span className="late-tag">late</span>}
                  </td>
                  <td className="num">
                    <strong>{money(r.due)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h3>Kisko dena hai</h3>
          <table>
            <tbody>
              {pay.rows.length === 0 && (
                <tr>
                  <td>Kisi ko kuch dena nahi</td>
                </tr>
              )}
              {pay.rows.map((r) => (
                <tr
                  key={r.id}
                  className="click-row"
                  onClick={() => navigate(`/purchases?ledger=${r.id}`)}
                >
                  <td>
                    {r.name}
                    {Number(r.overdue) > 0 && <span className="late-tag">late</span>}
                  </td>
                  <td className="num">
                    <strong>{money(r.due)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="muted">Naam par click karein, us ka poora khata khul jata hai.</p>
    </div>
  );
}