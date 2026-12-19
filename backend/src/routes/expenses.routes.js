import { Router } from 'express';
import {
  getExpenses,
  getExpenseCategories,
  createExpense,
  updateExpense,
  cancelExpense,
} from '../controllers/expenses.controller.js';

const router = Router();

router.get('/', getExpenses);
router.post('/', createExpense);

// before /:id
router.get('/categories', getExpenseCategories);

router.put('/:id', updateExpense);
router.post('/:id/cancel', cancelExpense);

export default router;
