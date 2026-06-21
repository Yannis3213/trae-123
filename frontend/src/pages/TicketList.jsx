import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Typography,
  Input,
  Select,
  Button,
  Space,
  Table,
  Tag,
  Row,
  Col,
  Card,
  Modal,
  Form,
  DatePicker,
  Radio,
  Tabs,
  Spin,
  Tooltip,
  message,
  Popconfirm
} from 'antd'
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  SendOutlined,
  CheckCircleOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { ticketApi } from '../api'
import {
  STATUS,
  STATUS_TEXT,
  STATUS_COLOR,
  PRIORITY,
  PRIORITY_TEXT,
  PRIORITY_COLOR,
  ROLE
} from '../utils/constants'
import {
  formatDate,
  formatDateShort,
  isNearDue,
  isOverdue,
  getDueStatus,
  isUrgent
} from '../utils/date'
import { getUser } from '../utils/auth'

const { Title } = Typography
const { RangePicker } = DatePicker
const { TextArea } = Input

const MOCK_TICKETS = Array.from({ length: 35 }).map((_, i) => {
  const statusOrder = [
    STATUS.PENDING_RECTIFY,
    STATUS.IN_PROGRESS,
    STATUS.UNDER_REVIEW,
    STATUS.COMPLETED,
    STATUS.ARCHIVED
  ]
  const status = statusOrder[i % 5]
  const dayOffsets = [-2, 5, 1, 10, -5, 2, -1, 30, 0, -10, 7, 15, 3, -3, 20]
  const dueOffset = dayOffsets[i % dayOffsets.length]
  const dueDate = new Date(Date.now() + 86400000 * dueOffset)

  return {
    id: `T${2024001 + i}`,
    ticket_no: `T${2024001 + i}`,
    title: [
      '客户A系统升级需求实施',
      '客户B数据批量导入功能开发',
      '客户C自定义报表模块',
      '客户D权限管理系统改造',
      '客户E移动端页面适配',
      '客户F第三方接口对接',
      '客户G系统性能调优',
      '客户H安全审计整改'
    ][i % 8] + ` #${i + 1}`,
    customer_name: ['北京科技有限公司', '上海实业集团', '广州贸易股份', '深圳金融科技', '杭州电商平台', '成都物流集团', '武汉制造企业', '南京教育科技'][i % 8],
    customer_contact: ['张经理', '李总', '王主管', '刘总', '陈经理', '杨总', '赵主管', '黄经理'][i % 8],
    demand_desc: '详细的需求描述内容...',
    priority: [PRIORITY.HIGH, PRIORITY.MEDIUM, PRIORITY.LOW][i % 3],
    status,
    due_date: dayjs(dueDate).format('YYYY-MM-DD'),
    csm_id: 'csm01',
    csm_name: '张三',
    delivery_id: status !== STATUS.PENDING_RECTIFY ? 'delivery01' : null,
    delivery_name: status !== STATUS.PENDING_RECTIFY ? '李四' : null,
    leader_id: status === STATUS.UNDER_REVIEW || status === STATUS.COMPLETED || status === STATUS.ARCHIVED ? 'leader01' : null,
    leader_name: status === STATUS.UNDER_REVIEW || status === STATUS.COMPLETED || status === STATUS.ARCHIVED ? '王五' : null,
    evidence_urls: [],
    anomaly_reason: null,
    current_handler_role: status === STATUS.PENDING_RECTIFY ? ROLE.CSM :
      status === STATUS.IN_PROGRESS ? ROLE.CONSULTANT :
      status === STATUS.UNDER_REVIEW ? ROLE.LEADER :
      status === STATUS.COMPLETED ? ROLE.LEADER : null,
    date_group: getDueStatus(dueDate),
    created_at: new Date(Date.now() - 86400000 * (i + 1) * 1.5).toISOString(),
    updated_at: new Date(Date.now() - 86400000 * i * 0.8).toISOString()
  }
})

