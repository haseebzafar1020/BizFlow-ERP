import { Router } from 'express';
import {
  createInvoice,
  getInvoices,
  getInvoice,
  addPayment,
  cancelInvoice,
} from '../controllers/invoices.controller.js';

const router = Router();

router.get('/', getInvoices);
router.post('/', createInvoice);
router.get('/:id', getInvoice);
router.post('/:id/payments', addPayment);
router.post('/:id/cancel', cancelInvoice);

export default router;