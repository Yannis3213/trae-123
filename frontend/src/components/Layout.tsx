import React from 'react';
import { Layout, Menu, Avatar, Dropdown, Badge } from 'antd';
import {
  FileTextOutlined,
  UploadOutlined,
  UserOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuthStore, ROLE_NAMES, ROLE_COLORS } from '../store/auth';
import { UserRole } from '../store/auth';

const { Header, Sider, Content } = Layout;

const LayoutComponent: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const menuItems = [
    {
      key: '/invitations',
      icon: <FileTextOutlined />,
      label: '媒体邀约单',
    },
  ];

  if (
    user?.role === UserRole.INVITATION_REGISTRAR ||
    user?.role === UserRole.ACCOUNT_MANAGER
  ) {
    menuItems.splice(1, 0, {
      key: '/import',
      icon: <UploadOutlined />,
      label: '批量导入',
    });
  }

  const selectedKey =
    location.pathname === '/invitations' ||
    location.pathname.startsWith('/invitations/')
      ? '/invitations'
      : location.pathname;

  const userMenu = {
    items: [
      {
        key: 'profile',
        icon: <UserOutlined />,
        label: (
          <span>
            {user?.displayName}
            <Badge
              color={ROLE_COLORS[user?.role || UserRole.ACCOUNT_MANAGER]}
              style={{ marginLeft: 8 }}
              text={ROLE_NAMES[user?.role || UserRole.ACCOUNT_MANAGER]}
            />
          </span>
        ),
        disabled: true,
      },
      { type: 'divider' as const },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: '退出登录',
        onClick: handleLogout,
      },
    ],
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={220} theme="dark" style={{ position: 'sticky', top: 0, height: '100vh' }}>
        <div
          style={{
            height: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: 15,
            fontWeight: 600,
            borderBottom: '1px solid #333',
          }}
        >
          <SafetyCertificateOutlined style={{ marginRight: 8, color: '#4096ff' }} />
          媒体邀约单校验
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0, marginTop: 8 }}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 1px 4px rgba(0,21,41,.08)',
            position: 'sticky',
            top: 0,
            zIndex: 10,
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 600 }}>
            公关传播团队 - 批量导入后校验媒体邀约单系统
          </div>
          <Dropdown menu={userMenu} placement="bottomRight">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                padding: '0 8px',
                borderRadius: 4,
              }}
            >
              <Avatar
                size="small"
                style={{ backgroundColor: '#1677ff', marginRight: 8 }}
              >
                {user?.displayName?.charAt(0) || 'U'}
              </Avatar>
              <span style={{ marginRight: 4 }}>{user?.displayName}</span>
            </div>
          </Dropdown>
        </Header>
        <Content style={{ margin: 0, minHeight: 280 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default LayoutComponent;
