// This file maps /api/reports requests to report handlers.
// app.js mounts it; each handler returns calculated report data as JSON.
import { Router } from 'express';
import { getDailyReport, getReceivables } from '../controllers/reports.controller.js';

const router = Router();

// Read an optional date from the query string and return that day's sales report.
router.get('/daily', getDailyReport);
// Read optional search text and return customer balances by age and overdue state.
router.get('/receivables', getReceivables);

// Export these endpoint mappings for app.js to mount.
export default router;