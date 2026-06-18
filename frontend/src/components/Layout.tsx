import { ReactNode } from 'react'
import { Layout as AntLayout, Menu, Typography, Button, Space, Badge } from 'antd'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { LogoutOutlined, DashboardOutlined, UnorderedListOutlined } from '@ant-design/icons'

const { Header, Sider, Content } = AntLayout
const { Title } = Typography

const Layout = ({ children }: { children: ReactNode }) => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const menuItems = [
    {
      key: '/events',
      icon: <UnorderedListOutlined />,
      label: '行李事件单列表'
    },
    {
      key: '/batch',
      icon: <DashboardOutlined />,
      label: '批量处理'
    }
  ]

  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <Header style={{ 
        background: '#001529', 
        display: 'flex', 
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ fontSize: 28 }}>✈️</span>
          <Title level={4} style={{ color: 'white', margin: 0 }}>
            航空地服-月底集中处理行李事件单系统
          </Title>
        </div>
        <Space>
          <Space style={{ color: 'white' }}>
            <span>当前用户：{user?.real_name}</span>
            <Badge color="blue" text={user?.role} />
          </Space>
          <Button icon={<LogoutOutlined />} onClick={handleLogout}>
            退出登录
          </Button>
        </Space>
      </Header>
      <AntLayout>
        <Sider width={200} style={{ background: '#fff' }}>
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            style={{ height: '100%', borderRight: 0 }}
            items={menuItems}
            onClick={({ key }) => navigate(key)}
          />
        </Sider>
        <Content style={{ margin: '24px', background: '#fff', padding: 24, borderRadius: 8 }}>
          {children}
        </Content>
      </AntLayout>
    </AntLayout>
  )
}

export default Layout
