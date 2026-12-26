// This file changes stock and records each movement for shop history.
// Stock routes call these handlers for additions, counts, and transfers.
import pool from '../db/index.js';
import { isInvalidInputError } from '../utils/common.js';


// Add stock. If the row exists, it adds to the old quantity.
// The stock change and the history record happen together.
// Read product, warehouse, quantity, and optional reason from the body.
// Return the updated stock row or an error.
export const addStock = async (req, res) => {
  const client = await pool.connect();
  try {
    const { product_id, warehouse_id, quantity, reason } = req.body || {};

    if (!product_id || !warehouse_id || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({
        message: 'product_id, warehouse_id and a positive whole quantity are required',
      });
    }

    // Save the quantity change and its audit row as one business action.
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO stock (product_id, warehouse_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (product_id, warehouse_id)
       DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity,
                     updated_at = NOW()
       RETURNING *`,
      [product_id, warehouse_id, quantity]
    );

    await client.query(
      `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
       VALUES ($1, $2, $3, 'add', $4)`,
      [product_id, warehouse_id, quantity, (reason && reason.trim()) || 'Stock added']
    );

    // COMMIT saves the quantity change and its history row together.
    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
  } catch (error) {
    // ROLLBACK avoids keeping a quantity change without its matching history.
    await client.query('ROLLBACK');
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Product or warehouse does not exist' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
};
// All stock rows (every product in every warehouse)
// Return active products' quantities grouped by their warehouse.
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
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Stock in one warehouse
// Read the warehouse id from the URL and return its product quantities.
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
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// One product in every warehouse, plus the total
// Read the product id from the URL and return warehouse quantities and their total.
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
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};


// Set the exact quantity (after a stock count) and save the reason.
// The stock update and the history record happen together or not at all.
// Read the target quantity and reason from the body; return old and new counts.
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

    // Keep the count and its reason together in one transaction.
    await client.query('BEGIN');

    // Lock the row so two stock counts cannot overwrite each other.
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

    // COMMIT saves the new count and its reason together.
    await client.query('COMMIT');

    res.json({
      product_id,
      warehouse_id,
      old_quantity: oldQuantity,
      new_quantity,
      change,
    });
  } catch (error) {
    // Undo the count if its history row or another step cannot be saved.
    await client.query('ROLLBACK');
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Product or warehouse does not exist' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
};

// Move quantity from one warehouse to another.
// Both changes and both history records happen together or not at all.
// Read product, source, destination, quantity, and optional note from the body.
// Return the quantity left at each warehouse.
export const transferStock = async (req, res) => {
  const client = await pool.connect();
  try {
    const { product_id, from_warehouse_id, to_warehouse_id, quantity, note } = req.body || {};

    if (!product_id || !from_warehouse_id || !to_warehouse_id) {
      return res.status(400).json({
        message: 'product_id, from_warehouse_id and to_warehouse_id are required',
      });
    }
    if (from_warehouse_id === to_warehouse_id) {
      return res.status(400).json({ message: 'From and To store must be different' });
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ message: 'quantity must be a positive whole number' });
    }

    await client.query('BEGIN');

    // Both warehouses must exist and be active.
    const stores = await client.query(
      `SELECT id FROM warehouses WHERE id = ANY($1) AND is_active = true`,
      [[from_warehouse_id, to_warehouse_id]]
    );
    if (stores.rows.length !== 2) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'Store not found or not active' });
    }

    // Lock the source row so two transfers cannot spend the same units.
    const source = await client.query(
      `SELECT quantity FROM stock
       WHERE product_id = $1 AND warehouse_id = $2
       FOR UPDATE`,
      [product_id, from_warehouse_id]
    );

    const available = source.rows.length ? source.rows[0].quantity : 0;
    if (available < quantity) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        message: `Not enough stock. Available: ${available}`,
      });
    }

    // Take units from the source warehouse.
    const from = await client.query(
      `UPDATE stock SET quantity = quantity - $1, updated_at = NOW()
       WHERE product_id = $2 AND warehouse_id = $3
       RETURNING quantity`,
      [quantity, product_id, from_warehouse_id]
    );

    // Add units to the destination warehouse, creating its row if needed.
    const to = await client.query(
      `INSERT INTO stock (product_id, warehouse_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (product_id, warehouse_id)
       DO UPDATE SET quantity = stock.quantity + EXCLUDED.quantity,
                     updated_at = NOW()
       RETURNING quantity`,
      [product_id, to_warehouse_id, quantity]
    );

    // Two history records
    await client.query(
      `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
       VALUES ($1, $2, $3, 'transfer_out', $4)`,
      [product_id, from_warehouse_id, -quantity, note || `Transfer to store ${to_warehouse_id}`]
    );
    await client.query(
      `INSERT INTO stock_movements (product_id, warehouse_id, quantity_change, type, reason)
       VALUES ($1, $2, $3, 'transfer_in', $4)`,
      [product_id, to_warehouse_id, quantity, note || `Transfer from store ${from_warehouse_id}`]
    );

    // COMMIT saves both warehouse quantities and both movement rows together.
    await client.query('COMMIT');

    res.json({
      product_id,
      quantity,
      from: { warehouse_id: from_warehouse_id, quantity: from.rows[0].quantity },
      to: { warehouse_id: to_warehouse_id, quantity: to.rows[0].quantity },
    });
  } catch (error) {
    // Restore both warehouse quantities if either side of the transfer fails.
    await client.query('ROLLBACK');
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Product or store does not exist' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    client.release();
  }
};


// List of every stock change, newest first.
// Optional filters: ?product_id=1&warehouse_id=2&limit=100
// Apply optional URL filters and return stock history, newest first.
export const getMovements = async (req, res) => {
  try {
    const productId = req.query.product_id ? Number(req.query.product_id) : null;
    const warehouseId = req.query.warehouse_id ? Number(req.query.warehouse_id) : null;
    const limit = Math.min(Number(req.query.limit) || 100, 500);

    const result = await pool.query(
      `SELECT m.id, m.created_at, p.sku, p.name AS product,
              w.code AS warehouse, m.quantity_change, m.type, m.reason
       FROM stock_movements m
       JOIN products p ON p.id = m.product_id
       JOIN warehouses w ON w.id = m.warehouse_id
       WHERE ($1::int IS NULL OR m.product_id = $1)
         AND ($2::int IS NULL OR m.warehouse_id = $2)
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT $3`,
      [productId, warehouseId, limit]
    );

    res.json(result.rows);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};