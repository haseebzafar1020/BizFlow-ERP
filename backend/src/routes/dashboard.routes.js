import { Router } from 'express';
import { getDashboard, getProfit } from '../controllers/dashboard.controller.js';

const router = Router();

router.get('/', getDashboard);
router.get('/profit', getProfit);

export default router;
