// This file maps /api/warehouses requests to warehouse handlers.
// app.js mounts it; handlers return warehouse rows or status messages.
import { Router } from 'express';
import {
  getWarehouses,
  getWarehouseById,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
} from '../controllers/warehouse.controller.js';

const router = Router();

// List active warehouses; no request parameters are needed.
router.get('/', getWarehouses);
// Read warehouse id from the URL and return that warehouse.
router.get('/:id', getWarehouseById);
// Read name, code, and address from the body and return the new warehouse.
router.post('/', createWarehouse);
// Read warehouse id and replacement details; return the updated row.
router.put('/:id', updateWarehouse);
// Read warehouse id and hide it only when its active stock is zero.
router.delete('/:id', deleteWarehouse);

// Export these endpoint mappings for app.js to mount.
export default router;