// This file maps /api/purchases requests to purchase and supplier handlers.
// app.js mounts it; handlers return bill details, balances, or status messages.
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
import {
  createPurchaseReturn,
  getPurchaseReturns,
} from '../controllers/purchaseReturns.controller.js';

const router = Router();

// Read optional filters from the query string and return a page of purchases.
router.get('/', getPurchases);
// Read supplier, warehouse, items, discount, and paid amount from the body.
router.post('/', createPurchase);

// Read optional search text and return amounts owed by supplier.
router.get('/payables', getPayables);
// Read supplier id and return unpaid total and bill count.
router.get('/supplier/:supplierId/balance', getSupplierBalance);
// Read supplier id and optional dates; return ordered account history.
router.get('/supplier/:supplierId/ledger', getSupplierLedger);
// Read supplier id and payment details; apply money to oldest bills first.
router.post('/supplier/:supplierId/payments', paySupplier);

// Read purchase id from the URL and return bill items and payment history.
router.get('/:id', getPurchase);
// Read purchase id and amount, method, and note; return the updated balance.
router.post('/:id/payments', addPurchasePayment);
// Read purchase id and due date (or null); return the saved date.
router.put('/:id/due-date', setPurchaseDueDate);
// Read purchase id and optional refund method; cancel and remove goods in stock.
router.post('/:id/cancel', cancelPurchase);
// Read purchase id, returned items, and optional refund details.
router.post('/:id/returns', createPurchaseReturn);
// Read purchase id and return its return records with item details.
router.get('/:id/returns', getPurchaseReturns);

// Export these endpoint mappings for app.js to mount.
export default router;