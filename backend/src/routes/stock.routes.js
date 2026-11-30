import { Router } from 'express';
import {
  addStock,
  getAllStock,
  getStockByWarehouse,
  getStockByProduct,
  adjustStock,
} from '../controllers/stock.controller.js';


const router = Router();

router.get('/', getAllStock);
router.post('/', addStock);
router.get('/warehouse/:warehouseId', getStockByWarehouse);
router.get('/product/:productId', getStockByProduct);
router.post('/adjust', adjustStock);
export default router;