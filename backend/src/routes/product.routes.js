// This file maps /api/products requests to product handlers.
// app.js mounts it; handlers return product rows or status messages.
import { Router } from 'express';

import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from '../controllers/product.controller.js';

const router = Router();


// List active products with their current total stock.
router.get('/', getProducts);
// Read the product id from the URL and return its details.
router.get('/:id',getProductById);
// Read product fields and optional opening stock from the body.
router.post('/', createProduct);
// Read the product id and replacement fields; return the updated product.
router.put('/:id', updateProduct);
// Read the product id and hide it from active product lists.
router.delete('/:id', deleteProduct);

// Export these endpoint mappings for app.js to mount.
export default router;