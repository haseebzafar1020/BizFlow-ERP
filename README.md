# My Project 

# ERP System

## Currently In Development 🚧

A simple ERP (Enterprise Resource Planning) application built step by step to learn full stack development.

## Tech Stack

- **Frontend:** React (planned)
- **Backend:** Node.js, Express
- **Database:** PostgreSQL

## Project Structure

```
project/
├── backend/        Express API
│   └── src/
│       ├── controllers/
│       ├── db/
│       ├── routes/
│       ├── app.js
│       └── index.js
├── database/
│   ├── migrations/ SQL files that create tables
│   └── seeds/      SQL files that insert test data
├── frontend/       React app (planned)
└── README.md
```

## Setup

### 1. Database

1. Install PostgreSQL.
2. Create the user and database (run as `postgres`):

```sql
CREATE USER erp_user WITH PASSWORD 'your_password';
CREATE DATABASE erp_db OWNER erp_user;
```

3. Run the files in `database/migrations/` in number order, then `database/seeds/`.
4. Give the user access to the tables:

```sql
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO erp_user;
```

### 2. Backend

```bash
cd backend
npm install
```

Create `backend/.env` (copy from `.env.sample`):

```
PORT=5000
DATABASE_URL=postgresql://erp_user:your_password@localhost:5432/erp_db
```

Start the server:

```bash
npm run dev
```

Check it: open `http://localhost:5000/health/db`.

## API Endpoints

### Products

| Method | URL | Description |
| --- | --- | --- |
| GET | `/api/products` | List all products |
| GET | `/api/products/:id` | Get one product |
| POST | `/api/products` | Create a product |
| PUT | `/api/products/:id` | Update a product |
| DELETE | `/api/products/:id` | Delete a product |

Example body for POST and PUT:

```json
{
  "category_id": 1,
  "name": "Keyboard",
  "sku": "KEY-001",
  "cost_price": 15,
  "selling_price": 24.99,
  "stock_quantity": 30
}
```

## Progress

- [x] Database design (categories, products)
- [x] Products API (CRUD)
- [ ] Categories API
- [ ] React frontend
- [ ] Customers and suppliers
- [ ] Sales and purchase orders
- [ ] Invoices and reports

## Notes

- Never commit `.env`. Use `.env.sample` as the template.
- Prices come back as strings from PostgreSQL (`NUMERIC` type). Convert them in the frontend.

