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
            <span className="nav-item disabled">Suppliers (soon)</span>

     <NavLink to="/sales"
            className={({ isActive }) => (isActive ? 'nav-item active' : 'nav-item')}> Sales
      </NavLink>
      
            <span className="nav-item disabled">Purchases (soon)</span>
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