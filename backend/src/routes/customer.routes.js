import { Router } from 'express';
import {
  getCustomers,
  getCustomerById,
  createCustomer,
  createCustomerOpeningBalance,
  updateCustomer,
  deleteCustomer,
} from '../controllers/customer.controller.js';

const router = Router();

router.get('/', getCustomers);
router.get('/:id', getCustomerById);
router.post('/', createCustomer);
router.post('/:id/opening-balance', createCustomerOpeningBalance);
router.put('/:id', updateCustomer);
router.delete('/:id', deleteCustomer);

export default router;