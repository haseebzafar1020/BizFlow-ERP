const KEY = 'printMode';

export const PRINT_MODES = [
  { value: 'a4', label: 'A4 bill' },
  { value: '80', label: 'Receipt 80mm' },
  { value: '58', label: 'Receipt 58mm' },
];

export const getPrintMode = () => {
  try {
    return localStorage.getItem(KEY) || 'a4';
  } catch {
    return 'a4';
  }
};

export const setPrintMode = (mode) => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* ignore */
  }
};

// Prints the open bill as A4 or as a thermal receipt
export function printBill(mode) {
  if (mode === 'a4') {
    window.print();
    return;
  }

  const style = document.createElement('style');
  style.textContent = `@page { size: ${mode === '58' ? '58mm' : '80mm'} auto; margin: 2mm; }`;
  document.head.appendChild(style);
  document.body.dataset.print = 'thermal';

  const cleanup = () => {
    document.body.removeAttribute('data-print');
    style.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);

  window.print();
}