import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

export default function Layout() {
  // Sidebar is open on big screens and closed on small screens at the start
  const [open, setOpen] = useState(window.innerWidth > 768);

  return (
    <div className="app">
      {/* Top bar with the hamburger button */}
      <header className="topbar">
        <button
          className="hamburger"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
        >
          ☰
        </button>
        <span className="brand">ERP System</span>
      </header>

      <div className="app-body">
        {/* Sidebar menu */}
        <aside className={open ? 'sidebar' : 'sidebar closed'}>
          <nav>
            <NavLink
  to="/dashboard"
  className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
>
  Dashboard
</NavLink>

<NavLink
  to="/expenses"
  className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
>
  Expenses
</NavLink>

           <NavLink
  to="/transactions"
  className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
>
  Transactions
</NavLink>

            <NavLink
              to="/inventory"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              Inventory
            </NavLink>

            {/* Pages that are not built yet */}
           <NavLink to="/customers"
            className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
           >
           Customers
         </NavLink>
           

     <NavLink to="/sales"
            className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}> Sales
      </NavLink>
       <NavLink
  to="/suppliers"
  className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
>
  Suppliers
</NavLink>

<NavLink
  to="/purchases"
  className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
>
  Purchases
</NavLink>
          </nav>
        </aside>

        {/* The selected page appears here */}
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}