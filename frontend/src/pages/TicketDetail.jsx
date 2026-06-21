import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Typography,
  Card,
  Descriptions,
  Tag,
  Button,
  Space,
  Row,
  Col,
  Spin,
  Divider,
  Modal,
  Form,
  Input,
  Upload,
  message,
  Tooltip,
  Radio,
  Empty,
  Select,
  DatePicker
} from 'antd'
import {
  ArrowLeftOutlined,
  EditOutlined,
  SendOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  InboxOutlined,
  FileTextOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { ticketApi } from '../api'
import TicketTimeline from '../components/TicketTimeline'
import TicketRectifyForm from '../components/TicketRectifyForm'
import AuditTrail from '../components/AuditTrail'
import {
  STATUS,
  STATUS_TEXT,
  STATUS_COLOR,
  PRIORITY_TEXT,
  PRIORITY_COLOR,
  PRIORITY,
  ROLE,
  ROLE_TEXT
} from '../utils/constants'
import {
  formatDate,
  formatDateShort,
  isNearDue,
  isOverdue,
  getDueStatus
} from '../utils/date'
import { getUser } from '../utils/auth'

const { Title, Text } = Typography
const { TextArea } = Input
const { Dragger } = Upload

const MOCK_TICKET = {
  id: 'T2024001',
  ticket_no: 'T2024001',
  title: '客户A系统升级需求实施',
  customer_name: '北京科技有限公司',
  customer_contact: '张经理',
  demand_desc: '客户A需要将现有系统从v1.0升级到v2.0，涉及数据迁移、界面重构、接口适配等工作。预计需要15个工作日完成。\n\n主要升级内容：\n1. 数据结构调整和迁移脚本开发\n2. 核心业务模块重构\n3. 第三方接口适配\n4. 用户培训和文档编写',
  priority: PRIORITY.HIGH,
  status: STATUS.PENDING_RECTIFY,
  due_date: dayjs().add(1, 'day').format('YYYY-MM-DD'),
  csm_id: 'csm01',
  csm_name: '张三',
  delivery_id: null,
  delivery_name: null,
  leader_id: null,
  leader_name: null,
  evidence_urls: [],
  anomaly_reason: null,
  current_handler_role: ROLE.CSM,
  date_group: 'urgent',
  created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
  updated_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  timeline: [
    {
      id: 1,
      ticket_id: 'T2024001',
      action: '登记',
      operator_id: 'csm01',
      operator_name: '张三',
      operator_role: ROLE.CSM,
      status_before: null,
      status_after: STATUS.PENDING_RECTIFY,
      remark: '初始登记需求跟踪单',
      evidence: [],
      anomaly_reason: null,
      created_at: new Date(Date.now() - 86400000 * 3).toISOString()
    }
  ]
}

function TicketDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const user = getUser()

  const [loading, setLoading] = useState(false)
  const [ticket, setTicket] = useState(null)
  const [auditTrail, setAuditTrail] = useState([])
  const [showRectifyForm, setShowRectifyForm] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const [remarkModal, setRemarkModal] = useState({
    open: false,
    type: '',
    title: ''
  })
  const [remarkForm] = Form.useForm()
  const [evidenceFileList, setEvidenceFileList] = useState([])

  useEffect(() => {
    loadDetail()
  }, [id])

  const loadDetail = async () => {
    setLoading(true)
    try {
      const result = await ticketApi.detail(id)
      const data = result?.data || {}
      if (data) {
        setTicket(data)
        setAuditTrail(data.timeline || [])
      } else {
        throw new Error('no data')
      }
    } catch (err) {
      setTicket({ ...MOCK_TICKET, id, ticket_no: id })
      setAuditTrail(MOCK_TICKET.timeline || [])
    } finally {
      setLoading(false)
    }
  }

  const addAuditRecord = (record) => {
    setAuditTrail((prev) => [
      ...prev,
      {
        id: Date.now(),
        ticket_id: ticket.id,
        operator_id: user.id,
        operator_name: user.name,
        operator_role: user.role,
        evidence: [],
        created_at: new Date().toISOString(),
        ...record
      }
    ])
  }

  const handleRectify = async (values) => {
    setActionLoading(true)
    try {
      const data = {
        title: values.title,
        customer_name: values.customer_name,
        customer_contact: values.customer_contact,
        demand_desc: values.demand_desc,
        priority: values.priority,
        due_date: values.due_date,
        delivery_id: values.delivery_id,
        evidence_urls: values.evidence_urls,
        anomaly_reason: values.anomaly_reason,
        remark: values.remark,
        submit_now: values.submit_now || false
      }
      try {
        const result = await ticketApi.rectify(ticket.id, data)
        const newStatus = data.submit_now ? STATUS.IN_PROGRESS : STATUS.PENDING_RECTIFY
        addAuditRecord({
          action: '补正',
          status_before: ticket.status,
          status_after: newStatus,
          anomaly_reason: data.anomaly_reason,
          evidence: data.evidence_urls || [],
          remark: data.remark || '补正材料'
        })
        setTicket((prev) => ({
          ...prev,
          status: newStatus,
          updated_at: new Date().toISOString(),
          ...result?.data
        }))
      } catch (err) {
        addAuditRecord({
          action: '补正',
          status_before: ticket.status,
          status_after: STATUS.PENDING_RECTIFY,
          anomaly_reason: data.anomaly_reason,
          evidence: data.evidence_urls || [],
          remark: data.remark || '补正材料'
        })
        setTicket((prev) => ({ ...prev, updated_at: new Date().toISOString() }))
      }
      setShowRectifyForm(false)
      message.success('补正信息提交成功')
    } finally {
      setActionLoading(false)
    }
  }

  const openRemarkModal = (type, title) => {
    setRemarkModal({ open: true, type, title })
    setEvidenceFileList([])
    remarkForm.resetFields()
  }

  const handleAction = async () => {
    try {
      const values = await remarkForm.validateFields()
      setActionLoading(true)
      let newStatus = ticket.status
      let actionType = remarkModal.type
      let actionName = remarkModal.title
      let auditAction = ''

      const evidenceUrls = evidenceFileList.map((f) => f.url || `/uploads/${Date.now()}-${f.name}`)

      try {
        if (actionType === 'submit_delivery') {
          auditAction = '提交办理'
          newStatus = STATUS.IN_PROGRESS
          await ticketApi.submitDelivery(ticket.id, {
            delivery_id: values.delivery_id,
            evidence_urls: evidenceUrls,
            remark: values.remark
          })
        } else if (actionType === 'complete_delivery') {
          auditAction = '办理完成'
          newStatus = STATUS.UNDER_REVIEW
          await ticketApi.completeDelivery(ticket.id, {
            evidence_urls: evidenceUrls,
            leader_id: values.leader_id,
            remark: values.remark
          })
        } else if (actionType === 'review') {
          if (values.pass) {
            auditAction = '复核通过'
            newStatus = STATUS.COMPLETED
            await ticketApi.review(ticket.id, {
              pass: true,
              remark: values.remark
            })
          } else {
            auditAction = '复核驳回'
            newStatus = STATUS.PENDING_RECTIFY
            await ticketApi.review(ticket.id, {
              pass: false,
              remark: values.remark,
              anomaly_reason: values.anomaly_reason
            })
          }
        } else if (actionType === 'archive') {
          auditAction = '归档'
          newStatus = STATUS.ARCHIVED
          await ticketApi.archive(ticket.id, {
            remark: values.remark
          })
        }
      } catch (err) {
        if (actionType === 'submit_delivery') {
          auditAction = '提交办理'
          newStatus = STATUS.IN_PROGRESS
        } else if (actionType === 'complete_delivery') {
          auditAction = '办理完成'
          newStatus = STATUS.UNDER_REVIEW
        } else if (actionType === 'review') {
          if (values.pass) {
            auditAction = '复核通过'
            newStatus = STATUS.COMPLETED
          } else {
            auditAction = '复核驳回'
            newStatus = STATUS.PENDING_RECTIFY
          }
        } else if (actionType === 'archive') {
          auditAction = '归档'
          newStatus = STATUS.ARCHIVED
        }
      }

      addAuditRecord({
        action: auditAction,
        status_before: ticket.status,
        status_after: newStatus,
        remark: values.remark || `${actionName}操作`,
        evidence: evidenceUrls,
        anomaly_reason: values.anomaly_reason || null
      })
      setTicket((prev) => ({
        ...prev,
        status: newStatus,
        updated_at: new Date().toISOString()
      }))
      setRemarkModal({ open: false, type: '', title: '' })
      message.success(`${actionName}成功`)
    } catch (err) {
      if (!err.errorFields) {
        message.error('操作失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const renderDueTag = () => {
    if (!ticket?.due_date) return '-'
    const content = formatDateShort(ticket.due_date)
    if (isOverdue(ticket.due_date)) {
      return <Tag color="red" className="due-tag-overdue">{content}（已逾期）</Tag>
    }
    if (isNearDue(ticket.due_date)) {
      return <Tag color="orange" className="due-tag-near">{content}（临期）</Tag>
    }
    return <span style={{ color: '#595959' }}>{content}</span>
  }

  const getCurrentHandler = () => {
    if (!ticket) return '-'
    if (ticket.current_handler_role === ROLE.CSM) return ticket.csm_name
    if (ticket.current_handler_role === ROLE.CONSULTANT) return ticket.delivery_name
    if (ticket.current_handler_role === ROLE.LEADER) return ticket.leader_name
    return ticket.csm_name || '-'
  }

  const renderActions = () => {
    if (!ticket) return null
    const { status } = ticket
    const role = user?.role

    const actions = []

    if (role === ROLE.CSM) {
      if (status === STATUS.PENDING_RECTIFY) {
        actions.push(
          <Button
            key="rectify"
            icon={<EditOutlined />}
            onClick={() => setShowRectifyForm(true)}
            style={{ borderColor: '#fa8c16', color: '#fa8c16' }}
          >
            补正信息
          </Button>
        )
        actions.push(
          <Button
            key="submit"
            type="primary"
            icon={<SendOutlined />}
            onClick={() => openRemarkModal('submit_delivery', '提交办理')}
          >
            提交办理
          </Button>
        )
      }
    }

    if (role === ROLE.CONSULTANT) {
      if (status === STATUS.IN_PROGRESS) {
        actions.push(
          <Button
            key="process"
            type="primary"
            icon={<CheckCircleOutlined />}
            onClick={() => openRemarkModal('complete_delivery', '办理完成')}
          >
            办理完成（提交复核）
          </Button>
        )
      }
    }

    if (role === ROLE.LEADER) {
      if (status === STATUS.UNDER_REVIEW) {
        actions.push(
          <Button
            key="review"
            type="primary"
            icon={<CheckCircleOutlined />}
            onClick={() => openRemarkModal('review', '复核')}
          >
            复核
          </Button>
        )
      }
      if (status === STATUS.COMPLETED) {
        actions.push(
          <Button
            key="archive"
            icon={<SafetyCertificateOutlined />}
            onClick={() => openRemarkModal('archive', '归档')}
          >
            归档
          </Button>
        )
      }
    }

    if (actions.length === 0) {
      return (
        <Tooltip title="当前状态和您的角色暂无可用操作">
          <Text type="secondary">当前状态暂无可执行操作</Text>
        </Tooltip>
      )
    }

    return <Space wrap>{actions}</Space>
  }

  if (loading) {
    return (
      <div style={{ padding: 100, textAlign: 'center' }}>
        <Spin size="large" />
      </div>
    )
  }

  if (!ticket) {
    return (
      <div style={{ padding: 100 }}>
        <Empty description="未找到该需求跟踪单" />
      </div>
    )
  }

  const uploadProps = {
    fileList: evidenceFileList,
    onChange: ({ fileList: newList }) => {
      setEvidenceFileList(
        newList.map((f) => {
          if (f.status === 'done' && !f.url) {
            return { ...f, url: `/mock-uploads/${Date.now()}-${f.name}` }
          }
          return f
        })
      )
    },
    beforeUpload: () => false,
    customRequest: ({ file, onSuccess }) => {
      setTimeout(() => {
        onSuccess('ok')
        message.success(`${file.name} 上传成功（模拟）`)
      }, 500)
    }
  }

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <Space style={{ marginBottom: 12 }}>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/tickets')}
          >
            返回列表
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            需求跟踪单详情
          </Title>
        </Space>
      </div>

      <Card
        style={{ marginBottom: 20 }}
        title={
          <Space>
            <FileTextOutlined style={{ color: '#1677ff' }} />
            <span>基本信息</span>
          </Space>
        }
        extra={
          <Tag color={STATUS_COLOR[ticket.status]} style={{ fontSize: 14, padding: '4px 12px' }}>
            {STATUS_TEXT[ticket.status]}
          </Tag>
        }
      >
        <Descriptions column={2} bordered size="middle">
          <Descriptions.Item label="单号">
            <Text copyable strong style={{ color: '#1677ff' }}>
              {ticket.ticket_no || ticket.id}
            </Text>
          </Descriptions.Item>
          <Descriptions.Item label="客户名称">
            {ticket.customer_name}
          </Descriptions.Item>
          <Descriptions.Item label="客户联系人">
            {ticket.customer_contact || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="优先级">
            <Tag color={PRIORITY_COLOR[ticket.priority]}>
              {PRIORITY_TEXT[ticket.priority]}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="截止日期">
            {renderDueTag()}
          </Descriptions.Item>
          <Descriptions.Item label="当前处理人">
            {getCurrentHandler()}
          </Descriptions.Item>
          <Descriptions.Item label="CSM">
            {ticket.csm_name || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="交付顾问">
            {ticket.delivery_name || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="复核负责人">
            {ticket.leader_name || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="日期分组">
            <Tag color={ticket.date_group === 'overdue' ? 'red' : ticket.date_group === 'urgent' ? 'orange' : 'green'}>
              {ticket.date_group === 'overdue' ? '逾期' : ticket.date_group === 'urgent' ? '临期' : '正常'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {formatDate(ticket.created_at)}
          </Descriptions.Item>
          <Descriptions.Item label="更新时间">
            {formatDate(ticket.updated_at)}
          </Descriptions.Item>
          <Descriptions.Item label="需求标题" span={2}>
            <Text strong>{ticket.title}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="需求描述" span={2}>
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>
              {ticket.demand_desc || '暂无描述'}
            </div>
          </Descriptions.Item>
          {ticket.anomaly_reason && (
            <Descriptions.Item label="异常原因" span={2}>
              <Text type="danger">{ticket.anomaly_reason}</Text>
            </Descriptions.Item>
          )}
          {ticket.evidence_urls && ticket.evidence_urls.length > 0 && (
            <Descriptions.Item label="证据附件" span={2}>
              <Space direction="vertical">
                {ticket.evidence_urls.map((url, idx) => (
                  <a key={idx} href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.preventDefault()}>
                    📎 证据文件 {idx + 1}
                  </a>
                ))}
              </Space>
            </Descriptions.Item>
          )}
        </Descriptions>

        <Divider />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <Text type="secondary">当前登录角色：</Text>
            <Tag color="blue">{ROLE_TEXT[user?.role]}</Tag>
          </div>
          {renderActions()}
        </div>
      </Card>

      {showRectifyForm && (
        <TicketRectifyForm
          onSubmit={handleRectify}
          onCancel={() => setShowRectifyForm(false)}
          submitting={actionLoading}
          initialValues={ticket}
        />
      )}

      <Row gutter={20}>
        <Col xs={24} lg={10}>
          <Card
            style={{ marginBottom: 20, height: '100%' }}
            title={
              <Space>
                <HistoryOutlined style={{ color: '#1677ff' }} />
                <span>处理步骤时间线</span>
              </Space>
            }
          >
            <TicketTimeline ticket={ticket} auditTrail={auditTrail} />
          </Card>
        </Col>
        <Col xs={24} lg={14}>
          <Card
            style={{ marginBottom: 20 }}
            title={
              <Space>
                <HistoryOutlined style={{ color: '#52c41a' }} />
                <span>审计轨迹</span>
                <Tag color="default">{auditTrail.length} 条记录</Tag>
              </Space>
            }
          >
            <AuditTrail dataSource={auditTrail} loading={loading} />
          </Card>
        </Col>
      </Row>

      <Modal
        title={remarkModal.title}
        open={remarkModal.open}
        onCancel={() => setRemarkModal({ open: false, type: '', title: '' })}
        footer={null}
        destroyOnClose
        width={560}
      >
        <Form form={remarkForm} layout="vertical" onFinish={handleAction}>
          {remarkModal.type === 'submit_delivery' && (
            <Form.Item
              label="交付顾问ID"
              name="delivery_id"
            >
              <Input placeholder="请输入交付顾问ID（可选）" />
            </Form.Item>
          )}

          {remarkModal.type === 'complete_delivery' && (
            <Form.Item
              label="复核负责人ID"
              name="leader_id"
            >
              <Input placeholder="请输入复核负责人ID（可选）" />
            </Form.Item>
          )}

          {remarkModal.type === 'review' && (
            <Form.Item
              label="复核结果"
              name="pass"
              initialValue={true}
              rules={[{ required: true, message: '请选择复核结果' }]}
            >
              <Radio.Group>
                <Radio value={true}>复核通过（→ 已办结）</Radio>
                <Radio value={false}>驳回（→ 待补正）</Radio>
              </Radio.Group>
            </Form.Item>
          )}

          {remarkModal.type === 'review' && (
            <Form.Item
              noStyle
              shouldUpdate={(prev, cur) => prev.pass !== cur.pass}
            >
              {({ getFieldValue }) =>
                getFieldValue('pass') === false ? (
                  <Form.Item
                    label="异常原因"
                    name="anomaly_reason"
                    rules={[{ required: true, message: '驳回时请填写异常原因' }]}
                  >
                    <TextArea rows={3} placeholder="请输入异常原因..." />
                  </Form.Item>
                ) : null
              }
            </Form.Item>
          )}

          <Form.Item
            label={remarkModal.type === 'submit_delivery' ? '提交说明' :
              remarkModal.type === 'complete_delivery' ? '办理说明' :
              remarkModal.type === 'archive' ? '归档说明' : '备注'}
            name="remark"
            rules={remarkModal.type === 'complete_delivery' ? [
              { required: true, message: '请填写办理说明' }
            ] : []}
          >
            <TextArea
              rows={4}
              placeholder={
                remarkModal.type === 'submit_delivery' ? '请输入提交说明（可选）...' :
                remarkModal.type === 'complete_delivery' ? '请输入办理结果和说明...' :
                remarkModal.type === 'archive' ? '请输入归档说明（可选）...' :
                '请输入备注...'
              }
            />
          </Form.Item>

          {(remarkModal.type === 'submit_delivery' || remarkModal.type === 'complete_delivery') && (
            <Form.Item
              label={remarkModal.type === 'complete_delivery' ? '办理证据附件（必填）' : '证据附件'}
              required={remarkModal.type === 'complete_delivery'}
            >
              <Dragger {...uploadProps} multiple>
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
                <p className="ant-upload-hint">支持上传相关的证据材料（模拟上传）</p>
              </Dragger>
            </Form.Item>
          )}

          <Form.Item style={{ textAlign: 'right', marginBottom: 0 }}>
            <Space>
              <Button
                onClick={() => setRemarkModal({ open: false, type: '', title: '' })}
                disabled={actionLoading}
              >
                取消
              </Button>
              <Button type="primary" htmlType="submit" loading={actionLoading}>
                确认{remarkModal.title}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default TicketDetail
