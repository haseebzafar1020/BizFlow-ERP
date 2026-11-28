import pool from '../db/index.js';


export const getProducts = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT p.id, p.name, p.sku, c.name AS category,
             p.cost_price, p.selling_price, p.stock_quantity
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      ORDER BY p.id
    `);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

 // get  request  by Id
export const getProductById = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(`
      SELECT p.id, p.name, p.sku, c.name AS category,
             p.cost_price, p.selling_price, p.stock_quantity
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// using post request to create a new product.
export const createProduct = async (req, res) => {
  try {
    const { category_id, name, sku, description, cost_price, selling_price, stock_quantity } = req.body;

    // validation
    if (!name || !sku) {
      return res.status(400).json({ message: 'name and sku are required' });
    }
    if (cost_price < 0 || selling_price < 0) {
      return res.status(400).json({ message: 'prices cannot be negative' });
    }

    const result = await pool.query(
      `INSERT INTO products
         (category_id, name, sku, description, cost_price, selling_price, stock_quantity)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [category_id, name, sku, description, cost_price, selling_price, stock_quantity ?? 0]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'SKU already exists' });
    }
    res.status(500).json({ message: error.message });
  }
};


//put request to update a product by id
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { category_id, name, sku, description, cost_price, selling_price, stock_quantity } = req.body;

    if (!name || !sku) {
      return res.status(400).json({ message: 'name and sku are required' });
    }
    if (cost_price < 0 || selling_price < 0 || stock_quantity < 0) {
      return res.status(400).json({ message: 'prices and stock cannot be negative' });
    }

    const result = await pool.query(
      `UPDATE products
       SET category_id = $1,
           name = $2,
           sku = $3,
           description = $4,
           cost_price = $5,
           selling_price = $6,
           stock_quantity = $7,
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [category_id, name, sku, description, cost_price, selling_price, stock_quantity, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'SKU already exists' });
    }
    res.status(500).json({ message: error.message });
  }
};


//delete product by id

export const deleteProduct = async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM products WHERE id = $1 RETURNING id',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({ message: 'Product deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};