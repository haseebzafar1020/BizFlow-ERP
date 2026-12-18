export const money = (n) =>
  Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });