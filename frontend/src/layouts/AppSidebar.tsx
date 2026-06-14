import { Layout, Menu } from 'antd';
import {
  FileTextOutlined,
  CheckCircleOutlined,
  FolderOpenOutlined,
  UploadOutlined,
  BarChartOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { useUserStore } from '@/store/userStore';
import type { UserRole } from '@/types';

const { Sider } = Layout;

const menuItems = [
  {
    key: '/harvest',
    icon: <FileTextOutlined />,
    label: '采收记录登记',
    roles: ['FIELD_ADMIN', 'AGRONOMIST', 'DIRECTOR'] as UserRole[],
  },
  {
    key: '/verification',
    icon: <CheckCircleOutlined />,
    label: '过程核验',
    roles: ['AGRONOMIST', 'DIRECTOR'] as UserRole[],
  },
  {
    key: '/review',
    icon: <FolderOpenOutlined />,
    label: '复核归档',
    roles: ['DIRECTOR'] as UserRole[],
  },
  {
    key: '/import',
    icon: <UploadOutlined />,
    label: '批量导入',
    roles: ['FIELD_ADMIN', 'DIRECTOR'] as UserRole[],
  },
  {
    key: '/statistics',
    icon: <BarChartOutlined />,
    label: '统计概览',
    roles: ['FIELD_ADMIN', 'AGRONOMIST', 'DIRECTOR'] as UserRole[],
  },
];

const AppSidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useUserStore();

  const filteredItems = menuItems.filter((item) =>
    user ? item.roles.includes(user.role) : true
  );

  const getSelectedKey = () => {
    const path = location.pathname;
    if (path.startsWith('/harvest')) return '/harvest';
    if (path.startsWith('/verification')) return '/verification';
    if (path.startsWith('/review')) return '/review';
    if (path.startsWith('/import')) return '/import';
    if (path.startsWith('/statistics')) return '/statistics';
    return '/harvest';
  };

  return (
    <Sider width={220} style={{ background: '#001529' }}>
      <div
        style={{
          height: '64px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontSize: '18px',
          fontWeight: 'bold',
          borderBottom: '1px solid #1f1f1f',
        }}
      >
        采收管理系统
      </div>
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[getSelectedKey()]}
        items={filteredItems}
        onClick={({ key }) => navigate(key)}
        style={{ borderRight: 0 }}
      />
    </Sider>
  );
};

export default AppSidebar;
