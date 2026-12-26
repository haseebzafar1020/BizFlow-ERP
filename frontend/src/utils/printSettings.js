// This file stores the chosen bill format and starts browser printing.
// Invoice components use it for A4 and 58mm/80mm receipt output.
// The choice is saved in browser local storage when it is available.
const KEY = 'printMode';

// Options shown beside the invoice print button.
export const PRINT_MODES = [
  { value: 'a4', label: 'A4 bill' },
  { value: '80', label: 'Receipt 80mm' },
  { value: '58', label: 'Receipt 58mm' },
];

// Read the saved format; use A4 if storage is unavailable or has no choice.
export const getPrintMode = () => {
  try {
    return localStorage.getItem(KEY) || 'a4';
  } catch {
    return 'a4';
  }
};

// Save the selected format for the next bill.
export const setPrintMode = (mode) => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* ignore */
  }
};

// Print the visible bill as A4 or a thermal receipt using the selected format.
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