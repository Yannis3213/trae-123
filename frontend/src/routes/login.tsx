import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Form, Input, Button, Card, Typography, Select, Space, Alert } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../utils/auth';
import { ROLE_NAMES, ROLES } from '../utils/constants';

const { Title, Text } = Typography;

const accountOptions = [
  { username: 'registrar', label: '张登记 - 运输异常登记员', role: ROLES.EXCEPTION_REGISTRAR },
  { username: 'supervisor', label: '李审核 - 运输异常审核主管', role: ROLES.AUDIT_SUPERVISOR },
  { username: 'reviewer', label: '王复核 - 货运物流公司复核负责人', role: ROLES.REVIEW_MANAGER },
  { username: 'service', label: '赵客服 - 客服专员', role: ROLES.CUSTOMER_SERVICE },
  { username: 'dispatch', label: '钱调度 - 调度主管', role: ROLES.DISPATCH_SUPERVISOR },
  { username: 'manager', label: '孙经理 - 运营经理', role: ROLES.OPERATIONS_MANAGER }
];

const LoginPage: React.FC = () => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate({ to: '/' });
    }
    const pendingSwitch = localStorage.getItem('pendingSwitch');
    if (pendingSwitch) {
      setSelectedAccount(pendingSwitch);
      form.setFieldsValue({ username: pendingSwitch, password: '123456' });
      localStorage.removeItem('pendingSwitch');
    }
  }, [isAuthenticated, navigate]);

  const handleAccountChange = (value: string) => {
    setSelectedAccount(value);
    form.setFieldsValue({ username: value, password: '123456' });
  };

  const handleSubmit = async (values: { username: string; password: string }) => {
    setLoading(true);
    try {
      const success = await login(values.username, values.password);
      if (success) {
        navigate({ to: '/' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
    }}>
      <Card style={{ width: 480, boxShadow: '0 10px 40px rgba(0,0,0,0.15)' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Title level={2} style={{ marginBottom: 8 }}>
            🚚 货运异常处理系统
          </Title>
          <Text type="secondary">月底集中处理运输异常单 - 登录</Text>
        </div>

        <Alert
          message="演示账号说明"
          description="所有账号密码均为：123456，可直接选择快速登录"
          type="info"
          showIcon
          style={{ marginBottom: 24 }}
        />

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{ password: '123456' }}
        >
          <Form.Item label="选择账号">
            <Select
              placeholder="请选择登录账号"
              value={selectedAccount || undefined}
              onChange={handleAccountChange}
              options={accountOptions.map(opt => ({
                value: opt.username,
                label: opt.label
              }))}
              size="large"
            />
          </Form.Item>

          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input
              prefix={<UserOutlined />}
              placeholder="请输入用户名"
              size="large"
              readOnly={!!selectedAccount}
            />
          </Form.Item>

          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="请输入密码"
              size="large"
            />
          </Form.Item>

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              size="large"
            >
              登录系统
            </Button>
          </Form.Item>
        </Form>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #f0f0f0' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            <Space direction="vertical" size="small">
              <span>📌 角色权限说明：</span>
              <span>• 运输异常登记员：发起、补正异常单</span>
              <span>• 运输异常审核主管：派发、办理、退回</span>
              <span>• 货运物流公司复核负责人：复核、归档</span>
              <span>• 客服专员/调度主管/运营经理：查看各自队列</span>
            </Space>
          </Text>
        </div>
      </Card>
    </div>
  );
};

export const Route = createFileRoute('/login')({
  component: LoginPage
});
