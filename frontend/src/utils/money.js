// This file formats amounts for display in pages, tables, and printed documents.
// Components use it for labels; calculations and validation happen elsewhere.
// Return a number with local separators and at most two decimal places.
export const money = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });