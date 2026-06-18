import { Routes, Route, Navigate } from './router.jsx';
import Login from './pages/Login.jsx';
import AppLayout from './components/AppLayout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import OrderList from './pages/OrderList.jsx';
import OrderDetail from './pages/OrderDetail.jsx';
import MonthlyQueue from './pages/MonthlyQueue.jsx';

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<AppLayout />}>
        <Route path="/" element={<Navigate href="/dashboard" />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/orders" element={<OrderList />} />
        <Route path="/orders/:id" element={<OrderDetail />} />
        <Route path="/queue" element={<MonthlyQueue />} />
      </Route>
      <Route path="*" element={<Navigate href="/dashboard" />} />
    </Routes>
  );
}

export default App;
