import { Router } from 'express';
import {
  addStock,
  getAllStock,
  getStockByWarehouse,
  getStockByProduct,
  adjustStock,
  transferStock,
  getMovements,
} from '../controllers/inventory/stock.controller.js';



const router = Router();

router.get('/', getAllStock);
router.post('/', addStock);
router.get('/warehouse/:warehouseId', getStockByWarehouse);
router.get('/product/:productId', getStockByProduct);
router.post('/adjust', adjustStock);
router.post('/transfer', transferStock);
router.get('/movements', getMovements);
export default router;