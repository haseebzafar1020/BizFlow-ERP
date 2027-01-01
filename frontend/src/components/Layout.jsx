// This file draws the shared header, navigation, and current page area.
// App renders it around every page; `open` controls the sidebar visibility.
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

// No props or API calls; render navigation and the page selected by the URL.
export default function Layout() {
  // Sidebar is open on big screens and closed on small screens at the start
  const [open, setOpen] = useState(window.innerWidth > 768);

  return (
    <div className="app">
      {/* The button toggles the sidebar; the menu shows the selected page below. */}
      <header className="topbar">
        <button className="hamburger" onClick={() => setOpen(!open)} aria-label="Toggle menu">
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
              to="/sales"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              Sales
            </NavLink>


            <NavLink
              to="/inventory"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              Inventory
            </NavLink>

              <NavLink
              to="/purchases"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              Purchases
            </NavLink>

            <NavLink
              to="/customers"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              Customers
            </NavLink>

            <NavLink
              to="/suppliers"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              Suppliers
            </NavLink>


            <div className="nav-group-heading">Accounts</div>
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

            <div className="nav-group-heading">System</div>
            <NavLink
              to="/backup"
              className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}
            >
              Backup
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