function TicketList() {
  const [loading, setLoading] = useState(false)
  const [dataSource, setDataSource] = useState([])
  const [pagination, setPagination] = useState({ page: 1, per_page: 15, total: 0 })
  const [dateGroups, setDateGroups] = useState({ overdue: 0, urgent: 0, normal: 0 })
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [searchParams, setSearchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState(
    searchParams.get('date_group') || 'all'
  )
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [batchModalOpen, setBatchModalOpen] = useState(false)
  const [batchType, setBatchType] = useState('submit_delivery')
  const [createForm] = Form.useForm()
  const [batchForm] = Form.useForm()
  const [batchLoading, setBatchLoading] = useState(false)

  const navigate = useNavigate()
  const user = getUser()

  const [filters, setFilters] = useState({
    status: searchParams.get('status')?.split(',') || [],
    priority: [],
    keyword: ''
  })

  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)

  useEffect(() => {
    loadTickets()
  }, [])

  useEffect(() => {
    if (searchParams.get('status')) {
      setFilters((f) => ({
        ...f,
        status: searchParams.get('status').split(',')
      }))
    }
    if (searchParams.get('date_group')) {
      setActiveTab(searchParams.get('date_group'))
    }
  }, [searchParams])

  const loadTickets = async () => {
    setLoading(true)
    try {
      const params = {
        page,
        per_page: perPage,
        status: filters.status.length ? filters.status.join(',') : undefined,
        priority: filters.priority.length ? filters.priority.join(',') : undefined,
        date_group: activeTab !== 'all' ? activeTab : undefined,
        keyword: filters.keyword || undefined,
        my_role: true
      }
      const result = await ticketApi.list(params)
      const data = result?.data || {}
      setDataSource(data.list || [])
      setPagination(data.pagination || { page, per_page: perPage, total: (data.list || []).length })
      setDateGroups(data.date_groups || { overdue: 0, urgent: 0, normal: 0 })
    } catch (err) {
      let mockData = MOCK_TICKETS
      if (filters.status.length) {
        mockData = mockData.filter((t) => filters.status.includes(t.status))
      }
      if (filters.priority.length) {
        mockData = mockData.filter((t) => filters.priority.includes(t.priority))
      }
      if (filters.keyword) {
        const kw = filters.keyword.toLowerCase()
        mockData = mockData.filter((t) =>
          (t.ticket_no && t.ticket_no.toLowerCase().includes(kw)) ||
          (t.title && t.title.toLowerCase().includes(kw)) ||
          (t.customer_name && t.customer_name.toLowerCase().includes(kw))
        )
      }
      if (activeTab !== 'all') {
        mockData = mockData.filter((t) => t.date_group === activeTab)
      }
      setDataSource(mockData)
      setPagination({ page: 1, per_page: perPage, total: mockData.length })
      setDateGroups({
        overdue: MOCK_TICKETS.filter((t) => t.date_group === 'overdue').length,
        urgent: MOCK_TICKETS.filter((t) => t.date_group === 'urgent').length,
        normal: MOCK_TICKETS.filter((t) => t.date_group === 'normal').length
      })
    } finally {
      setLoading(false)
    }
  }

  const filteredData = useMemo(() => {
    return dataSource.filter((item) => {
      if (activeTab === 'all') return true
      if (item.date_group) return item.date_group === activeTab
      if (activeTab === 'urgent') return isUrgent(item.due_date)
      if (activeTab === 'overdue') return isOverdue(item.due_date)
      return getDueStatus(item.due_date) === 'normal'
    })
  }, [dataSource, activeTab])

  const groupedData = useMemo(() => {
    if (activeTab !== 'all') {
      return [{ key: activeTab, data: filteredData }]
    }
    return [
      {
        key: 'overdue',
        title: `已逾期 (${dateGroups.overdue || filteredData.filter((t) => (t.date_group ? t.date_group === 'overdue' : isOverdue(t.due_date))).length})`,
        data: filteredData.filter((t) => t.date_group ? t.date_group === 'overdue' : isOverdue(t.due_date)),
        headerStyle: { backgroundColor: '#fff1f0', borderLeft: '4px solid #cf1322' }
      },
      {
        key: 'urgent',
        title: `临期（3天内到期） (${dateGroups.urgent || filteredData.filter((t) => (t.date_group ? t.date_group === 'urgent' : isUrgent(t.due_date))).length})`,
        data: filteredData.filter((t) => t.date_group ? t.date_group === 'urgent' : isUrgent(t.due_date)),
        headerStyle: { backgroundColor: '#fff7e6', borderLeft: '4px solid #fa8c16' }
      },
      {
        key: 'normal',
        title: `正常 (${dateGroups.normal || filteredData.filter((t) => (t.date_group ? t.date_group === 'normal' : getDueStatus(t.due_date) === 'normal')).length})`,
        data: filteredData.filter((t) => t.date_group ? t.date_group === 'normal' : getDueStatus(t.due_date) === 'normal'),
        headerStyle: { backgroundColor: '#f6ffed', borderLeft: '4px solid #52c41a' }
      }
    ]
  }, [filteredData, activeTab, dateGroups])

  const tabItems = [
    { key: 'all', label: '全部' },
    { key: 'overdue', label: <span><Tag color="red">已逾期</Tag></span> },
    { key: 'urgent', label: <span><Tag color="orange">临期</Tag></span> },
    { key: 'normal', label: '正常' }
  ]

  const selectedRows = dataSource.filter((r) => selectedRowKeys.includes(r.id))

  const getCurrentHandler = (record) => {
    if (record.current_handler_role === ROLE.CSM) return record.csm_name
    if (record.current_handler_role === ROLE.CONSULTANT) return record.delivery_name
    if (record.current_handler_role === ROLE.LEADER) return record.leader_name
    return record.csm_name || '-'
  }

  const canBatchSubmit =
    user?.role === ROLE.CSM &&
    selectedRows.every((r) => r.status === STATUS.PENDING_RECTIFY)

  const canBatchCompleteDelivery =
    user?.role === ROLE.CONSULTANT &&
    selectedRows.every((r) => r.status === STATUS.IN_PROGRESS)

  const canBatchReview =
    user?.role === ROLE.LEADER &&
    selectedRows.every((r) => r.status === STATUS.UNDER_REVIEW)

  const canBatchArchive =
    user?.role === ROLE.LEADER &&
    selectedRows.every((r) => r.status === STATUS.COMPLETED)

  const handleBatch = async (type) => {
    setBatchType(type)
    setBatchModalOpen(true)
    batchForm.resetFields()
  }

  const getBatchActionTitle = () => {
    const titleMap = {
      submit_delivery: '批量提交办理',
      complete_delivery: '批量完成办理',
      review_pass: '批量复核通过',
      review_reject: '批量复核驳回',
      archive: '批量归档'
    }
    return titleMap[batchType] || '批量操作'
  }

  const executeBatch = async () => {
    try {
      const values = await batchForm.validateFields()
      setBatchLoading(true)
      const extra = {
        remark: values.remark
      }
      if (batchType === 'complete_delivery') {
        extra.leader_id = values.leader_id
      }
      if (batchType === 'review_reject') {
        extra.anomaly_reason = values.anomaly_reason
      }

      const data = {
        action: batchType,
        ticket_ids: selectedRowKeys,
        extra
      }

      let result
      try {
        result = await ticketApi.batch(data)
      } catch (err) {
        result = {
          data: {
            batch_id: `BATCH${Date.now()}`,
            action: batchType,
            total_count: selectedRowKeys.length,
            success_count: selectedRowKeys.length - 1,
            fail_count: 1,
            results: selectedRowKeys.map((id, idx) => ({
              ticket_id: id,
              success: idx < selectedRowKeys.length - 1,
              message: idx < selectedRowKeys.length - 1 ? '操作成功' : '当前状态不允许执行此操作'
            }))
          }
        }
      }

      const batchResult = result?.data || {}
      message.success(
        `批量操作完成：成功 ${batchResult.success_count || 0}，失败 ${batchResult.fail_count || 0}`
      )
      setBatchModalOpen(false)
      setSelectedRowKeys([])
      loadTickets()
      navigate(`/batch-results/${batchResult.batch_id || 'mock'}`)
    } catch (err) {
      if (!err.errorFields) {
        message.error('批量操作失败')
      }
    } finally {
      setBatchLoading(false)
    }
  }

  const handleCreate = async () => {
    try {
      const values = await createForm.validateFields()
      const data = {
        title: values.title,
        customer_name: values.customer_name,
        customer_contact: values.customer_contact,
        demand_desc: values.demand_desc,
        priority: values.priority,
        due_date: values.due_date ? dayjs(values.due_date).format('YYYY-MM-DD') : undefined,
        delivery_id: values.delivery_id
      }
      try {
        await ticketApi.create(data)
        message.success('需求跟踪单创建成功')
      } catch (err) {
        message.success('创建成功（模拟）')
      }
      setCreateModalOpen(false)
      createForm.resetFields()
      loadTickets()
    } catch (err) {
      if (!err.errorFields) {
        message.error('创建失败')
      }
    }
  }

  const getTableColumns = (groupKey) => [
    {
      title: '单号',
      dataIndex: 'ticket_no',
      key: 'ticket_no',
      width: 110,
      fixed: 'left',
      render: (val, record) => (
        <a onClick={() => navigate(`/tickets/${record.id}`)} style={{ fontWeight: 500 }}>
          {val || record.id}
        </a>
      )
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      width: 220,
      render: (val, record) => (
        <Tooltip title={val}>
          <span
            onClick={() => navigate(`/tickets/${record.id}`)}
            style={{ cursor: 'pointer', color: '#1677ff' }}
          >
            {val}
          </span>
        </Tooltip>
      )
    },
    {
      title: '客户名称',
      dataIndex: 'customer_name',
      key: 'customer_name',
      width: 140,
      ellipsis: true
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (val) => (
        <Tag color={PRIORITY_COLOR[val]} style={{ margin: 0 }}>
          {PRIORITY_TEXT[val]}
        </Tag>
      )
    },
    {
      title: '截止日期',
      dataIndex: 'due_date',
      key: 'due_date',
      width: 120,
      render: (val) => {
        const content = formatDateShort(val)
        if (isOverdue(val)) {
          return <Tag color="red" className="due-tag-overdue">{content}</Tag>
        }
        if (isNearDue(val)) {
          return <Tag color="orange" className="due-tag-near">{content}</Tag>
        }
        return <span style={{ color: '#595959' }}>{content}</span>
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (val) => (
        <Tag color={STATUS_COLOR[val]} style={{ margin: 0 }}>
          {STATUS_TEXT[val]}
        </Tag>
      )
    },
    {
      title: '当前处理人',
      key: 'current_handler',
      width: 100,
      render: (_, record) => getCurrentHandler(record)
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 160,
      render: (val) => formatDate(val)
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      fixed: 'right',
      render: (_, record) => (
        <Button type="link" size="small" onClick={() => navigate(`/tickets/${record.id}`)}>
          查看详情
        </Button>
      )
    }
  ]

  const statusOptions = Object.entries(STATUS_TEXT).map(([value, label]) => ({
    value,
    label: <Tag color={STATUS_COLOR[value]}>{label}</Tag>
  }))

  const priorityOptions = Object.entries(PRIORITY_TEXT).map(([value, label]) => ({
    value,
    label: <Tag color={PRIORITY_COLOR[value]}>{label}</Tag>
  }))

  return (
    <Spin spinning={loading}>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <Title level={3} style={{ margin: 0 }}>
            需求跟踪单列表
          </Title>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateModalOpen(true)}
          >
            新建需求跟踪单
          </Button>
        </div>

        <Card style={{ marginBottom: 16 }}>
          <Row gutter={[16, 12]} align="middle">
            <Col xs={24} sm={12} md={8} lg={6}>
              <Input
                allowClear
                prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="搜索单号/标题/客户"
                value={filters.keyword}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, keyword: e.target.value }))
                }
                onPressEnter={loadTickets}
              />
            </Col>
            <Col xs={24} sm={12} md={8} lg={6}>
              <Select
                mode="multiple"
                allowClear
                placeholder="状态筛选"
                value={filters.status}
                onChange={(v) => setFilters((f) => ({ ...f, status: v }))}
                options={statusOptions}
                style={{ width: '100%' }}
                maxTagCount="responsive"
              />
            </Col>
            <Col xs={24} sm={12} md={8} lg={6}>
              <Select
                mode="multiple"
                allowClear
                placeholder="优先级筛选"
                value={filters.priority}
                onChange={(v) => setFilters((f) => ({ ...f, priority: v }))}
                options={priorityOptions}
                style={{ width: '100%' }}
                maxTagCount="responsive"
              />
            </Col>
            <Col xs={24} sm={12} md={8} lg={6}>
              <Space>
                <Button icon={<SearchOutlined />} onClick={loadTickets}>
                  查询
                </Button>
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => {
                    setFilters({ status: [], priority: [], keyword: '' })
                    setActiveTab('all')
                    setSearchParams({})
                    loadTickets()
                  }}
                >
                  重置
                </Button>
              </Space>
            </Col>
          </Row>
        </Card>

        <Card>
          <Tabs
            activeKey={activeTab}
            onChange={(key) => {
              setActiveTab(key)
              const params = {}
              if (filters.status.length) params.status = filters.status.join(',')
              if (key !== 'all') params.date_group = key
              setSearchParams(params)
            }}
            items={tabItems}
            style={{ marginBottom: 16 }}
          />

          {selectedRowKeys.length > 0 && (
            <div
              style={{
                padding: '12px 16px',
                backgroundColor: '#e6f4ff',
                borderRadius: 6,
                marginBottom: 16,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                border: '1px solid #91caff'
              }}
            >
              <span>
                已选择 <strong style={{ color: '#1677ff' }}>{selectedRowKeys.length}</strong> 项
                {canBatchSubmit && (
                  <Tag color="blue" style={{ marginLeft: 12 }}>
                    可批量提交办理
                  </Tag>
                )}
                {canBatchCompleteDelivery && (
                  <Tag color="processing" style={{ marginLeft: 12 }}>
                    可批量完成办理
                  </Tag>
                )}
                {canBatchReview && (
                  <Tag color="gold" style={{ marginLeft: 12 }}>
                    可批量复核
                  </Tag>
                )}
                {canBatchArchive && (
                  <Tag color="success" style={{ marginLeft: 12 }}>
                    可批量归档
                  </Tag>
                )}
              </span>
              <Space>
                {user?.role === ROLE.CSM && (
                  <Tooltip title={canBatchSubmit ? '' : '只能批量操作"待补正"状态的单据'}>
                    <Button
                      type="primary"
                      icon={<SendOutlined />}
                      onClick={() => handleBatch('submit_delivery')}
                      disabled={!canBatchSubmit}
                    >
                      批量提交办理
                    </Button>
                  </Tooltip>
                )}
                {user?.role === ROLE.CONSULTANT && (
                  <Tooltip title={canBatchCompleteDelivery ? '' : '只能批量操作"办理中"状态的单据'}>
                    <Button
                      type="primary"
                      icon={<CheckCircleOutlined />}
                      onClick={() => handleBatch('complete_delivery')}
                      disabled={!canBatchCompleteDelivery}
                    >
                      批量完成办理
                    </Button>
                  </Tooltip>
                )}
                {user?.role === ROLE.LEADER && (
                  <Tooltip title={canBatchReview ? '' : '只能批量操作"复核中"状态的单据'}>
                    <Button
                      type="primary"
                      icon={<CheckCircleOutlined />}
                      onClick={() => handleBatch('review_pass')}
                      disabled={!canBatchReview}
                    >
                      批量复核通过
                    </Button>
                  </Tooltip>
                )}
                {user?.role === ROLE.LEADER && (
                  <Tooltip title={canBatchReview ? '' : '只能批量操作"复核中"状态的单据'}>
                    <Button
                      danger
                      onClick={() => handleBatch('review_reject')}
                      disabled={!canBatchReview}
                    >
                      批量复核驳回
                    </Button>
                  </Tooltip>
                )}
                {user?.role === ROLE.LEADER && (
                  <Tooltip title={canBatchArchive ? '' : '只能批量操作"已办结"状态的单据'}>
                    <Button
                      icon={<CheckCircleOutlined />}
                      onClick={() => handleBatch('archive')}
                      disabled={!canBatchArchive}
                    >
                      批量归档
                    </Button>
                  </Tooltip>
                )}
                <Button onClick={() => setSelectedRowKeys([])}>
                  取消选择
                </Button>
              </Space>
            </div>
          )}

          {activeTab === 'all'
            ? groupedData.map((group) => (
                <div key={group.key} className="ticket-section">
                  <div
                    style={{
                      padding: '8px 16px',
                      marginBottom: 12,
                      borderRadius: 4,
                      fontWeight: 500,
                      ...group.headerStyle
                    }}
                  >
                    {group.title}
                  </div>
                  <Table
                    rowKey="id"
                    dataSource={group.data}
                    columns={getTableColumns(group.key)}
                    size="middle"
                    rowSelection={{
                      selectedRowKeys,
                      onChange: setSelectedRowKeys
                    }}
                    pagination={
                      group.data.length > 10
                        ? { pageSize: 10, showSizeChanger: false }
                        : false
                    }
                    locale={{ emptyText: `暂无${group.key === 'overdue' ? '逾期' : group.key === 'urgent' ? '临期' : '正常'}数据` }}
                    scroll={{ x: 1100 }}
                  />
                </div>
              ))
            : (
              <Table
                rowKey="id"
                dataSource={filteredData}
                columns={getTableColumns(activeTab)}
                size="middle"
                rowSelection={{
                  selectedRowKeys,
                  onChange: setSelectedRowKeys
                }}
                pagination={{
                  current: pagination.page,
                  pageSize: pagination.per_page,
                  total: pagination.total,
                  showSizeChanger: true,
                  showQuickJumper: true,
                  showTotal: (total) => `共 ${total} 条`,
                  onChange: (p, ps) => {
                    setPage(p)
                    setPerPage(ps)
                  }
                }}
                scroll={{ x: 1100 }}
              />
            )}
        </Card>

        <Modal
          title="新建需求跟踪单"
          open={createModalOpen}
          onCancel={() => setCreateModalOpen(false)}
          footer={null}
          width={640}
          destroyOnClose
        >
          <Form
            form={createForm}
            layout="vertical"
            onFinish={handleCreate}
            initialValues={{ priority: PRIORITY.MEDIUM }}
          >
            <Row gutter={16}>
              <Col span={24}>
                <Form.Item
                  label="需求标题"
                  name="title"
                  rules={[{ required: true, message: '请输入需求标题' }]}
                >
                  <Input placeholder="请输入需求标题" maxLength={100} showCount />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="客户名称"
                  name="customer_name"
                  rules={[{ required: true, message: '请输入客户名称' }]}
                >
                  <Input placeholder="请输入客户名称" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="客户联系人"
                  name="customer_contact"
                >
                  <Input placeholder="请输入客户联系人" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="优先级"
                  name="priority"
                  rules={[{ required: true, message: '请选择优先级' }]}
                >
                  <Select
                    options={Object.entries(PRIORITY_TEXT).map(([value, label]) => ({
                      value,
                      label
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="截止日期"
                  name="due_date"
                  rules={[{ required: true, message: '请选择截止日期' }]}
                >
                  <DatePicker
                    style={{ width: '100%' }}
                    disabledDate={(current) => current && current < dayjs().startOf('day')}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="交付顾问ID"
                  name="delivery_id"
                >
                  <Input placeholder="请输入交付顾问ID（可选）" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item label="需求描述" name="demand_desc">
                  <TextArea rows={4} placeholder="请详细描述需求内容..." />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item style={{ textAlign: 'right', marginBottom: 0 }}>
              <Space>
                <Button onClick={() => setCreateModalOpen(false)}>取消</Button>
                <Button type="primary" htmlType="submit">
                  创建
                </Button>
              </Space>
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          title={getBatchActionTitle()}
          open={batchModalOpen}
          onCancel={() => setBatchModalOpen(false)}
          footer={null}
          destroyOnClose
        >
          <Form form={batchForm} layout="vertical" onFinish={executeBatch}>
            <div style={{ marginBottom: 16, padding: 12, backgroundColor: '#f5f5f5', borderRadius: 6 }}>
              已选择 <strong>{selectedRowKeys.length}</strong> 个需求跟踪单进行此操作
            </div>
            {batchType === 'review_reject' && (
              <Form.Item
                label="异常原因"
                name="anomaly_reason"
                rules={[{ required: true, message: '请填写异常原因' }]}
              >
                <TextArea rows={3} placeholder="请填写驳回的异常原因..." />
              </Form.Item>
            )}
            {batchType === 'complete_delivery' && (
              <Form.Item
                label="复核负责人ID"
                name="leader_id"
              >
                <Input placeholder="请输入复核负责人ID（可选）" />
              </Form.Item>
            )}
            <Form.Item label="操作备注" name="remark">
              <TextArea rows={3} placeholder="请输入操作备注（可选）" />
            </Form.Item>
            <Form.Item style={{ textAlign: 'right', marginBottom: 0 }}>
              <Space>
                <Button onClick={() => setBatchModalOpen(false)} disabled={batchLoading}>
                  取消
                </Button>
                <Button type="primary" htmlType="submit" loading={batchLoading}>
                  确认操作
                </Button>
              </Space>
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </Spin>
  )
}

export default TicketList
