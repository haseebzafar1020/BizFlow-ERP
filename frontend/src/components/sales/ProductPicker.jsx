import { useEffect, useMemo, useRef, useState } from 'react';

export default function ProductPicker({ products, stockMap, value, pickedIds, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const boxRef = useRef(null);
  const listRef = useRef(null);

  const selected = products.find((p) => p.id === Number(value));

  // Filter by name or SKU
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
    );
  }, [products, query]);

  const stockOf = (p) => stockMap[p.id] ?? 0;
  const isDisabled = (p) =>
    (pickedIds.includes(p.id) && p.id !== Number(value)) || stockOf(p) <= 0;

  // Close when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Keep the highlighted row visible while using arrow keys
  useEffect(() => {
    const el = listRef.current?.children[active];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (p) => {
    if (isDisabled(p)) return;
    onChange(p.id);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault(); // do not submit the form
      const q = query.trim().toLowerCase();
      // Exact SKU typed or scanned: pick it directly
      const exact = products.find((p) => (p.sku || '').toLowerCase() === q);
      if (q && exact) return choose(exact);
      if (filtered[active]) choose(filtered[active]);
 } else if (e.key === 'Escape') {
  if (open) e.preventDefault();
  setOpen(false);
  setQuery('');
}
  };

  return (
    <div className="picker" ref={boxRef}>
      <input
        type="text"
        placeholder="Search name or SKU, or pick from list"
        value={open ? query : selected ? `${selected.name} (${selected.sku})` : ''}
        onFocus={() => {
          setOpen(true);
          setActive(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={handleKeyDown}
      />
      <span className="picker-arrow" onClick={() => setOpen(!open)}>
        ▾
      </span>

      {open && (
        <ul className="picker-list" ref={listRef}>
          {filtered.length === 0 && <li className="picker-empty">No product found</li>}
          {filtered.map((p, i) => (
            <li
              key={p.id}
              className={
                'picker-item' +
                (i === active ? ' active' : '') +
                (isDisabled(p) ? ' disabled' : '')
              }
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
            >
              <span>
                {p.name} <small>({p.sku})</small>
              </span>
              <small className={stockOf(p) <= 0 ? 'out' : ''}>
                {stockOf(p) <= 0
                  ? 'Out of stock'
                  : pickedIds.includes(p.id) && p.id !== Number(value)
                  ? 'Already added'
                  : `Stock: ${stockOf(p)}`}
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}