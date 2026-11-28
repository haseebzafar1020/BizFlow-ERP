import { Router } from 'express';

import {  getProductById } from '../Controller/product.controller.js';

import { getProducts } from '../Controller/product.controller.js';
import { createProduct } from '../Controller/product.controller.js';
import { updateProduct } from '../Controller/product.controller.js';
import { deleteProduct } from '../Controller/product.controller.js';


const router = Router();

router.get('/', getProducts);

router.get('/:id',getProductById);
router.post('/', createProduct);
router.put('/:id', updateProduct);
router.delete('/:id', deleteProduct);

export default router;