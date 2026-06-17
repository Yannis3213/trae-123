import React, { useEffect, useState } from 'react';
import {
  Form,
  Input,
  Button,
  Card,
  Typography,
  message,
  Divider,
  Alert,
} from 'antd';
import {
  UserOutlined,
  LockOutlined,
  SafetyOutlined,
  LoginOutlined,
} from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';
import { useUserStore } from '@/store/user';

const { Title, Text } = Typography;

interface LoginFormData {
  username: string;
  password: string;
}

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const login = useUserStore((state) => state.login);
  const token = useUserStore((state) => state.token);
  const [form] = Form.useForm<LoginFormData>();

  const from = (location.state as any)?.from || '/dashboard';

  useEffect(() => {
    if (token) {
      navigate(from, { replace: true });
    }
  }, [token, navigate, from]);

  const onFinish = async (values: LoginFormData) => {
    setLoading(true);
    try {
      await login(values.username, values.password);
      message.success('登录成功');
      setTimeout(() => {
        navigate(from, { replace: true });
      }, 500);
    } catch (error: any) {
      message.error(error.message || '登录失败，请检查用户名和密码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div style={{ width: '100%', maxWidth: 420 }}>
        <div
          style={{
            textAlign: 'center',
            marginBottom: 32,
            color: '#fff',
          }}
        >
          <SafetyOutlined style={{ fontSize: 64, marginBottom: 16 }} />
          <Title level={2} style={{ color: '#fff', margin: 0 }}>
            投诉升级系统
          </Title>
          <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14 }}>
            Complaint Upgrade Management System
          </Text>
        </div>
        <Card
          bordered={false}
          style={{
            borderRadius: 12,
            boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
          }}
          bodyStyle={{ padding: 32 }}
        >
          <Title level={4} style={{ textAlign: 'center', marginBottom: 24 }}>
            用户登录
          </Title>
          <Alert
            type="info"
            showIcon
            message="演示账号（客服呼叫中心）"
            description={
              <div>
                <div>客服坐席：agent01 / agent123（张坐席）</div>
                <div>质检主管：super01 / super123（李主管）</div>
                <div>客服经理：mgr01 / mgr123（王经理）</div>
              </div>
            }
            style={{ marginBottom: 24 }}
          />
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            autoComplete="off"
            initialValues={{ username: 'agent01', password: 'agent123' }}
          >
            <Form.Item
              name="username"
              label="用户名"
              rules={[{ required: true, message: '请输入用户名' }]}
            >
              <Input
                size="large"
                prefix={<UserOutlined />}
                placeholder="请输入用户名"
              />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                size="large"
                prefix={<LockOutlined />}
                placeholder="请输入密码"
              />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={loading}
                icon={<LoginOutlined />}
                style={{ height: 48, borderRadius: 6 }}
              >
                {loading ? '登录中...' : '登录'}
              </Button>
            </Form.Item>
          </Form>
          <Divider style={{ margin: '24px 0 16px' }} />
          <div style={{ textAlign: 'center' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              © 2024 投诉升级系统. All rights reserved.
            </Text>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default Login;
