import { Router } from 'express';
import {
  createInvoice,
  getInvoices,
  getInvoice,
  getCustomerBalance,
  addPayment,
  cancelInvoice,
  getCustomerLedger,
} from '../controllers/invoices.controller.js';

const router = Router();

router.get('/', getInvoices);
router.get('/customer/:customerId/balance', getCustomerBalance); // /:id se pehle
router.post('/', createInvoice);
router.get('/:id', getInvoice);
router.post('/:id/payments', addPayment);
router.post('/:id/cancel', cancelInvoice);
router.get('/customer/:customerId/ledger', getCustomerLedger);

export default router;