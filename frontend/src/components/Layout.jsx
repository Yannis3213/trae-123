import { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Toast, { showToast } from './Toast';
import Modal from './Modal';
import { getUserRoleName } from '../utils/constants';
import { authAPI } from '../api';

const DEMO_ACCOUNTS = [
  { username: 'registrar1', name: '张登记', role: '看车预约登记员' },
  { username: 'auditor1', name: '李审核', role: '看车预约审核主管' },
  { username: 'reviewer1', name: '王复核', role: '二手车交易平台复核负责人' },
  { username: 'consultant1', name: '陈顾问', role: '车源顾问' },
  { username: 'appraiser1', name: '刘评估', role: '评估师' },
  { username: 'manager1', name: '赵经理', role: '门店经理' },
];

export default function Layout() {
  const { user, logout, switchRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [switchingUser, setSwitchingUser] = useState(null);

  const menuItems = [
    { path: '/dashboard', label: '📊 数据概览', icon: '📊' },
    { path: '/appointments', label: '📋 预约单列表', icon: '📋' },
    { path: '/my-queue', label: '👥 我的队列', icon: '👥', show: !!user?.queue_role || user?.role === 'auditor' },
    { path: '/appointments/new', label: '➕ 新建预约单', icon: '➕', show: user?.role === 'registrar' },
  ].filter(item => item.show !== false);

  const activePath = menuItems.find(item => location.pathname.startsWith(item.path))?.path || location.pathname;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSwitchRole = async (username) => {
    setSwitchingUser(username);
    try {
      await switchRole(username, '123456');
      setShowSwitchModal(false);
      showToast(`已切换到 ${DEMO_ACCOUNTS.find(a => a.username === username)?.name || username}`, 'success');
      navigate('/dashboard');
    } catch (e) {
      showToast('切换失败', 'error');
    } finally {
      setSwitchingUser(null);
    }
  };

  return (
    <>
      <div className="header">
        <div className="header-title">
          🚗 二手车交易平台-月底集中处理看车预约单系统
        </div>
        <div className="header-user">
          <div className="user-info">
          <span>{user?.name}</span>
          <span className="user-role">{getUserRoleName(user)}</span>
          <div className="role-switcher">
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  handleSwitchRole(e.target.value);
                }
              }}
            >
              <option value="">切换角色</option>
              {DEMO_ACCOUNTS.map(acc => (
                <option key={acc.username} value={acc.username}>
                  {acc.name} - {acc.role}
                </option>
              ))}
            </select>
          </div>
          <button className="default" style={{ padding: '4px 12px', fontSize: '12px' }} onClick={() => setShowSwitchModal(true)}>
            🔄 切换
          </button>
          <button className="default" style={{ padding: '4px 12px', fontSize: '12px' }} onClick={handleLogout}>
            退出
          </button>
          </div>
        </div>
      </div>
      <div className="main-layout">
        <div className="sidebar">
          {menuItems.map(item => (
            <div
              key={item.path}
              className={`menu-item ${activePath === item.path ? 'active' : ''}`}
              onClick={() => navigate(item.path)}
            >
              {item.label}
            </div>
          ))}
        </div>
        <div className="content">
          <Outlet />
        </div>
      </div>
      <Toast />

      {showSwitchModal && (
        <Modal
          title="切换角色"
          onClose={() => setShowSwitchModal(false)}
        >
          <div style={{ display: 'grid', gap: '8px' }}>
            {DEMO_ACCOUNTS.map(acc => (
              <button
              key={acc.username}
              className="default"
              style={{ justifyContent: 'space-between', textAlign: 'left' }}
              onClick={() => handleSwitchRole(acc.username)}
              disabled={switchingUser === acc.username}
            >
              <span>{acc.name}</span>
              <span style={{ color: '#8c8c8c', fontSize: '12px' }}>{acc.role}</span>
            </button>
          ))}
          <p style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '16px', textAlign: 'center' }}>
            所有演示账号密码均为：123456
          </p>
          </div>
        </Modal>
      )}
    </>
  );
}
