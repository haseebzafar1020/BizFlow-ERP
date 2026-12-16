export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const round2 = (n) => Math.round(Number(n) * 100) / 100;

export const computeStatus = (total, paid) =>
  paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

export const METHODS = ['cash', 'bank', 'jazzcash', 'easypaisa'];
export const pickMethod = (m) => (METHODS.includes(m) ? m : 'cash');

export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

export function handleError(res, err) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(err);
  return res.status(500).json({ error: 'Server error' });
}