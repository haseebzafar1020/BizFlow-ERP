# ERP System

A simple ERP built step by step to learn full-stack development.

**Stack:** React (Vite) · Node.js + Express · PostgreSQL

## Project structure

```
project/
├── backend/     Express API
├── frontend/    React app
├── database/    SQL migrations and seeds
└── README.md
```

Each folder has its own README with details.

## Quick start

1. **Database:** create the database and run the SQL files (see `database/README.md`).
2. **Backend:**
   ```bash
   cd backend
   npm install
   npm run dev
   ```
   API runs on http://localhost:5000
3. **Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   App runs on http://localhost:5173

## Progress

| Module | Status |
| --- | --- |
| Inventory: categories, products, stores, stock, history | Done |
| App layout: hamburger menu and sidebar | Done |
| Customers and Suppliers | Coming next |
| Sales orders | Planned |
| Purchase orders | Planned |
| Invoices and reports | Planned |
| Login and roles | Planned |

## Notes

- Never commit `.env` (it has the database password). Use `.env.sample` as a template.
- Deleting a product, store, customer or supplier is a soft delete (`is_active = false`), so old history is kept.