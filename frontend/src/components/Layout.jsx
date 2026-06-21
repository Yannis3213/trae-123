import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

function Layout({ children }) {
  const { user, logout, isAcademicTeacher, isHeadTeacher, isPrincipal } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getRoleLabel = () => {
    if (isAcademicTeacher()) return '教务老师';
    if (isHeadTeacher()) return '班主任';
    if (isPrincipal()) return '校区校长';
    return user?.role || '';
  };

  const menuItems = [
    { path: '/dashboard', label: '工作台', icon: '📊' },
    { path: '/service-orders', label: '课程服务单', icon: '📋' },
    { path: '/create-order', label: '登记服务单', icon: '✏️', roles: ['教务老师'] },
    { path: '/students', label: '学员档案', icon: '👨‍🎓' },
    { path: '/history-trace', label: '历史追溯', icon: '🔍' },
  ];

  const filteredMenuItems = menuItems.filter(item => {
    if (!item.roles) return true;
    return item.roles.includes(user?.role);
  });

  return (
    <div className="layout">
      <aside className="sidebar">
        <h2>K12培训机构</h2>
        <nav>
          <ul>
            {filteredMenuItems.map(item => (
              <li key={item.path}>
                <NavLink to={item.path} className={({ isActive }) => isActive ? 'active' : ''}>
                  {item.icon} {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="main-content">
        <header className="header">
          <h1>历史记录追溯课程服务单系统</h1>
          <div className="user-info">
            <span className="role-badge">{getRoleLabel()}</span>
            <span>欢迎，{user?.name}</span>
            <button onClick={handleLogout}>退出</button>
          </div>
        </header>
        <main className="content">
          {children}
        </main>
      </div>
    </div>
  );
}

export default Layout;
