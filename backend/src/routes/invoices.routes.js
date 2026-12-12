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

router.get('/', getInvoices);
router.post('/', createInvoice);
router.get('/customer/:customerId/balance', getCustomerBalance);
router.get('/customer/:customerId/ledger', getCustomerLedger);
router.post('/customer/:customerId/payments', receiveCustomerPayment);
router.get('/:id', getInvoice);
router.post('/:id/payments', addPayment);
router.post('/:id/returns', createReturn);
router.put('/:id/due-date', setDueDate);
router.post('/:id/cancel', cancelInvoice);

export default router;