import { createPortal } from 'react-dom';
import { SHOP } from '../../config/shop';

// Print-only copy of a report: shop header on top, content below
export default function PrintPortal({ title, children }) {
  return createPortal(
    <div className="print-only ledger-sheet">
      <div className="print-header">
        <h1>{SHOP.name}</h1>
        <p>{SHOP.address}</p>
        <p>Phone: {SHOP.phone}</p>
      </div>
      <h2>{title}</h2>
      {children}
    </div>,
    document.body
  );
}