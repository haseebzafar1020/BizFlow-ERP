// This file maps /api/dashboard requests to dashboard calculations.
// app.js mounts it; both handlers return calculated figures as JSON.
import { Router } from 'express';
import { getDashboard, getProfit } from '../controllers/dashboard.controller.js';

const router = Router();

// Return today, month, balances, stock values, and the recent sales trend.
router.get('/', getDashboard);
// Read optional from/to dates and return profit and cash figures.
router.get('/profit', getProfit);

// Export these endpoint mappings for app.js to mount.
export default router;
