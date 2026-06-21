import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Form,
  Input,
  Button,
  Card,
  Radio,
  Typography,
  Alert,
  Space,
  message
} from 'antd'
import {
  UserOutlined,
  LockOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons'
import { setToken, setUser } from '../utils/auth'
import { ROLE, ROLE_TEXT, DEMO_ACCOUNTS } from '../utils/constants'
import { authApi } from '../api'

const { Title, Text, Paragraph } = Typography

function Login() {
  const [loading, setLoading] = useState(false)
  const [selectedRole, setSelectedRole] = useState(ROLE.CSM)
  const navigate = useNavigate()
  const location = useLocation()

  const currentDemo = DEMO_ACCOUNTS.find((a) => a.role === selectedRole)

  const handleRoleChange = (e) => {
    setSelectedRole(e.target.value)
  }

  const handleSubmit = async (values) => {
    setLoading(true)
    try {
      const loginData = {
        username: values.username,
        password: values.password
      }

      let result
      try {
        result = await authApi.login(loginData)
      } catch (err) {
        const demoUser = DEMO_ACCOUNTS.find(
          (a) => a.username === values.username && a.password === values.password
        )
        if (demoUser) {
          result = {
            token: `demo-token-${Date.now()}`,
            user: {
              id: demoUser.username,
              username: demoUser.username,
              name: demoUser.name,
              role: demoUser.role
            }
          }
          message.success('演示模式登录成功')
        } else {
          message.error('用户名或密码错误')
          setLoading(false)
          return
        }
      }

      if (result) {
        const respData = result.data || {}
        setToken(respData.token || result.token || 'mock-token')
        const user = respData.user || result.user
        setUser(user)
        message.success(`欢迎，${user.name}`)

        const from = location.state?.from?.pathname || '/dashboard'
        navigate(from, { replace: true })
      }
    } finally {
      setLoading(false)
    }
  }

  const handleFillDemo = () => {
    const demo = DEMO_ACCOUNTS.find((a) => a.role === selectedRole)
    if (demo) {
      form.setFieldsValue({
        username: demo.username,
        password: demo.password
      })
      message.info('已填入演示账号')
    }
  }

  const [form] = Form.useForm()

  return (
    <div className="login-container">
      <Card className="login-card" bordered={false}>
        <Title level={2} className="login-title">
          <SafetyCertificateOutlined style={{ color: '#1677ff' }} />
          <span style={{ marginLeft: 8 }}>需求跟踪单管理系统</span>
        </Title>
        <Paragraph className="login-subtitle">
          企业级需求跟踪与流程管理平台
        </Paragraph>

        <Alert
          type="info"
          showIcon
          message={
            <Space direction="vertical" size={0}>
              <Text strong>演示账号提示</Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                选择角色后点击"填入账号"快速体验
              </Text>
            </Space>
          }
          style={{ marginBottom: 20 }}
        />

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{ username: '', password: '' }}
        >
          <Form.Item label="选择角色">
            <Radio.Group
              value={selectedRole}
              onChange={handleRoleChange}
              block
              optionType="button"
              buttonStyle="solid"
            >
              <Radio.Button value={ROLE.CSM}>{ROLE_TEXT[ROLE.CSM]}</Radio.Button>
              <Radio.Button value={ROLE.CONSULTANT}>
                {ROLE_TEXT[ROLE.CONSULTANT]}
              </Radio.Button>
              <Radio.Button value={ROLE.LEADER}>
                {ROLE_TEXT[ROLE.LEADER]}
              </Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item
            label="账号"
            name="username"
            rules={[{ required: true, message: '请输入账号' }]}
          >
            <Input
              prefix={<UserOutlined style={{ color: '#bfbfbf' }} />}
              placeholder={`请输入账号（当前角色：${ROLE_TEXT[selectedRole]}）`}
              size="large"
              allowClear
            />
          </Form.Item>

          <Form.Item
            label="密码"
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#bfbfbf' }} />}
              placeholder="请输入密码"
              size="large"
            />
          </Form.Item>

          {currentDemo && (
            <div style={{ marginBottom: 16, color: '#8c8c8c', fontSize: 13 }}>
              <Text type="secondary">
                当前角色演示账号：
                <Text code style={{ marginLeft: 4 }}>
                  {currentDemo.username}
                </Text>
                <Text code style={{ marginLeft: 8 }}>
                  {currentDemo.password}
                </Text>
              </Text>
            </div>
          )}

          <Form.Item>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={loading}
              >
                登录系统
              </Button>
              <Button
                size="large"
                block
                onClick={handleFillDemo}
                disabled={loading}
              >
                填入演示账号
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  )
}

export default Login
