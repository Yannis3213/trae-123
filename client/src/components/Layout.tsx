import React from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import { authApi } from '../services/api';
import { ROLE_NAMES } from '../types';

const Layout: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

  const menuItems = [
    { path: '/dashboard', label: '首页' },
    { path: '/orders', label: '偏差处理单' },
    { path: '/batch', label: '批量操作' },
    { path: '/warnings', label: '偏差预警' },
    { path: '/reviews', label: '用电复盘' },
    { path: '/compensations', label: '补偿确认' },
    { path: '/exceptions', label: '异常日志' },
  ];

  const isActive = (path: string) => {
    return location.pathname.startsWith(path);
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch (error) {
      console.error('Logout failed:', error);
    } finally {
      logout();
      navigate('/login');
    }
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">偏差管理系统</div>
        <ul className="sidebar-menu">
          {menuItems.map((item) => (
            <li key={item.path}>
              <Link
                to={item.path}
                className={isActive(item.path) ? 'active' : ''}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </aside>
      <div className="main-content">
        <header className="header">
          <div></div>
          <div className="header-user">
            <span>
              {user?.name} ({user?.role ? ROLE_NAMES[user.role] : ''})
            </span>
            <button className="btn btn-default" onClick={handleLogout}>
              退出
            </button>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
