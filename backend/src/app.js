import express from 'express';
import cors from 'cors';
import pool from './db/index.js';

import productRoutes from './routes/product.routes.js';
import categoryRoutes from './routes/category.routes.js';
import warehouseRoutes from './routes/warehouse.routes.js';
import stockRoutes from './routes/stock.routes.js';
import customerRoutes from './routes/customer.routes.js';
import invoiceRoutes from './routes/invoices.routes.js';
import reportRoutes from './routes/reports.routes.js';
import supplierRoutes from './routes/suppliers.routes.js';
import purchaseRoutes from './routes/purchases.routes.js';
import expenseRoutes from './routes/expenses.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';

const app = express();

app.use(cors());
app.use(express.json());


// All routes for products and categories
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/warehouses', warehouseRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/dashboard', dashboardRoutes);
// backend health check routes
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});


// database health check route
app.get('/health/db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ status: 'ok', time: result.rows[0].now });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default app;