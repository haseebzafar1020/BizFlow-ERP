// This file maps /api/categories requests to category handlers.
// app.js mounts it; handlers return category rows or status messages.
import { Router } from "express";

import {
  getCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/category.controller.js';

const router = Router();

// List categories; no request parameters are needed.
router.get('/', getCategories);
// Read the category id from the URL and return that row.
router.get('/:id', getCategoryById);
// Read a category name from the body and return the new row.
router.post('/', createCategory);
// Read the category id and replacement name; return the updated row.
router.put('/:id', updateCategory);
// Read the category id and delete it if no product uses it.
router.delete('/:id', deleteCategory);          

// Export these endpoint mappings for app.js to mount.
export default router;