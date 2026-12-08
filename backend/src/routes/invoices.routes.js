import { Router } from 'express';
import {
  createInvoice,
  getInvoices,
  getInvoice,
  getCustomerBalance,
  getCustomerLedger,
  receiveCustomerPayment,
  addPayment,
  cancelInvoice,
  createReturn,
} from '../controllers/invoices.controller.js';

const router = Router();

router.get('/', getInvoices);
router.post('/', createInvoice);
router.get('/customer/:customerId/balance', getCustomerBalance);
router.get('/customer/:customerId/ledger', getCustomerLedger);
router.post('/customer/:customerId/payments', receiveCustomerPayment);
router.get('/:id', getInvoice);
router.post('/:id/payments', addPayment);
router.post('/:id/cancel', cancelInvoice);
router.post('/:id/returns', createReturn);

export default router;