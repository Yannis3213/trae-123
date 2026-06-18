import { useState, useEffect } from 'react'
import { 
  Table, Tag, Space, Button, Select, Input, Card, Typography, 
  message, Modal, Form, Alert, Row, Col, Statistic, Checkbox, Divider,
  Badge
} from 'antd'
import { 
  SearchOutlined, CheckOutlined, CloseOutlined, 
  ExclamationCircleOutlined, FileTextOutlined, HistoryOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { useAuth } from '../hooks/useAuth'
import { getEvents, batchProcess, getBatchHistory, getBatchDetail, getAuditTrails } from '../api'
import { BaggageEvent, BatchProcessResponse, BatchResultItem, QUEUE_TYPE_MAP, STATUS_OPTIONS, BatchHistoryItem, BatchResultResponse, AuditTrail } from '../types'

const { Title, Text } = Typography
const { Option } = Select
const { TextArea } = Input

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

const BatchProcess = () => {
  const [events, setEvents] = useState<BaggageEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedRows, setSelectedRows] = useState<BaggageEvent[]>([])
  const [resultModalVisible, setResultModalVisible] = useState(false)
  const [confirmModalVisible, setConfirmModalVisible] = useState(false)
  const [historyModalVisible, setHistoryModalVisible] = useState(false)
  const [batchAction, setBatchAction] = useState<string>('')
  const [batchResult, setBatchResult] = useState<BatchProcessResponse | null>(null)
  const [batchHistory, setBatchHistory] = useState<BatchHistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedBatchNo, setSelectedBatchNo] = useState<string | null>(null)
  const [selectedBatchDetail, setSelectedBatchDetail] = useState<BatchResultResponse[]>([])
  const [auditModalVisible, setAuditModalVisible] = useState(false)
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditTrailEventNo, setAuditTrailEventNo] = useState<string>('')
  const [auditTrailList, setAuditTrailList] = useState<AuditTrail[]>([])
  const [filters, setFilters] = useState({
    status: '待核验' as string | undefined,
    keyword: ''
  })
  const [form] = Form.useForm()
  const { user } = useAuth()
  const navigate = useNavigate()

  const OVERDUE_WARNING = '批量核验通过时，逾期单据会被优先判定为失败（逾期优先于缺证据），非逾期单据继续核验。请单独处理完逾期问题后再次提交。'

  const loadHistory = async () => {
    setHistoryLoading(true)
    try {
      const data = await getBatchHistory()
      setBatchHistory(data)
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载批次历史失败')
    } finally {
      setHistoryLoading(false)
    }
  }

  const loadBatchDetail = async (batchNo: string) => {
    setDetailLoading(true)
    try {
      const data = await getBatchDetail(batchNo)
      setSelectedBatchNo(batchNo)
      setSelectedBatchDetail(data)
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载批次详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  const openHistoryModal = () => {
    setHistoryModalVisible(true)
    setSelectedBatchNo(null)
    setSelectedBatchDetail([])
    loadHistory()
  }

  const openAuditTrail = async (eventId: number, eventNo: string) => {
    setAuditLoading(true)
    setAuditTrailEventNo(eventNo)
    setAuditModalVisible(true)
    try {
      const data = await getAuditTrails(eventId)
      setAuditTrailList(data)
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载审计轨迹失败')
      setAuditTrailList([])
    } finally {
      setAuditLoading(false)
    }
  }

  const loadData = async () => {
    if (!user) return
    setLoading(true)
    try {
      const queueType = QUEUE_TYPE_MAP[user.role]
      const data = await getEvents({
        queue_type: queueType,
        status: filters.status
      })
      
      const filtered = filters.keyword 
        ? data.filter(e => 
            e.event_no.includes(filters.keyword) ||
            e.passenger_name.includes(filters.keyword) ||
            e.flight_no.includes(filters.keyword)
          )
        : data
      
      setEvents(filtered)
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载数据失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [user, filters])

  const handleBatchAction = (action: string) => {
    if (selectedRows.length === 0) {
      message.warning('请先选择要处理的事件单')
      return
    }

    const overdueCount = selectedRows.filter(e => e.is_overdue).length
    if (overdueCount > 0 && action === '核验完成') {
      message.warning(`选中单据中包含 ${overdueCount} 条逾期单据。${OVERDUE_WARNING}`)
    }

    setBatchAction(action)
    form.resetFields()
    setConfirmModalVisible(true)
  }

  const handleConfirmBatch = async (values: any) => {
    try {
      const result = await batchProcess({
        items: selectedRows.map(e => ({ event_id: e.id, version: e.version })),
        action: batchAction,
        remark: values.remark
      })
      
      setBatchResult(result)
      setResultModalVisible(true)
      setConfirmModalVisible(false)
      setSelectedRows([])
      loadData()
    } catch (error: any) {
      message.error(error.response?.data?.detail || '批量处理失败')
    }
  }

  const columns = [
    {
      title: '事件单号',
      dataIndex: 'event_no',
      key: 'event_no',
      width: 130,
      render: (text: string, record: BaggageEvent) => (
        <Space>
          {record.is_overdue && <Text type="danger" strong>⚠️</Text>}
          <a onClick={() => navigate(`/events/${record.id}`)}>{text}</a>
        </Space>
      )
    },
    {
      title: '事件类型',
      dataIndex: 'event_type',
      key: 'event_type',
      width: 100
    },
    {
      title: '旅客姓名',
      dataIndex: 'passenger_name',
      key: 'passenger_name',
      width: 100
    },
    {
      title: '航班号',
      dataIndex: 'flight_no',
      key: 'flight_no',
      width: 90
    },
    {
      title: '责任人',
      dataIndex: 'responsible_person',
      key: 'responsible_person',
      width: 90
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (text: string) => <Tag color={priorityColorMap[text]}>{text}</Tag>
    },
    {
      title: '截止时间',
      dataIndex: 'deadline',
      key: 'deadline',
      width: 150,
      render: (text: string, record: BaggageEvent) => (
        <Space>
          <span style={{ color: record.is_overdue ? 'red' : undefined }}>
            {text ? dayjs(text).format('YYYY-MM-DD HH:mm') : '-'}
          </span>
          {record.is_overdue && <Tag color="red">逾期</Tag>}
        </Space>
      )
    },
    {
      title: '当前处理人',
      dataIndex: 'current_handler',
      key: 'current_handler',
      width: 90
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (text: string) => <Tag color={statusColorMap[text]}>{text}</Tag>
    },
    {
      title: '版本',
      dataIndex: 'version',
      key: 'version',
      width: 70,
      render: (v: number) => `v${v}`
    },
    {
      title: '附件',
      dataIndex: 'attachments',
      key: 'attachments',
      width: 80,
      render: (text: string) => text ? <FileTextOutlined /> : <Text type="secondary">无</Text>
    },
    {
      title: '异常标签',
      dataIndex: 'abnormal_tags',
      key: 'abnormal_tags',
      width: 150,
      render: (text: string) => (
        text ? text.split(',').map(tag => <Tag key={tag} color="gold" style={{ marginBottom: 4 }}>{tag}</Tag>) : '-'
      )
    }
  ]

  const rowSelection = {
    selectedRowKeys: selectedRows.map(e => e.id),
    onChange: (_: React.Key[], selectedRows: BaggageEvent[]) => {
      setSelectedRows(selectedRows)
    },
    getCheckboxProps: (record: BaggageEvent) => ({
      disabled: record.status === '核验完成'
    })
  }

  const failReasonColorMap: Record<string, string> = {
    '缺证据': 'orange',
    '越权': 'red',
    '旧版本': 'purple',
    '状态冲突': 'magenta',
    '逾期': 'volcano',
    '事件单不存在': 'default'
  }

  return (
    <div>
      <Title level={3} style={{ marginTop: 0 }}>
        批量处理 - {QUEUE_TYPE_MAP[user?.role || '']}
      </Title>

      <Alert
        message="月底集中处理提示"
        description={`批量处理时系统会保留部分成功结果，失败项将区分缺证据、越权、状态冲突等原因。${OVERDUE_WARNING}`}
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card size="small">
            <Statistic title="已选择" value={selectedRows.length} />
          </Card>
        </Col>
        <Col span={18}>
          <Card size="small">
            <Space wrap>
              {user?.role !== '站点经理' && (
                <Button 
                  type="primary" 
                  icon={<CheckOutlined />}
                  onClick={() => handleBatchAction('待核验')}
                  disabled={selectedRows.length === 0}
                >
                  批量提交核验
                </Button>
              )}
              {user?.role === '站点经理' && (
                <Button 
                  type="primary" 
                  icon={<CheckOutlined />}
                  onClick={() => handleBatchAction('核验完成')}
                  disabled={selectedRows.length === 0}
                >
                  批量核验通过
                </Button>
              )}
              {user?.role !== '值机员' && (
                <Button 
                  danger 
                  icon={<CloseOutlined />}
                  onClick={() => handleBatchAction('核验失败')}
                  disabled={selectedRows.length === 0}
                >
                  批量核验驳回
                </Button>
              )}
              <Button
                icon={<HistoryOutlined />}
                onClick={openHistoryModal}
              >
                批次结果历史
              </Button>
            </Space>
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Input
            placeholder="搜索单号/旅客/航班"
            prefix={<SearchOutlined />}
            style={{ width: 200 }}
            value={filters.keyword}
            onChange={e => setFilters({ ...filters, keyword: e.target.value })}
            allowClear
          />
          <Select
            placeholder="状态筛选"
            style={{ width: 150 }}
            value={filters.status}
            onChange={value => setFilters({ ...filters, status: value })}
            allowClear
          >
            {STATUS_OPTIONS.map(opt => (
              <Option key={opt.value} value={opt.value}>{opt.label}</Option>
            ))}
          </Select>
          <Button onClick={() => setFilters({ status: '待核验', keyword: '' })}>
            重置筛选
          </Button>
          <Button type="primary" onClick={loadData}>
            刷新
          </Button>
          <Checkbox
            checked={selectedRows.length > 0 && selectedRows.length === events.filter(e => e.status !== '核验完成').length}
            onChange={e => {
              if (e.target.checked) {
                setSelectedRows(events.filter(e => e.status !== '核验完成'))
              } else {
                setSelectedRows([])
              }
            }}
          >
            全选当前页
          </Checkbox>
        </Space>
      </Card>

      <Table
        columns={columns}
        dataSource={events}
        rowKey="id"
        loading={loading}
        rowSelection={rowSelection}
        pagination={{
          pageSize: 10,
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total) => `共 ${total} 条`
        }}
        scroll={{ x: 1300 }}
      />

      <Modal
        title={
          batchAction === '核验完成' ? '批量核验通过' :
          batchAction === '核验失败' ? '批量核验驳回' : '批量提交核验'
        }
        open={confirmModalVisible}
        onCancel={() => setConfirmModalVisible(false)}
        footer={null}
        width={600}
      >
        <Alert
          message={`确认对 ${selectedRows.length} 条事件单执行「${batchAction}」操作？`}
          description={batchAction === '核验完成' ? OVERDUE_WARNING : undefined}
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
        />
        <Form form={form} layout="vertical" onFinish={handleConfirmBatch}>
          {batchAction === '核验失败' && (
            <Form.Item 
              name="remark" 
              label="退回原因说明"
              rules={[{ required: true, message: '请输入退回原因' }]}
            >
              <TextArea rows={3} placeholder="请说明批量驳回的原因" />
            </Form.Item>
          )}
          {batchAction !== '核验失败' && (
            <Form.Item name="remark" label="审计备注">
              <TextArea rows={2} placeholder="请输入审计备注（可选）" />
            </Form.Item>
          )}
          <Form.Item>
            <Space>
              <Button 
                type="primary" 
                htmlType="submit"
                danger={batchAction === '核验失败'}
              >
                确认执行
              </Button>
              <Button onClick={() => setConfirmModalVisible(false)}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="批量处理结果"
        open={resultModalVisible}
        width={1000}
        footer={[
          <Button key="close" type="primary" onClick={() => setResultModalVisible(false)}>
            关闭
          </Button>
        ]}
      >
        {batchResult && (
          <div>
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic title="批次号" value={batchResult.batch_no} />
                </Card>
              </Col>
              <Col span={4}>
                <Card size="small">
                  <Statistic title="总数" value={batchResult.total_count} />
                </Card>
              </Col>
              <Col span={4}>
                <Card size="small">
                  <Statistic 
                    title="成功" 
                    value={batchResult.success_count} 
                    valueStyle={{ color: '#52c41a' }}
                  />
                </Card>
              </Col>
              <Col span={4}>
                <Card size="small">
                  <Statistic 
                    title="失败" 
                    value={batchResult.fail_count} 
                    valueStyle={{ color: '#ff4d4f' }}
                  />
                </Card>
              </Col>
              <Col span={4}>
                <Card size="small">
                  <Statistic
                    title="逾期失败"
                    value={batchResult.results.filter(r => !r.success && r.fail_reason === '逾期').length}
                    valueStyle={{ color: '#fa541c' }}
                  />
                </Card>
              </Col>
            </Row>

            <Alert
              message="判定规则：逾期优先于缺证据"
              description={OVERDUE_WARNING}
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
            />

            <Divider />

            <Table
              size="small"
              dataSource={batchResult.results}
              rowKey="event_id"
              pagination={false}
              scroll={{ x: 1400 }}
              columns={[
                {
                  title: '事件单号',
                  dataIndex: 'event_no',
                  key: 'event_no',
                  width: 110,
                  fixed: 'left'
                },
                {
                  title: '版本号',
                  dataIndex: 'event_version',
                  key: 'event_version',
                  width: 70,
                  render: (v: number) => v ? `v${v}` : '-'
                },
                {
                  title: '处理结果',
                  dataIndex: 'success',
                  key: 'success',
                  width: 70,
                  render: (success: boolean) => success 
                    ? <Tag color="green">成功</Tag> 
                    : <Tag color="red">失败</Tag>
                },
                {
                  title: '失败原因',
                  dataIndex: 'fail_reason',
                  key: 'fail_reason',
                  width: 90,
                  render: (reason: string) => reason 
                    ? <Tag color={failReasonColorMap[reason] || 'default'}>{reason}</Tag> 
                    : '-'
                },
                {
                  title: '回退队列',
                  dataIndex: 'rollback_queue',
                  key: 'rollback_queue',
                  width: 100,
                  render: (queue: string) => queue 
                    ? <Tag color="purple">{queue}</Tag> 
                    : '-'
                },
                {
                  title: '补正责任人',
                  dataIndex: 'correction_handler',
                  key: 'correction_handler',
                  width: 110,
                  render: (handler: string, record: BatchResultItem) => handler 
                    ? `${handler}${record.correction_handler_role ? `(${record.correction_handler_role})` : ''}` 
                    : '-'
                },
                {
                  title: '异常原因',
                  dataIndex: 'abnormal_reason',
                  key: 'abnormal_reason',
                  width: 90,
                  render: (reason: string) => reason 
                    ? <Tag color="volcano">{reason}</Tag> 
                    : '-'
                },
                {
                  title: '审计备注',
                  dataIndex: 'audit_remark',
                  key: 'audit_remark',
                  width: 150,
                  render: (remark: string) => remark || '-'
                },
                {
                  title: '详细说明',
                  dataIndex: 'fail_detail',
                  key: 'fail_detail',
                  render: (detail: string) => detail || '-'
                },
                {
                  title: '操作',
                  key: 'action',
                  width: 110,
                  fixed: 'right',
                  render: (_: any, record: BatchResultItem) => (
                    <Button
                      type="link"
                      size="small"
                      icon={<HistoryOutlined />}
                      onClick={() => openAuditTrail(record.event_id, record.event_no)}
                    >
                      审计轨迹
                    </Button>
                  )
                }
              ]}
            />

            {batchResult.fail_count > 0 && (
              <Alert
                message="部分处理失败"
                description="失败的事件单不会回滚已成功的操作，请根据失败原因分别处理后再次提交。"
                type="warning"
                showIcon
                style={{ marginTop: 16 }}
              />
            )}
          </div>
        )}
      </Modal>

      <Modal
        title={
          selectedBatchNo
            ? `批次详情 - ${selectedBatchNo}`
            : '批次处理历史'
        }
        open={historyModalVisible}
        onCancel={() => setHistoryModalVisible(false)}
        width={selectedBatchNo ? 1100 : 900}
        footer={[
          selectedBatchNo ? (
            <Button
              key="back"
              onClick={() => {
                setSelectedBatchNo(null)
                setSelectedBatchDetail([])
              }}
            >
              返回批次历史
            </Button>
          ) : null,
          <Button key="close" type="primary" onClick={() => setHistoryModalVisible(false)}>
            关闭
          </Button>
        ].filter(Boolean) as any}
      >
        {!selectedBatchNo ? (
          <Table
            size="small"
            dataSource={batchHistory}
            rowKey="batch_no"
            loading={historyLoading}
            columns={[
              {
                title: '批次号',
                dataIndex: 'batch_no',
                key: 'batch_no',
                width: 160
              },
              {
                title: '操作人',
                dataIndex: 'operator',
                key: 'operator',
                width: 100,
                render: (name: string, record: BatchHistoryItem) =>
                  `${name}${record.operator_role ? `(${record.operator_role})` : ''}`
              },
              {
                title: '操作',
                dataIndex: 'action',
                key: 'action',
                width: 110,
                render: (action: string) => (
                  <Tag color={action === '核验完成' ? 'green' : action === '核验失败' ? 'red' : 'blue'}>
                    {action}
                  </Tag>
                )
              },
              {
                title: '总数',
                dataIndex: 'total_count',
                key: 'total_count',
                width: 60
              },
              {
                title: '成功',
                dataIndex: 'success_count',
                key: 'success_count',
                width: 60,
                render: (v: number) => <span style={{ color: '#52c41a', fontWeight: 600 }}>{v}</span>
              },
              {
                title: '失败',
                dataIndex: 'fail_count',
                key: 'fail_count',
                width: 60,
                render: (v: number) => v > 0 ? <span style={{ color: '#ff4d4f', fontWeight: 600 }}>{v}</span> : 0
              },
              {
                title: '审计备注',
                dataIndex: 'audit_remark',
                key: 'audit_remark',
                render: (remark: string) => remark || '-'
              },
              {
                title: '时间',
                dataIndex: 'created_at',
                key: 'created_at',
                width: 160,
                render: (t: string) => dayjs(t).format('YYYY-MM-DD HH:mm:ss')
              },
              {
                title: '操作',
                key: 'detail',
                width: 90,
                render: (_: any, record: BatchHistoryItem) => (
                  <Button type="link" size="small" onClick={() => loadBatchDetail(record.batch_no)}>
                    查看详情
                  </Button>
                )
              }
            ]}
          />
        ) : (
          <div>
            <Alert
              message="判定规则：逾期优先于缺证据"
              description={OVERDUE_WARNING}
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
            />
            <Table
              size="small"
              dataSource={selectedBatchDetail}
              rowKey="id"
              loading={detailLoading}
              pagination={{ pageSize: 10, showSizeChanger: true, showTotal: (total) => `共 ${total} 条` }}
              scroll={{ x: 1200 }}
              columns={[
                {
                  title: '事件单号',
                  dataIndex: 'event_no',
                  key: 'event_no',
                  width: 110,
                  fixed: 'left'
                },
                {
                  title: '版本号',
                  dataIndex: 'event_version',
                  key: 'event_version',
                  width: 70,
                  render: (v: number) => v ? `v${v}` : '-'
                },
                {
                  title: '处理结果',
                  dataIndex: 'success',
                  key: 'success',
                  width: 70,
                  render: (success: boolean) => success
                    ? <Tag color="green">成功</Tag>
                    : <Tag color="red">失败</Tag>
                },
                {
                  title: '失败原因',
                  dataIndex: 'fail_reason',
                  key: 'fail_reason',
                  width: 90,
                  render: (reason: string) => reason
                    ? <Tag color={failReasonColorMap[reason] || 'default'}>{reason}</Tag>
                    : '-'
                },
                {
                  title: '回退队列',
                  dataIndex: 'rollback_queue',
                  key: 'rollback_queue',
                  width: 100,
                  render: (queue: string) => queue
                    ? <Tag color="purple">{queue}</Tag>
                    : '-'
                },
                {
                  title: '补正责任人',
                  dataIndex: 'correction_handler',
                  key: 'correction_handler',
                  width: 110,
                  render: (handler: string, record: BatchResultResponse) => handler
                    ? `${handler}${record.correction_handler_role ? `(${record.correction_handler_role})` : ''}`
                    : '-'
                },
                {
                  title: '异常原因',
                  dataIndex: 'abnormal_reason',
                  key: 'abnormal_reason',
                  width: 90,
                  render: (reason: string) => reason
                    ? <Tag color="volcano">{reason}</Tag>
                    : '-'
                },
                {
                  title: '审计备注',
                  dataIndex: 'audit_remark',
                  key: 'audit_remark',
                  width: 150,
                  render: (remark: string) => remark || '-'
                },
                {
                  title: '详细说明',
                  dataIndex: 'fail_detail',
                  key: 'fail_detail',
                  render: (detail: string) => detail || '-'
                },
                {
                  title: '操作',
                  key: 'action',
                  width: 110,
                  fixed: 'right',
                  render: (_: any, record: BatchResultResponse) => (
                    <Button
                      type="link"
                      size="small"
                      icon={<HistoryOutlined />}
                      onClick={() => openAuditTrail(record.event_id, record.event_no)}
                    >
                      审计轨迹
                    </Button>
                  )
                }
              ]}
            />
          </div>
        )}
      </Modal>

      <Modal
        title={`审计轨迹 - ${auditTrailEventNo}`}
        open={auditModalVisible}
        onCancel={() => setAuditModalVisible(false)}
        width={800}
        footer={[
          <Button key="close" type="primary" onClick={() => setAuditModalVisible(false)}>
            关闭
          </Button>
        ]}
      >
        <Table
          size="small"
          loading={auditLoading}
          dataSource={auditTrailList}
          rowKey="id"
          pagination={false}
          columns={[
            {
              title: '操作',
              dataIndex: 'action',
              key: 'action',
              width: 120
            },
            {
              title: '操作人',
              dataIndex: 'operator',
              key: 'operator',
              width: 110,
              render: (name: string, record: AuditTrail) =>
                `${name}${record.operator_role ? `(${record.operator_role})` : ''}`
            },
            {
              title: '原状态',
              dataIndex: 'old_status',
              key: 'old_status',
              width: 90,
              render: (s: string) => s ? <Tag color={statusColorMap[s] || 'default'}>{s}</Tag> : '-'
            },
            {
              title: '新状态',
              dataIndex: 'new_status',
              key: 'new_status',
              width: 90,
              render: (s: string) => s ? <Tag color={statusColorMap[s] || 'default'}>{s}</Tag> : '-'
            },
            {
              title: '备注',
              dataIndex: 'remark',
              key: 'remark',
              render: (remark: string) => remark || '-'
            },
            {
              title: '时间',
              dataIndex: 'timestamp',
              key: 'timestamp',
              width: 160,
              render: (t: string) => dayjs(t).format('YYYY-MM-DD HH:mm:ss')
            }
          ]}
        />
      </Modal>
    </div>
  )
}

export default BatchProcess
