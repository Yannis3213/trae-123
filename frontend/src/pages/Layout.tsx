import { Layout, Menu, Dropdown, Avatar, Space, Tag, Button, Typography } from 'antd';
import {
  HomeOutlined,
  FileTextOutlined,
  ApartmentOutlined,
  BarChartOutlined,
  LogoutOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { roleColorMap, roleTextMap } from '@/utils/format';

const { Header, Sider, Content } = Layout;
const { Text } = Typography;

const AppLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { userInfo, clearAuth } = useAuthStore();

  const handleLogout = () => {
    clearAuth();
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

  const menuItems = [
    { key: '/home', icon: <HomeOutlined />, label: <Link to="/home">工作台</Link> },
    {
      key: '/lease-applications',
      icon: <FileTextOutlined />,
      label: <Link to="/lease-applications">租约申请列表</Link>,
    },
    { key: '/rooms', icon: <ApartmentOutlined />, label: <Link to="/rooms">房态管理</Link> },
    { key: '/statistics', icon: <BarChartOutlined />, label: <Link to="/statistics">处理统计</Link> },
  ];

  const selectedKey = menuItems.find(
    (m) => location.pathname === m.key || location.pathname.startsWith(m.key + '/'),
  )?.key || '/home';

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider theme="dark" width={220}>
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: 16,
            fontWeight: 600,
            borderBottom: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          🏠 长租公寓租约系统
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          style={{ borderRight: 0 }}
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
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
          }}
        >
          <Text strong style={{ fontSize: 16 }}>
            历史记录追溯租约申请办理
          </Text>
          <Space>
            {userInfo?.storeName && userInfo.storeName !== '-' && (
              <Tag color="geekblue">门店：{userInfo.storeName}</Tag>
            )}
            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
              <Space style={{ cursor: 'pointer' }}>
                <Avatar size="small" icon={<UserOutlined />} />
                <span>{userInfo?.realName || userInfo?.username}</span>
                {userInfo?.role && (
                  <Tag color={roleColorMap[userInfo.role]} style={{ margin: 0 }}>
                    {roleTextMap[userInfo.role]}
                  </Tag>
                )}
              </Space>
            </Dropdown>
            <Button icon={<LogoutOutlined />} size="small" onClick={handleLogout}>
              退出
            </Button>
          </Space>
        </Header>
        <Content style={{ margin: 16, padding: 24, background: '#fff', minHeight: 360, borderRadius: 8 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default AppLayout;
