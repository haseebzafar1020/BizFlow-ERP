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

router.get('/', getSuppliers);
router.post('/', createSupplier);
router.post('/:id/opening-balance', createSupplierOpeningBalance);
router.get('/:id', getSupplier);
router.put('/:id', updateSupplier);
router.delete('/:id', deleteSupplier);

export default router;