// This file manages the product catalogue and each product's stock summary.
// Product routes call these handlers to read or change product records.
import pool from '../db/index.js';
import { isInvalidInputError } from '../utils/common.js';

const PRODUCT_SELECT = `
  SELECT p.id, p.name, p.sku, p.description, p.category_id,
         c.name AS category,
         p.cost_price, p.selling_price,
         COALESCE(SUM(s.quantity), 0)::int AS total_stock
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN stock s ON s.product_id = p.id
`;

// Return active products with their category and total stock across warehouses.
export const getProducts = async (req, res) => {
  try {
    const result = await pool.query(
  `${PRODUCT_SELECT} WHERE p.is_active = true GROUP BY p.id, c.name ORDER BY p.id`
);
    res.json(result.rows);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Read the product id from the URL and return one active product.
export const getProductById = async (req, res) => {
  try {
    const result = await pool.query(
     `${PRODUCT_SELECT} WHERE p.id = $1 AND p.is_active = true GROUP BY p.id, c.name`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Read the SKU from the URL and return its active product.
export const getProductBySku = async (req, res) => {
  try {
    const result = await pool.query(
     `${PRODUCT_SELECT} WHERE p.sku = $1 AND p.is_active = true GROUP BY p.id, c.name`,
      [req.params.sku]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Creates the product. If warehouse_id and quantity are sent,
// it also adds the opening stock. Both happen together or not at all.
// Read product fields from the body and return the new product.
export const createProduct = async (req, res) => {
  const client = await pool.connect();
  try {
    const {
      category_id, warehouse_id, name, sku, description,
      cost_price, selling_price, quantity,
    } = req.body || {};

    if (!name || !sku) {
      return res.status(400).json({ message: 'name and sku are required' });
    }
    if (cost_price < 0 || selling_price < 0) {
      return res.status(400).json({ message: 'prices cannot be negative' });
    }
    if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 0)) {
      return res.status(400).json({ message: 'quantity must be a whole number, 0 or more' });
    }
    if (quantity > 0 && !warehouse_id) {
      return res.status(400).json({ message: 'warehouse_id is required when quantity is sent' });
    }

    // Product creation and any opening stock must succeed as one business action.
    await client.query('BEGIN');

    const product = await client.query(
      `INSERT INTO products (category_id, name, sku, description, cost_price, selling_price)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [category_id || null, name, sku, description || null, cost_price, selling_price]
    );

       // Save stock and its history together so the opening quantity is auditable.
       if (warehouse_id && quantity > 0) {
      await client.query(
        `INSERT INTO stock (product_id, warehouse_id, quantity)
         VALUES ($1, $2, $3)`,
        [product.rows[0].id, warehouse_id, quantity]
      );

      await client.query(
        `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
         VALUES ($1, $2, $3, 'opening', 'Opening stock')`,
        [product.rows[0].id, warehouse_id, quantity]
      );
    }

    // COMMIT makes the product and its opening stock permanent together.
    await client.query('COMMIT');
    res.status(201).json(product.rows[0]);
  } catch (error) {
    // ROLLBACK removes the product too if stock or another step fails.
    await client.query('ROLLBACK');
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23505') {
      return res.status(409).json({ message: 'SKU already exists' });
    }
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Category or warehouse does not exist' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
};

// Read the id from the URL and replacement product fields from the body.
// Return the updated product or an error when the row or SKU is invalid.
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { category_id, name, sku, description, cost_price, selling_price } = req.body || {};

    if (!name || !sku) {
      return res.status(400).json({ message: 'name and sku are required' });
    }
    if (cost_price < 0 || selling_price < 0) {
      return res.status(400).json({ message: 'prices cannot be negative' });
    }

    const result = await pool.query(
      `UPDATE products
       SET category_id = $1,
           name = $2,
           sku = $3,
           description = $4,
           cost_price = $5,
           selling_price = $6,
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [category_id || null, name, sku, description || null, cost_price, selling_price, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23505') {
      return res.status(409).json({ message: 'SKU already exists' });
    }
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Category does not exist' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Soft delete: the row stays, it is only hidden
// Read the id from the URL and hide that product from active product lists.
export const deleteProduct = async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE products
       SET is_active = false, updated_at = NOW()
       WHERE id = $1 AND is_active = true
       RETURNING id`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ message: 'Product deleted' });
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};