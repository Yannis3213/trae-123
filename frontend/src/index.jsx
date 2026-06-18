import { render } from 'solid-js/web';
import { Router, Navigate, Outlet } from './router.jsx';
import AppLayout from './components/AppLayout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import OrderList from './pages/OrderList.jsx';
import OrderDetail from './pages/OrderDetail.jsx';
import MonthlyQueue from './pages/MonthlyQueue.jsx';
import './styles/global.css';

const routes = [
  {
    path: '/login',
    element: () => <Login />,
  },
  {
    path: '/',
    element: () => <AppLayout />,
    children: [
      { path: '/', element: () => <Navigate href="/dashboard" /> },
      { path: '/dashboard', element: () => <Dashboard /> },
      { path: '/orders', element: () => <OrderList /> },
      { path: '/orders/:id', element: () => <OrderDetail /> },
      { path: '/queue', element: () => <MonthlyQueue /> },
    ],
  },
  {
    path: '*',
    element: () => <Navigate href="/dashboard" />,
  },
];

const root = document.getElementById('root');

render(
  () => <Router routes={routes} />,
  root
);
