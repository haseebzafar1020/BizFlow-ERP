import { Router } from 'express';
import { getDailyReport, getReceivables } from '../controllers/reports.controller.js';

const router = Router();

router.get('/daily', getDailyReport);
router.get('/receivables', getReceivables);

export default router;