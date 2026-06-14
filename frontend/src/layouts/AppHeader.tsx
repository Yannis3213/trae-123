import { Layout, Dropdown, Avatar, Space, Typography, message, Spin } from 'antd';
import {
  UserOutlined,
  DownOutlined,
  SwapOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { useUserStore } from '@/store/userStore';
import { RoleMap } from '@/types';
import type { UserRole } from '@/types';

const { Header } = Layout;
const { Title } = Typography;

const AppHeader = () => {
  const { user, loading, loginWithRole } = useUserStore();

  const roleOptions: UserRole[] = ['FIELD_ADMIN', 'AGRONOMIST', 'DIRECTOR'];

  const handleRoleSwitch = async (role: UserRole) => {
    try {
      await loginWithRole(role);
      message.success(`已切换为${RoleMap[role]}身份`);
    } catch (error) {
      message.error('角色切换失败');
    }
  };

  const roleMenuItems: MenuProps['items'] = roleOptions.map((role) => ({
    key: role,
    label: RoleMap[role],
    icon: <UserOutlined />,
    disabled: user?.role === role,
    onClick: () => handleRoleSwitch(role),
  }));

  return (
    <Header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        background: '#fff',
        boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      }}
    >
      <Title level={4} style={{ margin: 0, color: '#1890ff' }}>
        农产品采收管理系统
      </Title>

      <Space size="large">
        {loading ? (
          <Spin size="small" />
        ) : (
          user && (
            <Dropdown menu={{ items: roleMenuItems }} placement="bottomRight">
              <Space
                style={{ cursor: 'pointer', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e8e8e8' }}
              >
                <SwapOutlined style={{ color: '#1890ff' }} />
                <span>角色切换</span>
                <DownOutlined style={{ fontSize: '12px' }} />
              </Space>
            </Dropdown>
          )
        )}

        <Space style={{ cursor: 'pointer' }}>
          <Avatar icon={<UserOutlined />} />
          <span>{user?.name || '用户'}</span>
          <span style={{ color: '#999', fontSize: '12px' }}>
            [{user ? RoleMap[user.role] : ''}]
          </span>
        </Space>
      </Space>
    </Header>
  );
};

export default AppHeader;
