// This file holds small rules shared by backend controllers.
// It covers money, dates, payment states, and consistent HTTP errors.
// Controllers import these helpers instead of repeating those rules.
// Carry an HTTP status and message from a controller to the shared error handler.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Return a money value rounded to two decimal places before totals are compared.
export const round2 = (n) => Math.round(Number(n) * 100) / 100;

// Return true only for a positive amount with no more than two decimal places.
export const isPositiveMoneyAmount = (value) => {
  const text =
    typeof value === 'string'
      ? value.trim()
      : typeof value === 'number' && Number.isFinite(value)
        ? String(value)
        : '';
  return /^\d+(?:\.\d{1,2})?$/.test(text) && Number(text) > 0;
};

// Return paid, partial, or unpaid based on the bill total and money received.
export const computeStatus = (total, paid) =>
  paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

// Allowed ways for the shop to receive or send money.
export const METHODS = ['cash', 'bank', 'jazzcash', 'easypaisa'];
// Return a supported method, or cash when the requested method is not allowed.
export const pickMethod = (m) => (METHODS.includes(m) ? m : 'cash');

// Return true for PostgreSQL input errors that should become HTTP 400 responses.
export const isInvalidInputError = (error) =>
  ['22P02', '22007', '22008', '22003', '22001'].includes(error && error.code);

// Return true only for a real calendar date written as YYYY-MM-DD.
export const isDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const date = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s;
};

// Send known input errors to the customer and log unexpected server errors.
export function handleError(res, err) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (isInvalidInputError(err)) {
    return res.status(400).json({ error: 'Invalid input' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Server error' });
}