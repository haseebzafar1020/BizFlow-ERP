// This file maps /api/suppliers requests to supplier handlers.
// app.js mounts it; handlers return supplier, balance, or status data.
import { Router } from 'express';
import {
  getSuppliers,
  getSupplier,
  createSupplier,
  createSupplierOpeningBalance,
  updateSupplier,
  deleteSupplier,
} from '../controllers/suppliers.controller.js';

const router = Router();

// List active suppliers with optional search text and each supplier's due amount.
router.get('/', getSuppliers);
// Read supplier contact details and optional opening balance from the body.
router.post('/', createSupplier);
// Read supplier id, amount, date, and note; return a new opening balance row.
router.post('/:id/opening-balance', createSupplierOpeningBalance);
// Read supplier id from the URL and return its details and due amount.
router.get('/:id', getSupplier);
// Read supplier id and replacement contact details; return the updated row.
router.put('/:id', updateSupplier);
// Read supplier id and hide it only after all open bills are paid.
router.delete('/:id', deleteSupplier);

// Export these endpoint mappings for app.js to mount.
export default router;