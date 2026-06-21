import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Form,
  Input,
  Button,
  Card,
  Radio,
  Typography,
  message
} from 'antd'
import {
  UserOutlined,
  LockOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons'
import { setToken, setUser } from '../utils/auth'
import { ROLE, ROLE_TEXT } from '../utils/constants'
import { authApi } from '../api'

const { Title, Paragraph } = Typography

function Login() {
  const [loading, setLoading] = useState(false)
  const [selectedRole, setSelectedRole] = useState(ROLE.CSM)
  const navigate = useNavigate()
  const location = useLocation()

  const handleRoleChange = (e) => {
    setSelectedRole(e.target.value)
  }

  const handleSubmit = async (values) => {
    setLoading(true)
    try {
      const result = await authApi.login({
        username: values.username,
        password: values.password
      })
      const respData = result.data || {}
      setToken(respData.token)
      const user = respData.user
      setUser(user)
      message.success(`欢迎，${user.name}`)
      const from = location.state?.from?.pathname || '/dashboard'
      navigate(from, { replace: true })
    } catch (err) {
      message.error(err?.response?.data?.message || '登录失败，请检查后端服务是否启动')
      return
    } finally {
      setLoading(false)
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

          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
            >
              登录系统
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  )
}

export default Login
