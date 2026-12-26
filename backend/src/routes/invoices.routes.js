// This file maps /api/invoices requests to sale and customer account handlers.
// app.js mounts it; handlers return bill details, balances, or status messages.
import { Router } from 'express';
import {
  createInvoice,
  getInvoices,
  getInvoice,
  getCustomerBalance,
  getCustomerLedger,
  receiveCustomerPayment,
  createReturn,
  addPayment,
  setDueDate,
  cancelInvoice,
} from '../controllers/invoices.controller.js';

const router = Router();

// Read optional filters from the query string and return a page of bills.
router.get('/', getInvoices);
// Read sale items, customer, discount, and received amount from the body.
router.post('/', createInvoice);
// Read customer id from the URL and return unpaid total and bill count.
router.get('/customer/:customerId/balance', getCustomerBalance);
// Read customer id and optional dates; return ordered history and running due.
router.get('/customer/:customerId/ledger', getCustomerLedger);
// Read customer id and payment details; apply money to oldest bills first.
router.post('/customer/:customerId/payments', receiveCustomerPayment);
// Read invoice id from the URL and return bill items and payment history.
router.get('/:id', getInvoice);
// Read invoice id and amount, method, and note; return the updated balance.
router.post('/:id/payments', addPayment);
// Read invoice id and returned items; update stock, bill total, and any refund.
router.post('/:id/returns', createReturn);
// Read invoice id and a due date (or null); return the saved date.
router.put('/:id/due-date', setDueDate);
// Read invoice id and optional refund method; cancel the bill and restore stock.
router.post('/:id/cancel', cancelInvoice);

// Export these endpoint mappings for app.js to mount.
export default router;