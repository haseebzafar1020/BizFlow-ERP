// This file formats dates for request filters and due-date shortcuts.
// Pages and forms use these helpers so dates match the backend's YYYY-MM-DD format.
// Neither helper calls the API.
// Return a local calendar date as YYYY-MM-DD for date inputs and API filters.
export const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Return the date n days from today in the same format as ymd.
export const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return ymd(d);
};