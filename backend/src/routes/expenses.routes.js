// This file maps /api/expenses requests to expense handlers.
// app.js mounts it; handlers return expense rows, totals, or status messages.
import { Router } from 'express';
import {
  getExpenses,
  getExpenseCategories,
  createExpense,
  updateExpense,
  cancelExpense,
} from '../controllers/expenses.controller.js';

const router = Router();

// Read optional filters from the query string and return expenses and totals.
router.get('/', getExpenses);
// Read expense date, category, amount, method, and note from the body.
router.post('/', createExpense);

// before /:id
// Return common expense categories and categories already used by the shop.
router.get('/categories', getExpenseCategories);

// Read expense id and new details; only active rows can be changed.
router.put('/:id', updateExpense);
// Read expense id and cancel it so it no longer counts in totals.
router.post('/:id/cancel', cancelExpense);

// Export these endpoint mappings for app.js to mount.
export default router;
