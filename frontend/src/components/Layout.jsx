import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { Layout, Menu, Dropdown, Button, Space, Tag, message } from 'antd'
import {
  DashboardOutlined,
  UnorderedListOutlined,
  UploadOutlined,
  UserOutlined,
  LogoutOutlined,
  SwapOutlined,
} from '@ant-design/icons'
import { useAuth } from '../context/AuthContext'

const { Header, Sider, Content } = Layout

function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout, switchRole, ROLES } = useAuth()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleSwitchRole = async (role) => {
    try {
      await switchRole(role)
      message.success('已切换角色')
      navigate('/dashboard')
    } catch (e) {
      message.error('切换角色失败')
    }
  }

  const menuItems = [
    {
      key: '/dashboard',
      icon: <DashboardOutlined />,
      label: '投诉工单总览',
      onClick: () => navigate('/dashboard'),
    },
    {
      key: '/tickets',
      icon: <UnorderedListOutlined />,
      label: '工单列表',
      onClick: () => navigate('/tickets'),
    },
    {
      key: '/batch',
      icon: <UploadOutlined />,
      label: '批量管理',
      onClick: () => navigate('/batch'),
    },
  ]

  const roleMenu = {
    items: ROLES.map((r) => ({
      key: r.key,
      label: r.name,
      onClick: () => handleSwitchRole(r.key),
    })),
  }

  const selectedKey = location.pathname.startsWith('/tickets')
    ? '/tickets'
    : location.pathname.startsWith('/batch')
    ? '/batch'
    : '/dashboard'

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header
        style={{
          background: '#fff',
          padding: '0 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
          zIndex: 10,
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 600, color: '#1f1f1f' }}>
          家政服务平台 - 投诉工单系统
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Tag color="blue">{user?.role_name}</Tag>
          <Dropdown menu={roleMenu} placement="bottomRight">
            <Button icon={<SwapOutlined />} size="small">
              切换角色
            </Button>
          </Dropdown>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'logout',
                  icon: <LogoutOutlined />,
                  label: '退出登录',
                  onClick: handleLogout,
                },
              ],
            }}
            placement="bottomRight"
          >
            <Space style={{ cursor: 'pointer' }}>
              <UserOutlined style={{ fontSize: 20 }} />
              <span>{user?.name}</span>
            </Space>
          </Dropdown>
        </div>
      </Header>
      <Layout>
        <Sider
          width={200}
          style={{ background: '#fff', borderRight: '1px solid #f0f0f0' }}
        >
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            style={{ height: '100%', borderRight: 0 }}
            items={menuItems}
          />
        </Sider>
        <Content style={{ background: '#f0f2f5', padding: 24, minHeight: 280 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}

export default AppLayout
