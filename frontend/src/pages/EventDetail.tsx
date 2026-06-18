import { useState, useEffect } from 'react'
import { 
  Card, Descriptions, Tag, Space, Button, Typography, Divider, 
  List, Timeline, Form, Input, Select, Modal, message, Row, Col,
  Badge
} from 'antd'
import { 
  ArrowLeftOutlined, CheckOutlined, CloseOutlined, 
  EditOutlined, FileTextOutlined, HistoryOutlined 
} from '@ant-design/icons'
import { useParams, useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { useAuth } from '../hooks/useAuth'
import { getEventDetail, getAuditTrails, updateEventStatus, updateEvent } from '../api'
import { BaggageEvent, AuditTrail, QUEUE_TYPE_MAP } from '../types'

const { Title, Text, Paragraph } = Typography
const { TextArea } = Input
const { Option } = Select

const priorityColorMap: Record<string, string> = {
  '紧急': 'red',
  '高': 'orange',
  '普通': 'blue'
}

const statusColorMap: Record<string, string> = {
  '待核验': 'orange',
  '核验失败': 'red',
  '核验完成': 'green'
}

const EventDetail = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [event, setEvent] = useState<BaggageEvent | null>(null)
  const [auditTrails, setAuditTrails] = useState<AuditTrail[]>([])
  const [loading, setLoading] = useState(false)
  const [editModalVisible, setEditModalVisible] = useState(false)
  const [statusModalVisible, setStatusModalVisible] = useState(false)
  const [statusAction, setStatusAction] = useState<'pass' | 'reject' | 'submit'>('submit')
  const [form] = Form.useForm()
  const [statusForm] = Form.useForm()

  const loadData = async () => {
    if (!id) return
    setLoading(true)
    try {
      const [eventData, trailsData] = await Promise.all([
        getEventDetail(parseInt(id)),
        getAuditTrails(parseInt(id))
      ])
      setEvent(eventData)
      setAuditTrails(trailsData)
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载数据失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [id])

  const handleEditSubmit = async (values: any) => {
    if (!event) return
    try {
      await updateEvent(event.id, values)
      message.success('材料补正成功')
      setEditModalVisible(false)
      form.resetFields()
      loadData()
    } catch (error: any) {
      message.error(error.response?.data?.detail || '操作失败')
    }
  }

  const handleStatusSubmit = async (values: any) => {
    if (!event) return
    
    let status = ''
    if (statusAction === 'pass') {
      status = '核验完成'
    } else if (statusAction === 'reject') {
      status = '核验失败'
    } else {
      status = '待核验'
    }

    try {
      await updateEventStatus(event.id, {
        status,
        version: event.version,
        ...values
      })
      message.success('状态更新成功')
      setStatusModalVisible(false)
      statusForm.resetFields()
      loadData()
    } catch (error: any) {
      message.error(error.response?.data?.detail || '操作失败')
    }
  }

  const canHandle = event && user && event.queue_type === QUEUE_TYPE_MAP[user.role]
  const isCompleted = event?.status === '核验完成'

  const openStatusModal = (action: 'pass' | 'reject' | 'submit') => {
    setStatusAction(action)
    statusForm.resetFields()
    setStatusModalVisible(true)
  }

  if (!event) return null

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/events')}>
          返回列表
        </Button>
        <Title level={3} style={{ margin: 0 }}>
          行李事件单详情 - {event.event_no}
        </Title>
        <Tag color={statusColorMap[event.status]}>{event.status}</Tag>
        <Tag color="blue">版本 v{event.version}</Tag>
        {event.is_overdue && <Tag color="red">逾期</Tag>}
      </Space>

      <Row gutter={16}>
        <Col span={16}>
          <Card title="基本信息" style={{ marginBottom: 16 }}>
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="事件单号">{event.event_no}</Descriptions.Item>
              <Descriptions.Item label="事件类型">
                {event.event_type === '遗失行李' && '🔍 '}
                {event.event_type === '查找派单' && '📦 '}
                {event.event_type === '赔付确认' && '💰 '}
                {event.event_type}
              </Descriptions.Item>
              <Descriptions.Item label="旅客姓名">{event.passenger_name}</Descriptions.Item>
              <Descriptions.Item label="航班号">{event.flight_no}</Descriptions.Item>
              <Descriptions.Item label="航班日期">
                {dayjs(event.flight_date).format('YYYY-MM-DD')}
              </Descriptions.Item>
              <Descriptions.Item label="行李牌号码">{event.baggage_tag || '-'}</Descriptions.Item>
              <Descriptions.Item label="责任人">{event.responsible_person || '-'}</Descriptions.Item>
              <Descriptions.Item label="当前处理人">
                {event.current_handler} ({event.current_handler_role})
              </Descriptions.Item>
              <Descriptions.Item label="优先级">
                <Tag color={priorityColorMap[event.priority]}>{event.priority}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="截止时间">
                <span style={{ color: event.is_overdue ? 'red' : undefined }}>
                  {event.deadline ? dayjs(event.deadline).format('YYYY-MM-DD HH:mm') : '-'}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="所属队列">{event.queue_type}</Descriptions.Item>
              <Descriptions.Item label="异常标签">
                {event.abnormal_tags 
                  ? event.abnormal_tags.split(',').map(tag => <Tag key={tag} color="gold">{tag}</Tag>)
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="行李描述" span={2}>
                {event.baggage_description || '-'}
              </Descriptions.Item>
              {event.rollback_queue && (
                <Descriptions.Item label="驳回回退队列">
                  <Tag color="purple">{event.rollback_queue}</Tag>
                </Descriptions.Item>
              )}
              {event.correction_handler && (
                <Descriptions.Item label="补正责任人">
                  {event.correction_handler} ({event.correction_handler_role})
                </Descriptions.Item>
              )}
              {event.abnormal_reason && (
                <Descriptions.Item label="异常原因" span={event.rollback_queue && event.correction_handler ? 2 : 1}>
                  <Tag color="volcano">{event.abnormal_reason}</Tag>
                </Descriptions.Item>
              )}
            </Descriptions>
          </Card>

          <Card title="处理内容" style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col span={12}>
                <div style={{ marginBottom: 16 }}>
                  <Text strong>📄 附件：</Text>
                  <Paragraph style={{ marginTop: 8 }}>
                    {event.attachments ? (
                      event.attachments.split(',').map((file, idx) => (
                        <span key={idx} style={{ display: 'block', marginBottom: 4 }}>
                          <FileTextOutlined /> {file}
                        </span>
                      ))
                    ) : (
                      <Text type="secondary">暂无附件</Text>
                    )}
                  </Paragraph>
                </div>
              </Col>
              <Col span={12}>
                <div style={{ marginBottom: 16 }}>
                  <Text strong>📋 处理结果：</Text>
                  <Paragraph style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>
                    {event.result || <Text type="secondary">暂无处理结果</Text>}
                  </Paragraph>
                </div>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col span={12}>
                <div style={{ marginBottom: 16 }}>
                  <Text strong type="danger">❌ 退回原因：</Text>
                  <Paragraph style={{ marginTop: 8, color: '#ff4d4f', whiteSpace: 'pre-wrap' }}>
                    {event.reject_reason || <Text type="secondary">无</Text>}
                  </Paragraph>
                </div>
              </Col>
              <Col span={12}>
                <div style={{ marginBottom: 16 }}>
                  <Text strong>📝 审计备注：</Text>
                  <Paragraph style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>
                    {event.audit_remark || <Text type="secondary">暂无审计备注</Text>}
                  </Paragraph>
                </div>
              </Col>
            </Row>
          </Card>

          <Card title={<Space><HistoryOutlined /> 审计轨迹</Space>}>
            <Timeline
              items={auditTrails.map(trail => ({
                color: trail.action.includes('通过') || trail.action.includes('完成') ? 'green' 
                      : trail.action.includes('驳回') || trail.action.includes('失败') ? 'red' 
                      : 'blue',
                children: (
                  <div>
                    <Space>
                      <Text strong>{trail.operator}</Text>
                      <Badge color="blue" text={trail.operator_role} />
                      <Text type="secondary">{trail.action}</Text>
                    </Space>
                    <div style={{ marginTop: 4 }}>
                      {trail.old_status && trail.new_status && (
                        <Text type="secondary">
                          {trail.old_status} → <Text strong>{trail.new_status}</Text>
                        </Text>
                      )}
                    </div>
                    {trail.remark && (
                      <div style={{ marginTop: 4, padding: 8, background: '#f5f5f5', borderRadius: 4 }}>
                        {trail.remark}
                      </div>
                    )}
                    <div style={{ marginTop: 4, fontSize: 12, color: '#999' }}>
                      {dayjs(trail.timestamp).format('YYYY-MM-DD HH:mm:ss')}
                    </div>
                  </div>
                )
              }))}
            />
          </Card>
        </Col>

        <Col span={8}>
          <Card title="操作" type="inner">
            {canHandle && !isCompleted ? (
              <Space direction="vertical" style={{ width: '100%' }}>
                {event.status === '核验失败' && (
                  <Button 
                    type="primary" 
                    block 
                    icon={<EditOutlined />}
                    onClick={() => {
                      form.setFieldsValue({
                        result: event.result,
                        attachments: event.attachments,
                        audit_remark: event.audit_remark,
                        abnormal_tags: event.abnormal_tags
                      })
                      setEditModalVisible(true)
                    }}
                  >
                    补正材料
                  </Button>
                )}
                {user?.role !== '站点经理' && event.status !== '核验失败' && (
                  <Button 
                    type="primary" 
                    block 
                    icon={<CheckOutlined />}
                    onClick={() => openStatusModal('submit')}
                  >
                    提交核验
                  </Button>
                )}
                {user?.role === '站点经理' && (
                  <>
                    <Button 
                      type="primary" 
                      block 
                      icon={<CheckOutlined />}
                      danger={false}
                      onClick={() => openStatusModal('pass')}
                      disabled={event.is_overdue}
                    >
                      核验通过（核验完成）
                    </Button>
                    {event.is_overdue && (
                      <Text type="danger" style={{ fontSize: 12 }}>
                        ⚠️ 逾期单据不能直接核验完成，请先处理逾期问题
                      </Text>
                    )}
                  </>
                )}
                {user?.role !== '值机员' && (
                  <Button 
                    danger 
                    block 
                    icon={<CloseOutlined />}
                    onClick={() => openStatusModal('reject')}
                  >
                    核验驳回（核验失败）
                  </Button>
                )}
              </Space>
            ) : isCompleted ? (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <CheckOutlined style={{ fontSize: 48, color: '#52c41a' }} />
                <Paragraph style={{ marginTop: 16 }}>
                  此事件单已核验完成，不可再操作
                </Paragraph>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <Text type="secondary">
                  此事件单不属于您的处理队列
                </Text>
              </div>
            )}

            <Divider />
            
            <div style={{ fontSize: 12, color: '#999' }}>
              <div>创建时间：{dayjs(event.created_at).format('YYYY-MM-DD HH:mm:ss')}</div>
              <div>更新时间：{dayjs(event.updated_at).format('YYYY-MM-DD HH:mm:ss')}</div>
            </div>
          </Card>
        </Col>
      </Row>

      <Modal
        title="补正材料"
        open={editModalVisible}
        onCancel={() => setEditModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form form={form} layout="vertical" onFinish={handleEditSubmit}>
          <Form.Item name="result" label="处理结果">
            <TextArea rows={3} placeholder="请输入处理结果" />
          </Form.Item>
          <Form.Item name="attachments" label="附件（多个用逗号分隔）">
            <Input placeholder="如：赔付申请单.pdf,行李照片.jpg" />
          </Form.Item>
          <Form.Item name="audit_remark" label="审计备注">
            <TextArea rows={2} placeholder="请输入审计备注（说明补正内容）" />
          </Form.Item>
          <Form.Item name="abnormal_tags" label="异常标签（多个用逗号分隔）">
            <Input placeholder="如：高优先级,逾期" />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">提交补正</Button>
              <Button onClick={() => setEditModalVisible(false)}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          statusAction === 'pass' ? '核验通过' :
          statusAction === 'reject' ? '核验驳回' : '提交核验'
        }
        open={statusModalVisible}
        onCancel={() => setStatusModalVisible(false)}
        footer={null}
        width={500}
      >
        <Form form={statusForm} layout="vertical" onFinish={handleStatusSubmit}>
          {statusAction === 'reject' && (
            <Form.Item 
              name="reject_reason" 
              label="退回原因"
              rules={[{ required: true, message: '请输入退回原因' }]}
            >
              <TextArea rows={3} placeholder="请详细说明核验失败的原因" />
            </Form.Item>
          )}
          {statusAction === 'pass' && (
            <Form.Item name="result" label="处理结果确认">
              <TextArea rows={3} placeholder="请确认或补充处理结果" />
            </Form.Item>
          )}
          <Form.Item name="remark" label="审计备注">
            <TextArea rows={2} placeholder="请输入审计备注" />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button 
                type="primary" 
                htmlType="submit"
                danger={statusAction === 'reject'}
              >
                {statusAction === 'pass' ? '确认通过' :
                 statusAction === 'reject' ? '确认驳回' : '确认提交'}
              </Button>
              <Button onClick={() => setStatusModalVisible(false)}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default EventDetail
