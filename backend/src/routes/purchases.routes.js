import { Router } from 'express';
import {
  createPurchase,
  getPurchases,
  getPurchase,
  addPurchasePayment,
  setPurchaseDueDate,
  cancelPurchase,
  getSupplierBalance,
  getSupplierLedger,
  paySupplier,
  getPayables,
} from '../controllers/purchases.controller.js';

const router = Router();

router.get('/', getPurchases);
router.post('/', createPurchase);

router.get('/payables', getPayables);
router.get('/supplier/:supplierId/balance', getSupplierBalance);
router.get('/supplier/:supplierId/ledger', getSupplierLedger);
router.post('/supplier/:supplierId/payments', paySupplier);

router.get('/:id', getPurchase);
router.post('/:id/payments', addPurchasePayment);
router.put('/:id/due-date', setPurchaseDueDate);
router.post('/:id/cancel', cancelPurchase);

export default router;