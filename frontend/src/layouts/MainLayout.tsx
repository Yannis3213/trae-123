import React, { useState, useMemo } from 'react';
import { Layout, Menu, Avatar, Select, Dropdown, Space, Typography, Badge, Spin, message } from 'antd';
import {
  DashboardOutlined,
  InboxOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  LogoutOutlined,
  UserOutlined,
  SafetyCertificateOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useUserStore, getRoleOptions, getRoleName, getAllRoles } from '@/store/user';
import { UserRole } from '@/types';

const { Header, Sider, Content } = Layout;
const { Title, Text } = Typography;

const MainLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [roleSwitching, setRoleSwitching] = useState(false);
  const userInfo = useUserStore((state) => state.userInfo);
  const activeRole = useUserStore((state) => state.activeRole);
  const switchActiveRole = useUserStore((state) => state.switchActiveRole);
  const logout = useUserStore((state) => state.logout);

  const selectedKeys = useMemo(() => {
    const path = location.pathname;
    if (path.startsWith('/complaints')) {
      if (path.includes('/complaints/') && path !== '/complaints') {
        return ['complaints'];
      }
      return ['complaints'];
    }
    return [path.replace('/', '')];
  }, [location.pathname]);

  const menuItems = useMemo(() => {
    const items: any[] = [
      {
        key: 'dashboard',
        icon: <DashboardOutlined />,
        label: '工作台',
        onClick: () => navigate('/dashboard'),
      },
      {
        key: 'batches',
        icon: <InboxOutlined />,
        label: '批次管理',
        onClick: () => navigate('/batches'),
      },
      {
        key: 'complaints',
        icon: <FileSearchOutlined />,
        label: '投诉单管理',
        children: [
          {
            key: 'complaints-submit',
            icon: <ClockCircleOutlined />,
            label: '待提交/重新提交',
            onClick: () =>
              navigate('/complaints?tab=pending_submit'),
          },
          {
            key: 'complaints-qc',
            icon: <SafetyCertificateOutlined />,
            label: '待质检',
            onClick: () => navigate('/complaints?tab=pending_qc'),
          },
          {
            key: 'complaints-review',
            icon: <CheckCircleOutlined />,
            label: '待复核',
            onClick: () => navigate('/complaints?tab=pending_review'),
          },
        ],
      },
      {
        key: 'ledger',
        icon: <FileTextOutlined />,
        label: '线下台账',
        onClick: () => navigate('/ledger'),
      },
    ];
    return items;
  }, [navigate]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const userMenuItems = [
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout,
    },
  ];

  const roleOptions = getRoleOptions(getAllRoles());

  const handleRoleChange = async (value: UserRole) => {
    if (value === activeRole) return;
    setRoleSwitching(true);
    try {
      await switchActiveRole(value);
      const currentState = useUserStore.getState();
      const realName = currentState.userInfo?.realName || currentState.userInfo?.username || '用户';
      message.success(`已切换到：${realName}（${getRoleName(value)}）`);
    } catch (error: any) {
      message.error(error.message || '角色切换失败');
    } finally {
      setRoleSwitching(false);
    }
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        width={240}
        style={{
          overflow: 'auto',
          height: '100vh',
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          background: '#001529',
        }}
      >
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            padding: collapsed ? 0 : '0 16px',
            background: 'rgba(255, 255, 255, 0.04)',
          }}
        >
          <Badge
            status="processing"
            color="#1677ff"
            offset={[0, 0]}
            style={{ marginRight: collapsed ? 0 : 8 }}
          />
          {!collapsed && (
            <Title
              level={5}
              style={{
                color: '#fff',
                margin: 0,
                whiteSpace: 'nowrap',
              }}
            >
              投诉升级系统
            </Title>
          )}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={selectedKeys}
          items={menuItems}
          style={{ borderRight: 0, marginTop: 8 }}
        />
      </Sider>
      <Layout style={{ marginLeft: collapsed ? 80 : 240 }}>
        <Header
          style={{
            padding: '0 24px',
            background: '#fff',
            boxShadow: '0 1px 4px rgba(0, 21, 41, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 64,
            position: 'sticky',
            top: 0,
            zIndex: 100,
          }}
        >
          <Space size="middle">
            <Title level={4} style={{ margin: 0 }}>
              客服呼叫中心-批量导入后校验升级投诉单系统
            </Title>
            {activeRole && (
              <Text type="secondary">
                当前角色：
                <Text strong style={{ color: '#1677ff' }}>
                  {getRoleName(activeRole)}
                </Text>
              </Text>
            )}
          </Space>
          <Space size="middle">
            <Spin spinning={roleSwitching} size="small">
              <Select
                value={activeRole}
                style={{ width: 140 }}
                placeholder="切换角色"
                options={roleOptions}
                disabled={roleSwitching}
                onChange={handleRoleChange}
                suffixIcon={<SwapOutlined />}
              />
            </Spin>
            <Dropdown
              menu={{ items: userMenuItems }}
              placement="bottomRight"
              arrow
            >
              <Space
                style={{ cursor: 'pointer', padding: '4px 8px', borderRadius: 4 }}
                size="small"
              >
                <Avatar
                  size="small"
                  style={{ backgroundColor: '#1677ff' }}
                  icon={<UserOutlined />}
                />
                <Text>
                  {userInfo?.realName || userInfo?.username || '未登录'}
                </Text>
                <LogoutOutlined style={{ color: '#999' }} />
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content
          style={{
            margin: '24px',
            padding: 24,
            minHeight: 280,
            background: '#f5f5f5',
          }}
        >
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default MainLayout;
