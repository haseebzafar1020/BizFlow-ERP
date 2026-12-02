# Frontend (React + Vite)

React app for the ERP. Talks to the backend with axios. Plain CSS, no UI library.

## Setup

```bash
npm install
npm run dev
```

Open http://localhost:5173. The backend must be running on port 5000.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start dev server |
| `npm run build` | Build for production |
| `npm run preview` | Preview the build |

## Folder structure

```
src/
├── main.jsx                  Starts React, wraps app in BrowserRouter
├── App.jsx                   Routes (which URL shows which page)
├── index.css                 All styles
├── api/
│   └── client.js             axios with baseURL http://localhost:5000/api
├── components/
│   ├── Layout.jsx            Top bar, ☰ button, sidebar, page area
│   └── inventory/            Inventory components
│       ├── ProductsTab.jsx
│       ├── CategoriesTab.jsx
│       ├── StoresTab.jsx
│       ├── StockTab.jsx
│       └── HistoryTab.jsx
└── pages/
    └── Inventory.jsx         Inventory page with 5 tabs
```

Import path from a file in `components/inventory/`: `import api from '../../api/client'`

## Pages and routes

| URL | Page |
| --- | --- |
| `/` | Redirects to `/inventory` |
| `/inventory` | Inventory (Products, Categories, Stores, Stock, History) |

## Layout

- **Top bar** with ☰ button toggles the sidebar.
- **Sidebar** has links. Pages not built yet show as "(soon)".
- **Content area** shows the selected page through `<Outlet />`.
- On small screens (768px or less) the sidebar floats over the page.

## UI pattern used in every tab

- Header with title and a `+ Add ...` button.
- List or table is always visible.
- Add and edit forms open in a **popup (modal)**.
- Delete asks `window.confirm` first.
- Button classes: `danger` (red), `secondary` (grey).

## Inventory tabs

| Tab | What it does |
| --- | --- |
| Products | Add, edit, delete products. Shows category and total stock |
| Categories | Add, edit, delete categories |
| Stores | Add, edit, delete stores |
| Stock | Three actions: Add stock, Adjust stock, Transfer between stores |
| History | Stock movement log with product and store filters |

## Adding a new module (for example Customers)

1. Create `components/customers/` for its components.
2. Create `pages/Customers.jsx`.
3. In `App.jsx` add `<Route path="/customers" element={<Customers />} />`.
4. In `Layout.jsx` add a `NavLink` and remove the "(soon)" item.

## Main concepts used

React hooks (`useState`, `useEffect`), controlled forms, one `handleChange` using the input `name`, `.map()` with keys, React Router (`NavLink`, `Outlet`, `Navigate`).