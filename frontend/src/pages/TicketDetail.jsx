import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Card,
  Descriptions,
  Tag,
  Button,
  Space,
  Timeline,
  List,
  Upload,
  Input,
  Modal,
  Form,
  Select,
  message,
  Tabs,
  Row,
  Col,
  Alert,
  Badge,
  Avatar,
  Divider,
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  RollbackOutlined,
  ReconciliationOutlined,
  UserOutlined,
  TeamOutlined,
  FileTextOutlined,
  UploadOutlined,
  PlusOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { ticketApi, attachmentApi, userApi } from '../api'
import { useAuth } from '../context/AuthContext'
import {
  TICKET_STATUS,
  TICKET_STATUS_NAME,
  TICKET_STATUS_COLOR,
  PROCESSING_STAGE,
  TICKET_ACTIONS,
  TICKET_ACTION_NAME,
  USER_ROLES,
} from '../constants/ticket'

const { TextArea } = Input
const { Option } = Select

function TicketDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, hasRole } = useAuth()

  const [ticket, setTicket] = useState(null)
  const [records, setRecords] = useState([])
  const [attachments, setAttachments] = useState([])
  const [notes, setNotes] = useState([])
  const [loading, setLoading] = useState(false)
  const [handlers, setHandlers] = useState([])

  const [assignModalVisible, setAssignModalVisible] = useState(false)
  const [returnModalVisible, setReturnModalVisible] = useState(false)
  const [closeModalVisible, setCloseModalVisible] = useState(false)
  const [reopenModalVisible, setReopenModalVisible] = useState(false)
  const [processModalVisible, setProcessModalVisible] = useState(false)
  const [noteInput, setNoteInput] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const [assignForm] = Form.useForm()
  const [returnForm] = Form.useForm()
  const [closeForm] = Form.useForm()
  const [reopenForm] = Form.useForm()
  const [processForm] = Form.useForm()
  const [currentAction, setCurrentAction] = useState('')
  const [currentActionName, setCurrentActionName] = useState('')
  const uploadRef = useRef(null)

  const openProcessModal = (action, actionName) => {
    setCurrentAction(action)
    setCurrentActionName(actionName)
    processForm.setFieldsValue({ action, remark: '' })
    setProcessModalVisible(true)
  }

  useEffect(() => {
    loadData()
    loadHandlers()
  }, [id])

  const loadData = async () => {
    setLoading(true)
    try {
      const [ticketData, recordsData, attachmentsData, notesData] = await Promise.all([
        ticketApi.get(id),
        ticketApi.auditLog(id),
        attachmentApi.list(id),
        ticketApi.getNotes(id),
      ])
      setTicket(ticketData)
      setRecords(recordsData || [])
      setAttachments(attachmentsData || [])
      setNotes(notesData || [])
    } catch (e) {
      message.error('加载工单详情失败')
    } finally {
      setLoading(false)
    }
  }

  const loadHandlers = async () => {
    try {
      const data = await userApi.list()
      setHandlers(data || [])
    } catch (e) {
      console.error('加载用户列表失败:', e)
    }
  }

  const getStatusColor = (status) => {
    return TICKET_STATUS_COLOR[status] || 'default'
  }

  const getPriorityColor = (priority) => {
    const colors = { high: 'red', medium: 'orange', low: 'green' }
    return colors[priority] || 'default'
  }

  const getPriorityText = (p) => ({ high: '高', medium: '中', low: '低' }[p] || '普通')

  const handleAssign = async (values) => {
    setActionLoading(true)
    try {
      await ticketApi.assign(id, {
        handler_id: values.handler_id,
        remark: values.remark,
        version: ticket.version,
      })
      message.success('派单成功')
      setAssignModalVisible(false)
      assignForm.resetFields()
      loadData()
    } catch (e) {
      const err = e.response?.data
      if (err?.error_code === 'version_conflict') {
        message.error('版本冲突，工单已被其他人修改，请刷新后重试')
      } else {
        message.error(err?.error || '派单失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleProcess = async (values) => {
    setActionLoading(true)
    try {
      await ticketApi.process(id, {
        action: values.action,
        remark: values.remark,
        version: ticket.version,
      })
      message.success('操作成功')
      setProcessModalVisible(false)
      processForm.resetFields()
      loadData()
    } catch (e) {
      const err = e.response?.data
      if (err?.error_code === 'version_conflict') {
        message.error('版本冲突，工单已被其他人修改，请刷新后重试')
      } else {
        message.error(err?.error || '操作失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleReturn = async (values) => {
    setActionLoading(true)
    try {
      const requiredEvidence = values.required_evidence || []
      await ticketApi.return(id, {
        reason: values.reason,
        required_evidence: requiredEvidence.length > 0 ? requiredEvidence : undefined,
        version: ticket.version,
      })
      message.success('退回成功')
      setReturnModalVisible(false)
      returnForm.resetFields()
      loadData()
    } catch (e) {
      const err = e.response?.data
      if (err?.error_code === 'version_conflict') {
        message.error('版本冲突，工单已被其他人修改，请刷新后重试')
      } else {
        message.error(err?.error || '退回失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleClose = async (values) => {
    setActionLoading(true)
    try {
      await ticketApi.close(id, {
        resolution: values.resolution,
        version: ticket.version,
      })
      message.success('关闭成功')
      setCloseModalVisible(false)
      closeForm.resetFields()
      loadData()
    } catch (e) {
      const err = e.response?.data
      if (err?.error_code === 'version_conflict') {
        message.error('版本冲突，工单已被其他人修改，请刷新后重试')
      } else {
        message.error(err?.error || '关闭失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleReopen = async (values) => {
    setActionLoading(true)
    try {
      await ticketApi.reopen(id, {
        reason: values.reason,
        version: ticket.version,
      })
      message.success('重开成功')
      setReopenModalVisible(false)
      reopenForm.resetFields()
      loadData()
    } catch (e) {
      const err = e.response?.data
      if (err?.error_code === 'version_conflict') {
        message.error('版本冲突，工单已被其他人修改，请刷新后重试')
      } else {
        message.error(err?.error || '重开失败')
      }
    } finally {
      setActionLoading(false)
    }
  }

  const handleAddNote = async () => {
    if (!noteInput.trim()) {
      message.warning('请输入备注内容')
      return
    }
    try {
      await ticketApi.addNote(id, noteInput.trim())
      message.success('添加备注成功')
      setNoteInput('')
      loadData()
    } catch (e) {
      message.error(e.response?.data?.error || '添加备注失败')
    }
  }

  const handleUpload = async (file, evidenceType) => {
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('evidence_type', evidenceType)
      const result = await attachmentApi.upload(id, formData)
      message.success('上传成功')
      loadData()
    } catch (e) {
      message.error(e.response?.data?.error || '上传失败')
    }
    return false
  }

  const canAssign = hasRole([USER_ROLES.DISPATCH, USER_ROLES.SUPERVISOR]) &&
    (ticket?.status === TICKET_STATUS.PENDING_DISPATCH || ticket?.status === TICKET_STATUS.RETURNED_FOR_CORRECTION)

  const isInspector = hasRole([USER_ROLES.INSPECTOR]) && ticket?.current_handler === user?.id
  const isCityManager = hasRole([USER_ROLES.CITY_MANAGER]) && ticket?.current_handler === user?.id
  const isReviewer = hasRole([USER_ROLES.REVIEWER])
  const isSupervisor = hasRole([USER_ROLES.SUPERVISOR])

  const canInspect = isInspector && ticket?.status === TICKET_STATUS.PROCESSING &&
    ticket?.processing_stage === PROCESSING_STAGE.INSPECTION

  const canSubmitToCityManager = (isInspector || isSupervisor) &&
    ticket?.status === TICKET_STATUS.PROCESSING &&
    ticket?.processing_stage === PROCESSING_STAGE.INSPECTION

  const canCityManagerConfirm = (isCityManager || isSupervisor) &&
    ticket?.status === TICKET_STATUS.PROCESSING &&
    ticket?.processing_stage === PROCESSING_STAGE.CITY_MANAGER_CONFIRM

  const canReviewArchive = isReviewer && ticket?.status === TICKET_STATUS.REVIEW
  const canReviewReject = isReviewer && ticket?.status === TICKET_STATUS.REVIEW

  const canReturn = (
    isInspector ||
    isCityManager ||
    isReviewer ||
    isSupervisor
  ) && (
    ticket?.status === TICKET_STATUS.PROCESSING ||
    ticket?.status === TICKET_STATUS.REVIEW
  )

  const canClose = hasRole([USER_ROLES.CITY_MANAGER, USER_ROLES.SUPERVISOR, USER_ROLES.REVIEWER]) &&
    (ticket?.status === TICKET_STATUS.PROCESSING || ticket?.status === TICKET_STATUS.RETURNED_FOR_CORRECTION || ticket?.status === TICKET_STATUS.REVIEW)

  const canReopen = hasRole([USER_ROLES.REVIEWER, USER_ROLES.SUPERVISOR]) &&
    ticket?.status === TICKET_STATUS.CLOSED

  const canUpload = ticket?.status !== TICKET_STATUS.CLOSED && (
    hasRole([USER_ROLES.REGISTRAR, USER_ROLES.SUPERVISOR, USER_ROLES.REVIEWER, USER_ROLES.INSPECTOR, USER_ROLES.CITY_MANAGER]) ||
    ticket?.current_handler === user?.id
  )

  const canEdit = ticket?.status !== TICKET_STATUS.CLOSED && (
    hasRole([USER_ROLES.REGISTRAR, USER_ROLES.SUPERVISOR]) ||
    ticket?.current_handler === user?.id
  )

  const processingSteps = [
    { key: PROCESSING_STAGE.REGISTRATION, name: '投诉登记', role: '投诉登记员' },
    { key: PROCESSING_STAGE.DISPATCHED, name: '派单', role: '派单客服' },
    { key: PROCESSING_STAGE.INSPECTION, name: '督导核查', role: '服务督导' },
    { key: PROCESSING_STAGE.CITY_MANAGER_CONFIRM, name: '城市经理确认', role: '城市经理' },
    { key: PROCESSING_STAGE.REVIEW, name: '复核归档', role: '平台复核负责人' },
    { key: PROCESSING_STAGE.ARCHIVED, name: '已归档', role: '-' },
  ]

  const getCurrentStepIndex = () => {
    if (!ticket?.processing_stage) return 0
    const stage = ticket.processing_stage
    const idx = processingSteps.findIndex(s => s.key === stage)
    if (ticket.status === TICKET_STATUS.CLOSED) return processingSteps.length - 1
    return idx >= 0 ? idx : 0
  }

  const evidenceTypes = [
    { key: 'complaint_material', name: '投诉材料', color: 'orange' },
    { key: 'inspection_report', name: '核查报告', color: 'blue' },
    { key: 'processing_evidence', name: '处理凭证', color: 'purple' },
    { key: 'resolution_proof', name: '办结证明', color: 'green' },
  ]

  const getEvidenceByType = (type) => attachments.filter((a) => a.evidence_type === type)

  const tabItems = [
    {
      key: 'process',
      label: '处理记录',
      children: (
        <div style={{ padding: '8px 0' }}>
          <Timeline
            items={records.map((r, idx) => ({
              color: r.action === TICKET_ACTIONS.CLOSE ? 'green' : r.action === TICKET_ACTIONS.RETURN ? 'orange' : 'blue',
              children: (
                <div>
                  <div style={{ fontWeight: 500 }}>
                    {r.action_name}
                    <Tag style={{ marginLeft: 8 }} color="blue">{r.operator_role_name}</Tag>
                  </div>
                  <div style={{ color: '#595959', fontSize: 13, marginTop: 4 }}>
                    操作人：{r.operator_name}
                  </div>
                  {r.remark && (
                    <div style={{ color: '#8c8c8c', fontSize: 13, marginTop: 4 }}>
                      备注：{r.remark}
                    </div>
                  )}
                  <div style={{ color: '#bfbfbf', fontSize: 12, marginTop: 4 }}>
                    {dayjs(r.created_at).format('YYYY-MM-DD HH:mm:ss')}
                  </div>
                </div>
              ),
            }))}
          />
          {records.length === 0 && (
            <div style={{ textAlign: 'center', color: '#8c8c8c', padding: 20 }}>
              暂无处理记录
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'attachments',
      label: `附件证据 (${attachments.length})`,
      children: (
        <div style={{ padding: '8px 0' }}>
          <Row gutter={[16, 16]}>
            {evidenceTypes.map((et) => (
              <Col xs={24} md={12} key={et.key}>
                <Card
                  size="small"
                  title={
                    <Space>
                      <Tag color={et.color}>{et.name}</Tag>
                      <span style={{ color: '#8c8c8c', fontSize: 12 }}>
                        {getEvidenceByType(et.key).length} 个
                      </span>
                    </Space>
                  }
                  extra={
                    canUpload && (
                      <Upload
                        accept="*"
                        showUploadList={false}
                        beforeUpload={(file) => handleUpload(file, et.key)}
                      >
                        <Button type="link" size="small" icon={<UploadOutlined />}>
                          上传
                        </Button>
                      </Upload>
                    )
                  }
                >
                  {getEvidenceByType(et.key).length === 0 ? (
                    <div style={{ color: '#bfbfbf', fontSize: 12, textAlign: 'center', padding: 8 }}>
                      暂无
                    </div>
                  ) : (
                    <List
                      size="small"
                      dataSource={getEvidenceByType(et.key)}
                      renderItem={(item) => (
                        <List.Item key={item.id}>
                          <List.Item.Meta
                            avatar={<Avatar size="small" icon={<FileTextOutlined />} />}
                            title={
                              <a
                                href={`/api/attachments/${item.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {item.file_name}
                              </a>
                            }
                            description={`${item.uploaded_by_name} · ${dayjs(item.uploaded_at).format('MM-DD HH:mm')}`}
                          />
                        </List.Item>
                      )}
                    />
                  )}
                </Card>
              </Col>
            ))}
          </Row>
        </div>
      ),
    },
    {
      key: 'notes',
      label: `审计备注 (${notes.length})`,
      children: (
        <div style={{ padding: '8px 0' }}>
          <div style={{ marginBottom: 16, display: 'flex', gap: 8 }}>
            <Input.TextArea
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="添加备注..."
              rows={3}
              style={{ flex: 1 }}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAddNote}>
              添加
            </Button>
          </div>
          <List
            dataSource={notes}
            renderItem={(item) => (
              <List.Item key={item.id}>
                <List.Item.Meta
                  avatar={<Avatar icon={<UserOutlined />} />}
                  title={
                    <Space>
                      <span>{item.author_name}</span>
                      <Tag size="small">{item.author_role === 'complaint_supervisor' ? '审核主管' : item.author_role === 'platform_reviewer' ? '复核负责人' : item.author_role}</Tag>
                    </Space>
                  }
                  description={
                    <div>
                      <div style={{ color: '#262626' }}>{item.content}</div>
                      <div style={{ color: '#bfbfbf', fontSize: 12, marginTop: 4 }}>
                        {dayjs(item.created_at).format('YYYY-MM-DD HH:mm:ss')}
                      </div>
                    </div>
                  }
                />
              </List.Item>
            )}
          />
          {notes.length === 0 && (
            <div style={{ textAlign: 'center', color: '#8c8c8c', padding: 20 }}>
              暂无备注
            </div>
          )}
        </div>
      ),
    },
  ]

  if (!ticket) {
    return <div style={{ padding: 24 }}>加载中...</div>
  }

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
            返回
          </Button>
          <h2 style={{ margin: 0 }}>
            {ticket.ticket_no} - {ticket.title}
          </h2>
          <Tag color={getStatusColor(ticket.status)} style={{ fontSize: 14 }}>
            {ticket.status_name}
          </Tag>
          {ticket.is_overdue && <Badge status="error" text="已逾期" />}
          <Tag color={getPriorityColor(ticket.priority)}>优先级：{getPriorityText(ticket.priority)}</Tag>
        </Space>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={loadData}>
            刷新
          </Button>
          {canAssign && (
            <Button type="primary" icon={<TeamOutlined />} onClick={() => setAssignModalVisible(true)}>
              派单给督导
            </Button>
          )}
          {canInspect && (
            <Button type="primary" onClick={() => openProcessModal(TICKET_ACTIONS.INSPECT, TICKET_ACTION_NAME[TICKET_ACTIONS.INSPECT])}>
              证据核查
            </Button>
          )}
          {canSubmitToCityManager && (
            <Button type="primary" onClick={() => openProcessModal(TICKET_ACTIONS.SUBMIT_TO_CITY_MANAGER, TICKET_ACTION_NAME[TICKET_ACTIONS.SUBMIT_TO_CITY_MANAGER])}>
              提交城市经理确认
            </Button>
          )}
          {canCityManagerConfirm && (
            <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => openProcessModal(TICKET_ACTIONS.CITY_MANAGER_CONFIRM, TICKET_ACTION_NAME[TICKET_ACTIONS.CITY_MANAGER_CONFIRM])}>
              确认关闭
            </Button>
          )}
          {canReviewArchive && (
            <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => openProcessModal(TICKET_ACTIONS.REVIEW_ARCHIVE, TICKET_ACTION_NAME[TICKET_ACTIONS.REVIEW_ARCHIVE])}>
              复核归档
            </Button>
          )}
          {canReviewReject && (
            <Button danger onClick={() => openProcessModal(TICKET_ACTIONS.REVIEW_REJECT, TICKET_ACTION_NAME[TICKET_ACTIONS.REVIEW_REJECT])}>
              复核驳回
            </Button>
          )}
          {canReturn && (
            <Button icon={<RollbackOutlined />} onClick={() => setReturnModalVisible(true)}>
              退回补正
            </Button>
          )}
          {canClose && !canCityManagerConfirm && !canReviewArchive && (
            <Button type="primary" icon={<CheckCircleOutlined />} onClick={() => setCloseModalVisible(true)}>
              关闭工单
            </Button>
          )}
          {canReopen && (
            <Button icon={<ReconciliationOutlined />} onClick={() => setReopenModalVisible(true)}>
              重新打开
            </Button>
          )}
        </Space>
      </div>

      {ticket.status === TICKET_STATUS.RETURNED_FOR_CORRECTION && (
        <Alert
          message="工单已退回补正"
          description="请补充完整的投诉材料和证据后，由派单客服重新派发。"
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          action={
            canAssign ? (
              <Button size="small" type="primary" onClick={() => setAssignModalVisible(true)}>
                重新派单
              </Button>
            ) : null
          }
        />
      )}

      {ticket.is_overdue && ticket.status !== TICKET_STATUS.CLOSED && (
        <Alert
          message="工单已逾期"
          description="请尽快处理，避免影响服务质量评分。"
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      <Row gutter={[24, 16]}>
        <Col xs={24} lg={16}>
          <Card title="工单详情" style={{ marginBottom: 16 }}>
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="工单号">{ticket.ticket_no}</Descriptions.Item>
              <Descriptions.Item label="服务类型">{ticket.service_type}</Descriptions.Item>
              <Descriptions.Item label="客户姓名">{ticket.customer_name}</Descriptions.Item>
              <Descriptions.Item label="客户电话">{ticket.customer_phone}</Descriptions.Item>
              <Descriptions.Item label="来源">{ticket.source_name}</Descriptions.Item>
              <Descriptions.Item label="优先级">{getPriorityText(ticket.priority)}</Descriptions.Item>
              <Descriptions.Item label="创建人">{ticket.created_by_name}</Descriptions.Item>
              <Descriptions.Item label="创建时间">{dayjs(ticket.created_at).format('YYYY-MM-DD HH:mm')}</Descriptions.Item>
              <Descriptions.Item label="当前处理人">
                {ticket.current_handler_name || '-'}
                {ticket.current_handler_role && ` (${ticket.current_handler_role === 'service_inspector' ? '服务督导' : ticket.current_handler_role === 'city_manager' ? '城市经理' : ticket.current_handler_role})`}
              </Descriptions.Item>
              <Descriptions.Item label="更新时间">{dayjs(ticket.updated_at).format('YYYY-MM-DD HH:mm')}</Descriptions.Item>
              <Descriptions.Item label="截止时间">
                {ticket.deadline ? dayjs(ticket.deadline).format('YYYY-MM-DD HH:mm') : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="版本号">v{ticket.version}</Descriptions.Item>
              {ticket.batch_id && (
                <Descriptions.Item label="批次号" span={2}>
                  <Tag color="cyan">{ticket.batch_id}</Tag>
                </Descriptions.Item>
              )}
              <Descriptions.Item label="投诉内容" span={2}>
                <div style={{ whiteSpace: 'pre-wrap' }}>{ticket.content}</div>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <Card className="detail-tabs" bordered={false}>
            <Tabs defaultActiveKey="process" items={tabItems} />
          </Card>
        </Col>

        <Col xs={24} lg={8}>
          <Card title="处理流程" size="small" style={{ marginBottom: 16 }}>
            <Timeline
              mode="left"
              items={[
                {
                  color: 'blue',
                  children: '派单客服派发',
                  label: '第一步',
                },
                {
                  color: 'purple',
                  children: '服务督导核查',
                  label: '第二步',
                },
                {
                  color: 'green',
                  children: '城市经理确认',
                  label: '第三步',
                },
              ]}
            />
            <Divider style={{ margin: '12px 0' }} />
            <div style={{ fontSize: 12, color: '#8c8c8c' }}>
              <p>• 每一步操作都记录操作人、时间、状态变更</p>
              <p>• 证据不足时可退回补正</p>
              <p>• 关闭后由复核负责人归档</p>
            </div>
          </Card>

          <Card title="证据摘要" size="small">
            {evidenceTypes.map((et) => {
              const count = getEvidenceByType(et.key).length
              return (
                <div key={et.key} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
                  <Space>
                    <Tag color={et.color}>{et.name}</Tag>
                  </Space>
                  <span style={{ color: count > 0 ? '#52c41a' : '#ff4d4f' }}>
                    {count > 0 ? `${count} 个` : '缺失'}
                  </span>
                </div>
              )
            })}
          </Card>
        </Col>
      </Row>

      <Modal
        title="派单"
        open={assignModalVisible}
        onCancel={() => setAssignModalVisible(false)}
        onOk={() => assignForm.submit()}
        confirmLoading={actionLoading}
        width={500}
      >
        <Form form={assignForm} layout="vertical" onFinish={handleAssign}>
          <Form.Item
            name="handler_id"
            label="派给"
            rules={[{ required: true, message: '请选择处理人' }]}
          >
            <Select placeholder="请选择处理人">
              {handlers.map((h) => (
                <Option key={h.id} value={h.id}>
                  {h.name} - {h.role_name}
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <TextArea rows={3} />
          </Form.Item>
          <div style={{ color: '#8c8c8c', fontSize: 12 }}>
            当前版本：v{ticket.version}
          </div>
        </Form>
      </Modal>

      <Modal
        title="处理工单"
        open={processModalVisible}
        onCancel={() => setProcessModalVisible(false)}
        onOk={() => processForm.submit()}
        confirmLoading={actionLoading}
        width={500}
      >
        <Form form={processForm} layout="vertical" onFinish={handleProcess}>
          <Form.Item
            name="action"
            label="处理操作"
            rules={[{ required: true, message: '请选择操作' }]}
            initialValue={TICKET_ACTIONS.ACCEPT}
          >
            <Select>
              <Option value={TICKET_ACTIONS.ACCEPT}>{TICKET_ACTION_NAME[TICKET_ACTIONS.ACCEPT]}</Option>
              <Option value={TICKET_ACTIONS.INSPECT}>{TICKET_ACTION_NAME[TICKET_ACTIONS.INSPECT]}</Option>
              <Option value={TICKET_ACTIONS.SUBMIT_TO_CITY_MANAGER}>{TICKET_ACTION_NAME[TICKET_ACTIONS.SUBMIT_TO_CITY_MANAGER]}</Option>
              <Option value={TICKET_ACTIONS.CITY_MANAGER_CONFIRM}>{TICKET_ACTION_NAME[TICKET_ACTIONS.CITY_MANAGER_CONFIRM]}</Option>
              <Option value={TICKET_ACTIONS.REVIEW_ARCHIVE}>{TICKET_ACTION_NAME[TICKET_ACTIONS.REVIEW_ARCHIVE]}</Option>
              <Option value={TICKET_ACTIONS.REVIEW_REJECT}>{TICKET_ACTION_NAME[TICKET_ACTIONS.REVIEW_REJECT]}</Option>
            </Select>
          </Form.Item>
          <Form.Item name="remark" label="处理说明">
            <TextArea rows={4} placeholder="请描述处理进展..." />
          </Form.Item>
          <div style={{ color: '#8c8c8c', fontSize: 12 }}>
            当前版本：v{ticket.version}
          </div>
        </Form>
      </Modal>

      <Modal
        title="退回补正"
        open={returnModalVisible}
        onCancel={() => setReturnModalVisible(false)}
        onOk={() => returnForm.submit()}
        confirmLoading={actionLoading}
        width={500}
      >
        <Form form={returnForm} layout="vertical" onFinish={handleReturn}>
          <Form.Item
            name="reason"
            label="退回原因"
            rules={[{ required: true, message: '请填写退回原因' }]}
          >
            <TextArea rows={4} placeholder="请详细说明退回原因..." />
          </Form.Item>
          <Form.Item name="required_evidence" label="需要补充的证据">
            <Select mode="multiple" placeholder="请选择需要补充的证据类型">
              {evidenceTypes.map((et) => (
                <Option key={et.key} value={et.key}>{et.name}</Option>
              ))}
            </Select>
          </Form.Item>
          <Alert
            message="退回后工单将返回「待派发」状态，由投诉登记员补充材料后重新派发"
            type="warning"
            showIcon
            size="small"
          />
          <div style={{ color: '#8c8c8c', fontSize: 12, marginTop: 12 }}>
            当前版本：v{ticket.version}
          </div>
        </Form>
      </Modal>

      <Modal
        title="关闭工单"
        open={closeModalVisible}
        onCancel={() => setCloseModalVisible(false)}
        onOk={() => closeForm.submit()}
        confirmLoading={actionLoading}
        width={500}
      >
        <Form form={closeForm} layout="vertical" onFinish={handleClose}>
          <Form.Item
            name="resolution"
            label="处理结果"
            rules={[{ required: true, message: '请填写处理结果' }]}
          >
            <TextArea rows={4} placeholder="请详细描述处理结果..." />
          </Form.Item>
          <Alert
            message="关闭后工单将归档，如有需要可由复核负责人重新打开"
            type="warning"
            showIcon
            size="small"
          />
          <div style={{ color: '#8c8c8c', fontSize: 12, marginTop: 12 }}>
            当前版本：v{ticket.version}
          </div>
        </Form>
      </Modal>

      <Modal
        title="重新打开工单"
        open={reopenModalVisible}
        onCancel={() => setReopenModalVisible(false)}
        onOk={() => reopenForm.submit()}
        confirmLoading={actionLoading}
        width={500}
      >
        <Form form={reopenForm} layout="vertical" onFinish={handleReopen}>
          <Form.Item
            name="reason"
            label="重开原因"
            rules={[{ required: true, message: '请填写重开原因' }]}
          >
            <TextArea rows={4} placeholder="请说明重新打开工单的原因..." />
          </Form.Item>
          <div style={{ color: '#8c8c8c', fontSize: 12 }}>
            当前版本：v{ticket.version}
          </div>
        </Form>
      </Modal>
    </div>
  )
}

export default TicketDetail
