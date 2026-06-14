import React from 'react';
import { createRootRoute, Outlet, Link, useNavigate } from '@tanstack/react-router';
import { Layout, Menu, Dropdown, Button, Avatar, Space, Badge } from 'antd';
import {
  UnorderedListOutlined,
  FileAddOutlined,
  AppstoreOutlined,
  UserOutlined,
  LogoutOutlined,
  SwitcherOutlined,
  DashboardOutlined
} from '@ant-design/icons';
import { AuthProvider, useAuth } from '../utils/auth';
import { ROLE_NAMES } from '../utils/constants';

const { Header, Content, Sider } = Layout;

const RootContent: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate({ to: '/login' });
  };

  const roleSwitchMenu = {
    items: [
      { key: 'registrar', label: '张登记（运输异常登记员）', username: 'registrar' },
      { key: 'supervisor', label: '李审核（运输异常审核主管）', username: 'supervisor' },
      { key: 'reviewer', label: '王复核（货运物流公司复核负责人）', username: 'reviewer' },
      { key: 'service', label: '赵客服（客服专员）', username: 'service' },
      { key: 'dispatch', label: '钱调度（调度主管）', username: 'dispatch' },
      { key: 'manager', label: '孙经理（运营经理）', username: 'manager' }
    ].map(item => ({
      key: item.key,
      label: (
        <span onClick={() => {
          localStorage.setItem('pendingSwitch', item.username);
          navigate({ to: '/login' });
        }}>
          {item.label}
        </span>
      )
    }))
  };

  const userMenu = {
    items: [
      {
        key: 'switch',
        icon: <SwitcherOutlined />,
        label: (
          <Dropdown menu={roleSwitchMenu} trigger={['click']}>
            <span>切换角色</span>
          </Dropdown>
        )
      },
      { type: 'divider' as const },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: <span onClick={handleLogout}>退出登录</span>
      }
    ]
  };

  if (!isAuthenticated) {
    return <Outlet />;
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#001529' }}>
        <div style={{ color: '#fff', fontSize: '18px', fontWeight: 'bold' }}>
          🚚 货运物流公司-月底集中处理运输异常单系统
        </div>
        <Space>
          <Badge status="processing" text={<span style={{ color: '#fff' }}>端口: 前端3008 / 后端8008</span>} />
          <Dropdown menu={userMenu} placement="bottomRight">
            <Space style={{ cursor: 'pointer', color: '#fff' }}>
              <Avatar icon={<UserOutlined />} />
              <span>
                {user?.real_name}（{ROLE_NAMES[user?.role || '']}）
              </span>
            </Space>
          </Dropdown>
        </Space>
      </Header>
      <Layout>
        <Sider width={220} style={{ background: '#fff', borderRight: '1px solid #f0f0f0' }}>
          <Menu
            mode="inline"
            defaultSelectedKeys={['/']}
            style={{ height: '100%', borderRight: 0 }}
            items={[
              {
                key: '/',
                icon: <DashboardOutlined />,
                label: <Link to="/">异常单列表</Link>
              },
              ...(user?.role === 'exception_registrar' ? [{
                key: '/create',
                icon: <FileAddOutlined />,
                label: <Link to="/create">新增异常单</Link>
              }] : []),
              {
                key: '/batch',
                icon: <AppstoreOutlined />,
                label: <Link to="/batch">批量处理</Link>
              }
            ]}
          />
        </Sider>
        <Layout style={{ padding: '24px' }}>
          <Content style={{ background: '#fff', padding: 24, minHeight: 280, borderRadius: 8 }}>
            <Outlet />
          </Content>
        </Layout>
      </Layout>
    </Layout>
  );
};

const RootComponent: React.FC = () => {
  return (
    <AuthProvider>
      <RootContent />
    </AuthProvider>
  );
};

export const Route = createRootRoute({
  component: RootComponent,
});
