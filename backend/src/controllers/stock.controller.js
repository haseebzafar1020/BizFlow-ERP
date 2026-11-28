import pool from '../db/index.js';

// Add stock to a warehouse (creates the row if missing, otherwise adds)
export const addStock = async (req, res) => {
  try {
    const { product_id, warehouse_id, quantity } = req.body || {};

    if (!product_id || !warehouse_id || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({
        message: 'product_id, warehouse_id and a positive whole quantity are required',
      });
    }

    const result = await pool.query(
      `INSERT INTO stock (product_id, warehouse_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (product_id, warehouse_id)
       DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity,
                     updated_at = NOW()
       RETURNING *`,
      [product_id, warehouse_id, quantity]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Product or warehouse does not exist' });
    }
    res.status(500).json({ message: error.message });
  }
};

// All stock rows (every product in every warehouse)
export const getAllStock = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.id, p.id AS product_id, p.name, p.sku,
              w.id AS warehouse_id, w.code AS warehouse, s.quantity
       FROM stock s
       JOIN products p ON p.id = s.product_id
       JOIN warehouses w ON w.id = s.warehouse_id
       ORDER BY p.name, w.code`
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Stock in one warehouse
export const getStockByWarehouse = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT s.id, p.id AS product_id, p.name, p.sku, s.quantity
       FROM stock s
       JOIN products p ON p.id = s.product_id
       WHERE s.warehouse_id = $1
       ORDER BY p.name`,
      [req.params.warehouseId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// One product in every warehouse, plus the total
export const getStockByProduct = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT w.id AS warehouse_id, w.code, w.name, s.quantity
       FROM stock s
       JOIN warehouses w ON w.id = s.warehouse_id
       WHERE s.product_id = $1
       ORDER BY w.code`,
      [req.params.productId]
    );

    const total = result.rows.reduce((sum, row) => sum + row.quantity, 0);
    res.json({ total, warehouses: result.rows });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};