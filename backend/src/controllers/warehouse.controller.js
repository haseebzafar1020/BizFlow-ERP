// This file manages the shop's warehouses and store locations.
// Warehouse routes call these handlers to read or change location records.
import pool from '../db/index.js';
import { isInvalidInputError } from '../utils/common.js';
// get warehouse 
// Return all active warehouse rows.
export const getWarehouses = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM warehouses WHERE is_active = true ORDER BY id'
    );
    res.json(result.rows);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// get warehouse by id
// Read the warehouse id from the URL and return that row or 404.
export const getWarehouseById = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM warehouses WHERE id = $1',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Warehouse not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

//post for creating a new warehouse  
// Read name, code, and address from the body and return the new warehouse.
export const createWarehouse = async (req, res) => {
  try {
    const { name, code, address } = req.body || {};

    if (!name || !name.trim() || !code || !code.trim()) {
      return res.status(400).json({ message: 'name and code are required' });
    }

    const result = await pool.query(
      `INSERT INTO warehouses (name, code, address)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name.trim(), code.trim().toUpperCase(), address || null]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23505') {
      return res.status(409).json({ message: 'Warehouse code already exists' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};


// put for update warehouse 
// Read the id from the URL and replacement details from the body.
// Return the updated warehouse or an error.
export const updateWarehouse = async (req, res) => {
  try {
    const { name, code, address } = req.body || {};

    if (!name || !name.trim() || !code || !code.trim()) {
      return res.status(400).json({ message: 'name and code are required' });
    }

    const result = await pool.query(
      `UPDATE warehouses
       SET name = $1, code = $2, address = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [name.trim(), code.trim().toUpperCase(), address || null, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Warehouse not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23505') {
      return res.status(409).json({ message: 'Warehouse code already exists' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};




// Soft delete, but only when the store has no stock left
// Read the warehouse id from the URL and hide it only when its active stock is zero.
export const deleteWarehouse = async (req, res) => {
  try {
    const stock = await pool.query(
      `SELECT COALESCE(SUM(s.quantity), 0)::int AS total
       FROM stock s
       JOIN products p ON p.id = s.product_id
       WHERE s.warehouse_id = $1 AND p.is_active = true`,
      [req.params.id]
    );

    if (stock.rows[0].total > 0) {
      return res.status(409).json({
        message: 'Store still has stock. Move or remove the stock first.',
      });
    }

    const result = await pool.query(
      `UPDATE warehouses
       SET is_active = false, updated_at = NOW()
       WHERE id = $1 AND is_active = true
       RETURNING id`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Warehouse not found' });
    }

    res.json({ message: 'Warehouse deleted' });
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};