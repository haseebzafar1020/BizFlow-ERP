// This file maps /api/stock requests to inventory handlers.
// app.js mounts it; handlers return quantities, movement rows, or status data.
import { Router } from 'express';
import {
  addStock,
  getAllStock,
  getStockByWarehouse,
  getStockByProduct,
  adjustStock,
  transferStock,
  getMovements,
} from '../controllers/stock.controller.js';



const router = Router();

// Return active product quantities across all active warehouses.
router.get('/', getAllStock);
// Read product, warehouse, quantity, and optional reason; add stock and record history.
router.post('/', addStock);
// Read warehouse id from the URL and return its product quantities.
router.get('/warehouse/:warehouseId', getStockByWarehouse);
// Read product id from the URL and return quantities at each warehouse.
router.get('/product/:productId', getStockByProduct);
// Read exact count and reason from the body; save the adjustment and its history.
router.post('/adjust', adjustStock);
// Read product, source, destination, and quantity; move stock between warehouses.
router.post('/transfer', transferStock);
// Read optional product/warehouse filters and return recent stock changes.
router.get('/movements', getMovements);

// Export these endpoint mappings for app.js to mount.
export default router;