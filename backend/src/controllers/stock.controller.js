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
 WHERE p.is_active = true AND w.is_active = true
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


// Set the exact quantity (after a stock count) and save the reason.
// The stock update and the history record happen together or not at all.
export const adjustStock = async (req, res) => {
  const client = await pool.connect();
  try {
    const { product_id, warehouse_id, new_quantity, reason } = req.body || {};

    if (!product_id || !warehouse_id) {
      return res.status(400).json({ message: 'product_id and warehouse_id are required' });
    }
    if (!Number.isInteger(new_quantity) || new_quantity < 0) {
      return res.status(400).json({ message: 'new_quantity must be a whole number, 0 or more' });
    }
    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'reason is required' });
    }

    await client.query('BEGIN');

    // Lock the row so nobody else changes it at the same time
    const current = await client.query(
      `SELECT quantity FROM stock
       WHERE product_id = $1 AND warehouse_id = $2
       FOR UPDATE`,
      [product_id, warehouse_id]
    );

    const oldQuantity = current.rows.length ? current.rows[0].quantity : 0;
    const change = new_quantity - oldQuantity;

    if (current.rows.length) {
      await client.query(
        `UPDATE stock SET quantity = $1, updated_at = NOW()
         WHERE product_id = $2 AND warehouse_id = $3`,
        [new_quantity, product_id, warehouse_id]
      );
    } else {
      await client.query(
        `INSERT INTO stock (product_id, warehouse_id, quantity)
         VALUES ($1, $2, $3)`,
        [product_id, warehouse_id, new_quantity]
      );
    }

    await client.query(
      `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
       VALUES ($1, $2, $3, 'adjustment', $4)`,
      [product_id, warehouse_id, change, reason.trim()]
    );

    await client.query('COMMIT');

    res.json({
      product_id,
      warehouse_id,
      old_quantity: oldQuantity,
      new_quantity,
      change,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Product or warehouse does not exist' });
    }
    res.status(500).json({ message: error.message });
  } finally {
    client.release();
  }
};