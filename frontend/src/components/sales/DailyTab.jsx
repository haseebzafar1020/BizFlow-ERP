// This tab shows sales and money received for one chosen day.
// It calls /api/reports/daily; `date`, `data`, and `error` drive the report.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { money } from './InvoicesTab';
import PrintPortal from './PrintPortal';

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Change the report date to view or print another day's totals.
export default function DailyTab() {
  const [date, setDate] = useState(ymd(new Date()));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    // Reload the daily report whenever the selected date changes.
    api
      .get('/reports/daily', { params: { date } })
      .then((res) => {
        setData(res.data);
        setError('');
      })
      .catch(() => setError('Could not load the report'));
  }, [date]);

  const shift = (days) => {
    const d = new Date(`${date}T00:00:00`);
    d.setDate(d.getDate() + days);
    setDate(ymd(d));
  };

  const report = data && (
    <>
      <div className="cards">
        <div className="card">
          <span>Net sale</span>
          <strong>{money(data.sale.net_sale)}</strong>
        </div>
        <div className="card">
          <span>Paise aaye (net)</span>
          <strong>{money(data.totals.net)}</strong>
        </div>
        <div className="card">
          <span>Bills</span>
          <strong>{data.sale.bills}</strong>
        </div>
        <div className="card due">
          <span>Aaj ke bills ka baaqi</span>
          <strong>{money(data.credit_today)}</strong>
        </div>
      </div>

      <h3>Sale ka hisab</h3>
      <table>
        <tbody>
          <tr>
            <td>Bills ki ginti</td>
            <td className="num">{data.sale.bills}</td>
          </tr>
          <tr>
            <td>Sale (discount ke baad)</td>
            <td className="num">{money(data.sale.sale)}</td>
          </tr>
          <tr>
            <td>Discount diya</td>
            <td className="num">{money(data.sale.discount)}</td>
          </tr>
          <tr>
            <td>Return ({data.sale.returns_count})</td>
            <td className="num">- {money(data.sale.returns_value)}</td>
          </tr>
          <tr>
            <td>
              <strong>Net sale</strong>
            </td>
            <td className="num">
              <strong>{money(data.sale.net_sale)}</strong>
            </td>
          </tr>
          <tr>
            <td>Cancel hue bills</td>
            <td className="num">{data.sale.cancelled}</td>
          </tr>
        </tbody>
      </table>

      <h3>Paise ka hisab (cash, bank, wallet)</h3>
      <table>
        <thead>
          <tr>
            <th>Method</th>
            <th className="num">Aaye</th>
            <th className="num">Wapas diye</th>
            <th className="num">Net</th>
          </tr>
        </thead>
        <tbody>
          {data.collections.length === 0 && (
            <tr>
              <td colSpan="4">Aaj koi payment nahi</td>
            </tr>
          )}
          {data.collections.map((m) => (
            <tr key={m.method}>
              <td style={{ textTransform: 'capitalize' }}>{m.method}</td>
              <td className="num">{money(m.received)}</td>
              <td className="num">{m.refunded ? `- ${money(m.refunded)}` : '-'}</td>
              <td className="num">{money(m.net)}</td>
            </tr>
          ))}
          <tr className="table-total">
            <td>Total</td>
            <td className="num">{money(data.totals.received)}</td>
            <td className="num">{data.totals.refunded ? `- ${money(data.totals.refunded)}` : '-'}</td>
            <td className="num">{money(data.totals.net)}</td>
          </tr>
        </tbody>
      </table>

      <h3>Udhaar</h3>
      <table>
        <tbody>
          <tr>
            <td>Purane baaqi ka wasool (aaj)</td>
            <td className="num">{money(data.old_due_received)}</td>
          </tr>
          <tr>
            <td>Aaj ke bills me abhi baaqi</td>
            <td className="num">{money(data.credit_today)}</td>
          </tr>
        </tbody>
      </table>
    </>
  );

  return (
    <div>
      <div className="page-header no-print">
        <h2>Daily closing</h2>
        <button onClick={() => window.print()} disabled={!data}>
          Print
        </button>
      </div>

      <div className="filters no-print">
        <button type="button" className="secondary" onClick={() => shift(-1)}>
          &lt; Pichla din
        </button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button type="button" className="secondary" onClick={() => shift(1)}>
          Agla din &gt;
        </button>
        <button type="button" className="secondary" onClick={() => setDate(ymd(new Date()))}>
          Aaj
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}

      <div className="no-print">{report}</div>
      {data && <PrintPortal title={`Daily closing: ${data.date}`}>{report}</PrintPortal>}
    </div>
  );
}