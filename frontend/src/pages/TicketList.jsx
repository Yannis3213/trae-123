import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Table,
  Card,
  Button,
  Space,
  Tag,
  Input,
  Select,
  Row,
  Col,
  Modal,
  Form,
  message,
  Checkbox,
  Tooltip,
  Upload,
} from 'antd'
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  CheckCircleOutlined,
  RollbackOutlined,
  UploadOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { ticketApi, batchApi, userApi, attachmentApi } from '../api'
import { useAuth } from '../context/AuthContext'
import {
  TICKET_STATUS,
  TICKET_STATUS_NAME,
  TICKET_STATUS_COLOR,
  BATCH_ACTIONS,
  USER_ROLES,
} from '../constants/ticket'

const { Search } = Input
const { Option } = Select

function TicketList() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, hasRole } = useAuth()

  const [loading, setLoading] = useState(false)
  const [tickets, setTickets] = useState([])
  const [total, setTotal] = useState(0)
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 })

  const [filters, setFilters] = useState({
    status: searchParams.get('status') || undefined,
    priority: undefined,
    service_type: undefined,
    keyword: undefined,
    source: undefined,
    is_overdue: undefined,
    my_tickets: false,
  })

  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [batchModalVisible, setBatchModalVisible] = useState(false)
  const [createModalVisible, setCreateModalVisible] = useState(false)
  const [importModalVisible, setImportModalVisible] = useState(false)
  const [assignModalVisible, setAssignModalVisible] = useState(false)
  const [handlers, setHandlers] = useState([])
  const [form] = Form.useForm()
  const [batchForm] = Form.useForm()
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      setCreateModalVisible(true)
      searchParams.delete('action')
      setSearchParams(searchParams)
    }
    loadTickets()
  }, [])

  const loadTickets = async () => {
    setLoading(true)
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        ...filters,
      }
      Object.keys(params).forEach((k) => {
        if (params[k] === undefined || params[k] === '') delete params[k]
      })
      const data = await ticketApi.list(params)
      setTickets(data.items || [])
      setTotal(data.total || 0)
    } catch (e) {
      message.error('加载工单列表失败')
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

  useEffect(() => {
    loadTickets()
  }, [pagination.current, pagination.pageSize, filters])

  const getStatusColor = (status) => {
    return TICKET_STATUS_COLOR[status] || 'default'
  }

  const getPriorityColor = (priority) => {
    const colors = { high: 'red', medium: 'orange', low: 'green' }
    return colors[priority] || 'default'
  }

  const getPriorityText = (p) => ({ high: '高', medium: '中', low: '低' }[p] || '普通')

  const getSourceColor = (source) => {
    const colors = { online: 'blue', offline: 'purple', batch_import: 'cyan' }
    return colors[source] || 'default'
  }

  const columns = [
    {
      title: '工单号',
      dataIndex: 'ticket_no',
      key: 'ticket_no',
      width: 140,
      render: (text, record) => (
        <a onClick={() => navigate(`/tickets/${record.id}`)}>{text}</a>
      ),
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
    },
    {
      title: '客户姓名',
      dataIndex: 'customer_name',
      key: 'customer_name',
      width: 100,
    },
    {
      title: '服务类型',
      dataIndex: 'service_type',
      key: 'service_type',
      width: 100,
    },
    {
      title: '状态',
      dataIndex: 'status_name',
      key: 'status',
      width: 100,
      render: (text, record) => (
        <Space>
          <Tag color={getStatusColor(record.status)}>{text}</Tag>
          {record.is_overdue && <Tag color="red">逾期</Tag>}
        </Space>
      ),
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (p) => <Tag color={getPriorityColor(p)}>{getPriorityText(p)}</Tag>,
    },
    {
      title: '当前处理人',
      dataIndex: 'current_handler_name',
      key: 'current_handler',
      width: 120,
      render: (name) => name || '-',
    },
    {
      title: '来源',
      dataIndex: 'source_name',
      key: 'source',
      width: 100,
      render: (text, record) => <Tag color={getSourceColor(record.source)}>{text}</Tag>,
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 160,
      render: (t) => dayjs(t).format('YYYY-MM-DD HH:mm'),
    },
  ]

  const handleCreate = async (values) => {
    try {
      await ticketApi.create(values)
      message.success('创建工单成功')
      setCreateModalVisible(false)
      form.resetFields()
      loadTickets()
    } catch (e) {
      message.error(e.response?.data?.error || '创建工单失败')
    }
  }

  const handleBatchAssign = async () => {
    try {
      const values = await batchForm.validateFields()
      const result = await batchApi.process({
        ticket_ids: selectedRowKeys,
        action: BATCH_ACTIONS.DISPATCH,
        handler_id: values.handler_id,
        remark: values.remark,
      })
      message.success(`批量派单完成：成功 ${result.success} 条，失败 ${result.fail} 条`)
      setBatchModalVisible(false)
      setSelectedRowKeys([])
      batchForm.resetFields()
      loadTickets()
      setImportResult(result)
      Modal.info({
        title: '批量派单结果',
        width: 600,
        content: (
          <div>
            <p>共 {result.total} 条，成功 {result.success} 条，失败 {result.fail} 条</p>
            {result.results?.map((r) => (
              <div key={r.ticket_id} style={{ marginBottom: 8 }}>
                {r.success ? (
                  <Tag color="green">成功</Tag>
                ) : (
                  <Tag color="red">失败</Tag>
                )}
                {r.ticket_no} - {r.error_message || '处理成功'}
              </div>
            ))}
          </div>
        ),
      })
    } catch (e) {
      if (e.errorFields) return
      message.error(e.response?.data?.error || '批量操作失败')
    }
  }

  const handleBatchClose = async () => {
    Modal.confirm({
      title: '批量关闭工单',
      content: `确定要关闭选中的 ${selectedRowKeys.length} 条工单吗？`,
      onOk: async () => {
        try {
          const result = await batchApi.process({
            ticket_ids: selectedRowKeys,
            action: BATCH_ACTIONS.CLOSE,
          })
          message.success(`批量关闭完成：成功 ${result.success} 条，失败 ${result.fail} 条`)
          setSelectedRowKeys([])
          loadTickets()
          Modal.info({
            title: '批量关闭结果',
            width: 600,
            content: (
              <div>
                <p>共 {result.total} 条，成功 {result.success} 条，失败 {result.fail} 条</p>
                {result.results?.map((r) => (
                  <div key={r.ticket_id} style={{ marginBottom: 8 }}>
                    {r.success ? (
                      <Tag color="green">成功</Tag>
                    ) : (
                      <Tag color="red">失败</Tag>
                    )}
                    {r.ticket_no} - {r.error_message || '处理成功'}
                  </div>
                ))}
              </div>
            ),
          })
        } catch (e) {
          message.error(e.response?.data?.error || '批量关闭失败')
        }
      },
    })
  }

  const handleBatchReturn = async () => {
    Modal.confirm({
      title: '批量退回补正',
      content: `确定要退回选中的 ${selectedRowKeys.length} 条工单吗？`,
      onOk: async () => {
        try {
          const result = await batchApi.process({
            ticket_ids: selectedRowKeys,
            action: BATCH_ACTIONS.RETURN,
          })
          message.success(`批量退回完成：成功 ${result.success} 条，失败 ${result.fail} 条`)
          setSelectedRowKeys([])
          loadTickets()
        } catch (e) {
          message.error(e.response?.data?.error || '批量退回失败')
        }
      },
    })
  }

  const handleImport = async (file) => {
    setImporting(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await batchApi.import(formData)
      setImportResult(result)
      message.success(`导入完成：成功 ${result.success} 条，失败 ${result.fail} 条`)
      loadTickets()
    } catch (e) {
      message.error(e.response?.data?.error || '导入失败')
    } finally {
      setImporting(false)
    }
    return false
  }

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys) => setSelectedRowKeys(keys),
  }

  const canCreate = hasRole([
    USER_ROLES.REGISTRAR,
    USER_ROLES.SUPERVISOR,
    USER_ROLES.REVIEWER,
    USER_ROLES.DISPATCH,
  ])

  const canBatchAssign = hasRole([
    USER_ROLES.DISPATCH,
    USER_ROLES.SUPERVISOR,
    USER_ROLES.REGISTRAR,
  ])

  const canBatchClose = hasRole([
    USER_ROLES.CITY_MANAGER,
    USER_ROLES.REVIEWER,
    USER_ROLES.SUPERVISOR,
  ])

  const canBatchReturn = hasRole([
    USER_ROLES.INSPECTOR,
    USER_ROLES.SUPERVISOR,
    USER_ROLES.REVIEWER,
    USER_ROLES.CITY_MANAGER,
  ])

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} md={6}>
            <Search
              placeholder="搜索工单号、标题、客户姓名"
              allowClear
              enterButton={<SearchOutlined />}
              size="middle"
              onSearch={(value) => setFilters({ ...filters, keyword: value || undefined })}
            />
          </Col>
          <Col xs={24} sm={12} md={4}>
            <Select
              placeholder="状态筛选"
              allowClear
              style={{ width: '100%' }}
              value={filters.status}
              onChange={(v) => setFilters({ ...filters, status: v })}
            >
              <Option value={TICKET_STATUS.PENDING_DISPATCH}>{TICKET_STATUS_NAME[TICKET_STATUS.PENDING_DISPATCH]}</Option>
              <Option value={TICKET_STATUS.PROCESSING}>{TICKET_STATUS_NAME[TICKET_STATUS.PROCESSING]}</Option>
              <Option value={TICKET_STATUS.REVIEW}>{TICKET_STATUS_NAME[TICKET_STATUS.REVIEW]}</Option>
              <Option value={TICKET_STATUS.CLOSED}>{TICKET_STATUS_NAME[TICKET_STATUS.CLOSED]}</Option>
              <Option value={TICKET_STATUS.RETURNED_FOR_CORRECTION}>{TICKET_STATUS_NAME[TICKET_STATUS.RETURNED_FOR_CORRECTION]}</Option>
            </Select>
          </Col>
          <Col xs={24} sm={12} md={4}>
            <Select
              placeholder="优先级"
              allowClear
              style={{ width: '100%' }}
              value={filters.priority}
              onChange={(v) => setFilters({ ...filters, priority: v })}
            >
              <Option value="high">高</Option>
              <Option value="medium">中</Option>
              <Option value="low">低</Option>
            </Select>
          </Col>
          <Col xs={24} sm={12} md={4}>
            <Select
              placeholder="来源"
              allowClear
              style={{ width: '100%' }}
              value={filters.source}
              onChange={(v) => setFilters({ ...filters, source: v })}
            >
              <Option value="online">线上</Option>
              <Option value="offline">线下台账</Option>
              <Option value="batch_import">批量导入</Option>
            </Select>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Space>
              <Checkbox
                checked={filters.my_tickets}
                onChange={(e) => setFilters({ ...filters, my_tickets: e.target.checked })}
              >
                只看我的
              </Checkbox>
              <Checkbox
                checked={filters.is_overdue}
                onChange={(e) => setFilters({ ...filters, is_overdue: e.target.checked || undefined })}
              >
                仅逾期
              </Checkbox>
              <Tooltip title="刷新">
                <Button icon={<ReloadOutlined />} onClick={loadTickets} />
              </Tooltip>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
          <Space>
            {canCreate && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setCreateModalVisible(true)}
              >
                新建工单
              </Button>
            )}
            {canBatchAssign && selectedRowKeys.length > 0 && (
              <Button
                icon={<TeamOutlined />}
                onClick={() => {
                  loadHandlers()
                  setAssignModalVisible(true)
                }}
              >
                批量派单 ({selectedRowKeys.length})
              </Button>
            )}
            {canBatchClose && selectedRowKeys.length > 0 && (
              <Button
                icon={<CheckCircleOutlined />}
                onClick={handleBatchClose}
              >
                批量关闭 ({selectedRowKeys.length})
              </Button>
            )}
            {canBatchReturn && selectedRowKeys.length > 0 && (
              <Button
                icon={<RollbackOutlined />}
                onClick={handleBatchReturn}
              >
                批量退回 ({selectedRowKeys.length})
              </Button>
            )}
            {canCreate && (
              <Upload
                accept=".csv"
                showUploadList={false}
                beforeUpload={handleImport}
              >
                <Button icon={<UploadOutlined />} loading={importing}>
                  批量导入
                </Button>
              </Upload>
            )}
          </Space>
          <div style={{ color: '#8c8c8c' }}>
            共 {total} 条记录
          </div>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={tickets}
          loading={loading}
          rowSelection={rowSelection}
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (t) => `共 ${t} 条`,
            onChange: (page, pageSize) => setPagination({ current: page, pageSize }),
          }}
        />
      </Card>

      <Modal
        title="新建投诉工单"
        open={createModalVisible}
        onCancel={() => setCreateModalVisible(false)}
        footer={null}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreate}
        >
          <Form.Item
            name="title"
            label="投诉标题"
            rules={[{ required: true, message: '请输入投诉标题' }]}
          >
            <Input placeholder="请简要描述投诉问题" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="customer_name"
                label="客户姓名"
                rules={[{ required: true, message: '请输入客户姓名' }]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="customer_phone"
                label="客户电话"
                rules={[{ required: true, message: '请输入客户电话' }]}
              >
                <Input />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="service_type"
                label="服务类型"
                rules={[{ required: true, message: '请选择服务类型' }]}
              >
                <Select placeholder="请选择">
                  <Option value="保洁服务">保洁服务</Option>
                  <Option value="深度保洁">深度保洁</Option>
                  <Option value="月嫂服务">月嫂服务</Option>
                  <Option value="保姆服务">保姆服务</Option>
                  <Option value="家电维修">家电维修</Option>
                  <Option value="家电清洗">家电清洗</Option>
                  <Option value="老人陪护">老人陪护</Option>
                  <Option value="钟点工">钟点工</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="priority" label="优先级" initialValue="medium">
                <Select>
                  <Option value="high">高</Option>
                  <Option value="medium">中</Option>
                  <Option value="low">低</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="content"
            label="投诉详情"
            rules={[{ required: true, message: '请输入投诉详情' }]}
          >
            <Input.TextArea rows={4} placeholder="请详细描述投诉内容" />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit">
                提交
              </Button>
              <Button onClick={() => setCreateModalVisible(false)}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="批量派单"
        open={assignModalVisible}
        onCancel={() => setAssignModalVisible(false)}
        onOk={handleBatchAssign}
        okText="确认派单"
        width={500}
      >
        <Form form={batchForm} layout="vertical">
          <Form.Item
            name="handler_id"
            label="派给处理人"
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
            <Input.TextArea rows={3} />
          </Form.Item>
          <div style={{ color: '#8c8c8c', fontSize: 12 }}>
            已选择 {selectedRowKeys.length} 条工单进行批量派单
          </div>
        </Form>
      </Modal>
    </div>
  )
}

export default TicketList
