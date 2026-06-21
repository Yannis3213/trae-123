import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Dropdown, Avatar, Badge, Button } from 'antd';
import {
  DashboardOutlined,
  FileTextOutlined,
  HistoryOutlined,
  BarChartOutlined,
  NotificationOutlined,
  UserOutlined,
  LogoutOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useAuthStore } from './store/auth.js';
import { useEffect, useState } from 'react';
import { notificationApi } from './services/api.js';

import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import WorkbenchPage from './pages/WorkbenchPage.jsx';
import OrdersListPage from './pages/OrdersListPage.jsx';
import OrderDetailPage from './pages/OrderDetailPage.jsx';
import CreateOrderPage from './pages/CreateOrderPage.jsx';
import HistoryTracePage from './pages/HistoryTracePage.jsx';
import BatchProcessPage from './pages/BatchProcessPage.jsx';
import StatisticsPage from './pages/StatisticsPage.jsx';

const { Header, Sider, Content } = Layout;

const PrivateRoute = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children || <Outlet />;
};

const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    try {
      const res = await notificationApi.list();
      if (res.success) {
        setNotifications(res.data || []);
        setUnreadCount((res.data || []).filter((n) => !n.is_read).length);
      }
    } catch (e) {}
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getMenuItems = () => {
    const base = [
      { key: '/dashboard', icon: <DashboardOutlined />, label: '工作台' },
      { key: '/orders', icon: <FileTextOutlined />, label: '配镜订单' },
      { key: '/orders/create', icon: <SettingOutlined />, label: '新建订单' },
      { key: '/batch', icon: <FileTextOutlined />, label: '批量处理' },
      { key: '/history', icon: <HistoryOutlined />, label: '历史追溯' },
      { key: '/statistics', icon: <BarChartOutlined />, label: '统计导出' },
    ];
    return base;
  };

  const menuMap = {
    optometrist: ['/dashboard', '/orders', '/orders/create', '/batch', '/history', '/statistics'],
    ophthalmologist: ['/dashboard', '/orders', '/batch', '/history', '/statistics'],
    operations_manager: ['/dashboard', '/orders', '/batch', '/history', '/statistics'],
  };

  const allowedMenu = (menuMap[user?.role] || []).map((k) =>
    getMenuItems().find((i) => i.key === k)
  ).filter(Boolean);

  const userMenuItems = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: `${user?.real_name || ''}（${
        { optometrist: '验光师', ophthalmologist: '眼科医生', operations_manager: '运营主管' }[user?.role] || ''
      }）`,
      disabled: true,
    },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout,
    },
  ];

  return (
    <Layout className="app-container">
      <Sider width={220} style={{ background: '#001529', position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}>
        <div style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 15, fontWeight: 600, padding: '0 16px', textAlign: 'center', lineHeight: 1.4 }}>
          眼科诊所<br />配镜订单系统
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={allowedMenu}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 1px 4px rgba(0,21,41,0.08)',
            position: 'sticky',
            top: 0,
            zIndex: 10,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 500 }}>
            {getMenuItems().find((i) => i.key === location.pathname)?.label || '系统'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Dropdown
              menu={{
                items: notifications.slice(0, 10).map((n) => ({
                  key: n.id,
                  label: (
                    <div onClick={async () => {
                      try { await notificationApi.markRead(n.id); } catch (e) {}
                      if (n.order_id) navigate(`/orders/${n.order_id}`);
                      loadNotifications();
                    }}>
                      <div style={{ fontWeight: n.is_read ? 400 : 600 }}>{n.title}</div>
                      <div style={{ fontSize: 12, color: '#8c8c8c' }}>{n.content}</div>
                    </div>
                  ),
                })),
              }}
              trigger={['click']}
            >
              <Badge count={unreadCount} size="small">
                <Button type="text" icon={<NotificationOutlined style={{ fontSize: 18 }} />} />
              </Badge>
            </Dropdown>
            <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <Avatar icon={<UserOutlined />} style={{ background: '#1677ff' }} />
                <span>{user?.real_name || user?.username}</span>
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content className="layout-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<PrivateRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<WorkbenchPage />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/orders" element={<OrdersListPage />} />
            <Route path="/orders/create" element={<CreateOrderPage />} />
            <Route path="/orders/:id" element={<OrderDetailPage />} />
            <Route path="/batch" element={<BatchProcessPage />} />
            <Route path="/history" element={<HistoryTracePage />} />
            <Route path="/statistics" element={<StatisticsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Router>
  );
}
