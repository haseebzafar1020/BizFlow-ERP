export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const round2 = (n) => Math.round(Number(n) * 100) / 100;

export const isPositiveMoneyAmount = (value) => {
  const text =
    typeof value === 'string'
      ? value.trim()
      : typeof value === 'number' && Number.isFinite(value)
        ? String(value)
        : '';
  return /^\d+(?:\.\d{1,2})?$/.test(text) && Number(text) > 0;
};

export const computeStatus = (total, paid) =>
  paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

export const METHODS = ['cash', 'bank', 'jazzcash', 'easypaisa'];
export const pickMethod = (m) => (METHODS.includes(m) ? m : 'cash');

export const isInvalidInputError = (error) =>
  ['22P02', '22007', '22008', '22003', '22001'].includes(error && error.code);

export const isDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const date = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s;
};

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