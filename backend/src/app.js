// This file configures the Express app, API routes, and shared middleware.
// main.js starts it; shop requests reach the controllers through these routes.
import express from 'express';
import cors from 'cors';
import pool from './db/index.js';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
import backupRoutes from './routes/backup.routes.js';

const app = express();
const allowedOrigins = (process.env.CORS_ORIGINS ??
  'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const frontendDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../frontend/dist'
);

// Allow configured browser origins; CORS does not block command-line clients.
// Requests without an Origin header, such as local tools, are allowed.
app.disable('x-powered-by');
app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.includes(origin));
    },
  })
);
app.use(express.json({ limit: '5mb' }));


// Mount each business feature under its own API path.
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
app.use('/api/backups', backupRoutes);
// Return a simple status so a local client can check that the server is running.
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});


// Check PostgreSQL too; return its time or an error if the database is unavailable.
app.get('/health/db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ status: 'ok', time: result.rows[0].now });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Return JSON 404 for API paths that no feature route recognizes.
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

if (existsSync(frontendDist)) {
  // Serve the built React app when this server also runs the shop interface.
  app.use(express.static(frontendDist));
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api') ||
      req.path.startsWith('/health')
    ) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Convert malformed JSON to 400; report other unexpected failures as 500.
app.use((error, req, res, next) => {
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  console.error(error);
  return res.status(500).json({ error: 'Server error' });
});

// Export the configured app so main.js can bind it to the local server.
export default app;