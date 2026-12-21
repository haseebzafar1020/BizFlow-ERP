import pool from '../db/index.js';
import { isInvalidInputError } from '../utils/common.js';



// get request to fetch all categories
export const getCategories = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM categories ORDER BY id');
    res.json(result.rows);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

//get request to fetch category by id
export const getCategoryById = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM categories WHERE id = $1', [req.params.id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Category not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};




// post request to create a new category
export const createCategory = async (req, res) => {
  try {
    const { name } = req.body || {};

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'name is required' });
    }

    const result = await pool.query(
      'INSERT INTO categories (name) VALUES ($1) RETURNING *',
      [name.trim()]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23505') {
      return res.status(409).json({ message: 'Category name already exists' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};


// put request to update a category
export const updateCategory = async (req, res) => {
  try {
    const { name } = req.body || {};

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'name is required' });
    }

    const result = await pool.query(
      'UPDATE categories SET name = $1 WHERE id = $2 RETURNING *',
      [name.trim(), req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Category not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23505') {
      return res.status(409).json({ message: 'Category name already exists' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// delete request to delete a category

export const deleteCategory = async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM categories WHERE id = $1 RETURNING id',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Category not found' });
    }

    res.json({ message: 'Category deleted' });
  } catch (error) {
    if (isInvalidInputError(error)) return res.status(400).json({ message: 'Invalid input' });
    if (error.code === '23503') {
      return res.status(409).json({ message: 'Category has products and cannot be deleted' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};