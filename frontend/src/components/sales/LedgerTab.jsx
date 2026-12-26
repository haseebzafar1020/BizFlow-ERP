// This tab shows one customer's sales, payments, opening due, and unpaid bills.
// It calls customer and ledger APIs; `customerId`, dates, and `data` drive the report.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../api/client';
import { money } from './InvoicesTab'; // behtar: utils/money.js mein shift kar dein
import { SHOP } from '../../config/shop';
import ReceivePaymentModal from './ReceivePaymentModal';

const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB');

/* Use the same customer statement layout on screen and on paper. */
function LedgerSheet({ data, from, to }) {
  const { customer, summary, rows, open_bills: openBills } = data;
  const hasOpening = Number(summary.opening_balance) !== 0;

  return (
    <>
      <h2 className="ledger-title">
        Statement: {customer.name}
        {from || to ? ` (${from || 'start'} to ${to || 'today'})` : ''}
      </h2>

      <div className="cards">
        <div className="card">
          <span>Total sale</span>
          <strong>{money(summary.total_sale)}</strong>
        </div>
        <div className="card">
          <span>Total paid</span>
          <strong>{money(summary.total_paid)}</strong>
        </div>
        <div className="card due">
          <span>Baaqi (Due)</span>
          <strong>{money(summary.due)}</strong>
        </div>
        <div className="card">
          <span>Open bills</span>
          <strong>{summary.open_bills}</strong>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Detail</th>
            <th className="num">Bill (Debit)</th>
            <th className="num">Paid (Credit)</th>
            <th className="num">Balance</th>
          </tr>
        </thead>
        <tbody>
          {hasOpening && (
            <tr>
              <td colSpan="4">Opening balance</td>
              <td className="num">{money(summary.opening_balance)}</td>
            </tr>
          )}
          {rows.length === 0 && (
            <tr>
              <td colSpan="5">No entries</td>
            </tr>
          )}
          {rows.map((r) => (
            <tr key={`${r.kind}-${r.ref_id}`}>
              <td>{fmtDate(r.date)}</td>
              <td>{r.detail}</td>
              <td className="num">{r.debit ? money(r.debit) : ''}</td>
              <td className="num">{r.credit ? money(r.credit) : ''}</td>
              <td className="num">{money(r.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Unpaid bills</h3>
      {openBills.length === 0 ? (
        <p className="muted">No unpaid bills</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Bill no</th>
              <th>Date</th>
              <th className="num">Total</th>
              <th className="num">Paid</th>
              <th className="num">Baaqi</th>
            </tr>
          </thead>
          <tbody>
            {openBills.map((b) => (
              <tr key={b.id}>
                <td>{b.is_opening ? 'Opening balance' : b.invoice_no}</td>
                <td>{fmtDate(b.created_at)}</td>
                <td className="num">{money(b.total)}</td>
                <td className="num">{money(b.amount_paid)}</td>
                <td className="num">{money(b.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

// Select a customer and date range, then show or print their account statement.
export default function LedgerTab({ initialCustomerId }) {
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState(initialCustomerId || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  // "Show" dabane par dobara load karne ke liye
  const [reloadKey, setReloadKey] = useState(0);
  const [paymentCustomer, setPaymentCustomer] = useState(null);

  // GET /customers supplies the selector and chooses an initial customer.
  useEffect(() => {
    let ignore = false;
    api
      .get('/customers')
      .then((res) => {
        if (ignore) return;
        setCustomers(res.data);
        setCustomerId((cur) => cur || initialCustomerId || res.data[0]?.id || '');
      })
      .catch(() => {
        if (!ignore) setError('Could not load customers');
      });
    return () => {
      ignore = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow a customer selection passed from another page or tab.
  useEffect(() => {
    if (initialCustomerId) setCustomerId(initialCustomerId);
  }, [initialCustomerId]);

  // GET the selected customer's ledger; ignore a response after inputs change.
  useEffect(() => {
    if (!customerId) return;
    let ignore = false;

    (async () => {
      try {
        const res = await api.get(`/invoices/customer/${customerId}/ledger`, {
          params: { from: from || undefined, to: to || undefined },
        });
        if (ignore) return;
        setData(res.data);
        setError('');
      } catch {
        if (ignore) return;
        setData(null);
        setError('Could not load the ledger');
      }
    })();

    return () => {
      ignore = true;
    };
    // from/to jaan boojh kar nahi: wo "Show" dabane par apply hote hain
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, reloadKey]);

  const selectedCustomer = customers.find((customer) => String(customer.id) === String(customerId));
  const isWalkin = selectedCustomer?.is_walkin || /walk[\s-]*in/i.test(selectedCustomer?.name || '');

  return (
    <div>
      <div className="page-header no-print">
        <h2>Customer Ledger</h2>
        <button type="button" onClick={() => window.print()} disabled={!data}>
          Print
        </button>
      </div>

      <form
        className="filters no-print"
        onSubmit={(e) => {
          e.preventDefault();
          setReloadKey((k) => k + 1);
        }}
      >
        <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {selectedCustomer && !isWalkin && (
          <button type="button" onClick={() => setPaymentCustomer(selectedCustomer)}>
            Receive payment
          </button>
        )}
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <button type="submit">Show</button>
      </form>

      {error && <p className="error-text">{error}</p>}

      {/* Screen version */}
      {data && (
        <div id="ledger-print" className="screen-only">
          <LedgerSheet data={data} from={from} to={to} />
        </div>
      )}

      {/* Print version (sirf print mein nazar aata hai) */}
      {data &&
        createPortal(
          <div className="print-only ledger-sheet">
            <div className="print-header">
              <h1>{SHOP.name}</h1>
              <p>{SHOP.address}</p>
              <p>Phone: {SHOP.phone}</p>
            </div>
            <LedgerSheet data={data} from={from} to={to} />
          </div>,
          document.body
        )}
      {paymentCustomer && (
        <ReceivePaymentModal
          customerId={paymentCustomer.id}
          customerName={paymentCustomer.name}
          onClose={() => setPaymentCustomer(null)}
          onSaved={() => setReloadKey((key) => key + 1)}
        />
      )}
    </div>
  );
}