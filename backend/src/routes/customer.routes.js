// This file maps /api/customers requests to customer handlers.
// app.js mounts it; handlers return customer, balance, or status data.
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

// List active customers; optional search text comes from the query string.
router.get('/', getCustomers);
// Read the customer id from the URL and return one active customer.
router.get('/:id', getCustomerById);
// Read customer contact fields from the body and return the new customer.
router.post('/', createCustomer);
// Read customer id, amount, date, and note; return an unpaid opening invoice.
router.post('/:id/opening-balance', createCustomerOpeningBalance);
// Read the customer id and replacement contact fields; return the updated row.
router.put('/:id', updateCustomer);
// Read the customer id and hide it only when no bills remain unpaid.
router.delete('/:id', deleteCustomer);

// Export these endpoint mappings for app.js to mount.
export default router;