import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Inventory from './pages/Inventory';
import Customers from './pages/Customers';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/inventory" replace />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/customers" element={<Customers />} />
      </Route>
    </Routes>
  );
}