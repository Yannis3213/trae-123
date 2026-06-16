import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Layout, Button, Tag, Form, Select, Input, DatePicker, Checkbox,
  Space, Card, Empty, message, Modal, Statistic, Row, Col, Popconfirm
} from 'antd'
import {
  FileTextOutlined, LogoutOutlined, PlusOutlined, SearchOutlined,
  ReloadOutlined, WarningOutlined, ClockCircleOutlined, CheckCircleOutlined,
  ExclamationCircleOutlined, EditOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { reportApi, systemApi } from '../api'
import { getUser, logout, getRoleName, hasPermission, getStatusText, getStageText } from '../utils/auth'
import PermissionExplanation from '../components/PermissionExplanation.jsx'

const { Header, Content } = Layout
const { RangePicker } = DatePicker
const { Option } = Select
const { Meta } = Card

const statusColors = {
  '待派发': 'orange',
  '处理中': 'blue',
  '已关闭': 'green'
}

export default function ReportList({ refreshKey }) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(false)
  const [reportData, setReportData] = useState({
    pending: [],
    processing: [],
    closed: [],
    statistics: {}
  })
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [permissionExplanation, setPermissionExplanation] = useState(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [createForm] = Form.useForm()
  const [filterForm] = Form.useForm()
  const [showPermissionInfo, setShowPermissionInfo] = useState(true)

  const filtersFromUrl = useCallback(() => {
    const filters = {}
    const status = searchParams.get('status')
    const testType = searchParams.get('test_type')
    const priority = searchParams.get('priority')
    const isOverdue = searchParams.get('is_overdue')
    const evidenceMissing = searchParams.get('evidence_missing')
    const hasCorrection = searchParams.get('has_correction')
    const keyword = searchParams.get('keyword')
    if (status) filters.status = status
    if (testType) filters.test_type = testType
    if (priority) filters.priority = priority
    if (isOverdue === 'true') filters.is_overdue = true
    if (evidenceMissing === 'true') filters.evidence_missing = true
    if (hasCorrection === 'true') filters.has_correction = true
    if (keyword) filters.keyword = keyword
    return filters
  }, [searchParams])

  const currentFilters = filtersFromUrl()

  const syncFiltersToUrl = (filters) => {
    const params = {}
    if (filters.status) params.status = filters.status
    if (filters.test_type) params.test_type = filters.test_type
    if (filters.priority) params.priority = filters.priority
    if (filters.is_overdue) params.is_overdue = 'true'
    if (filters.evidence_missing) params.evidence_missing = 'true'
    if (filters.has_correction) params.has_correction = 'true'
    if (filters.keyword) params.keyword = filters.keyword
    setSearchParams(params, { replace: true })
  }

  useEffect(() => {
    const currentUser = getUser()
    setUser(currentUser)
    loadPermissionExplanation()
    const filters = filtersFromUrl()
    if (Object.keys(filters).length > 0) {
      filterForm.setFieldsValue(filters)
    }
    loadReports(filters)
  }, [])

  useEffect(() => {
    if (refreshKey > 0) {
      loadReports(currentFilters)
    }
  }, [refreshKey])

  const loadPermissionExplanation = async () => {
    try {
      const res = await systemApi.getPermissionExplanation()
      if (res.success) {
        setPermissionExplanation(res.data)
      }
    } catch (error) {
      console.error('Failed to load permission explanation:', error)
    }
  }

  const loadReports = async (filters = {}) => {
    setLoading(true)
    syncFiltersToUrl(filters)
    try {
      const params = {}
      if (filters.status) params.status = filters.status
      if (filters.test_type) params.test_type = filters.test_type
      if (filters.priority) params.priority = filters.priority
      if (filters.is_overdue !== undefined) params.is_overdue = filters.is_overdue
      if (filters.evidence_missing !== undefined) params.evidence_missing = filters.evidence_missing
      if (filters.has_correction !== undefined) params.has_correction = filters.has_correction
      if (filters.keyword) params.keyword = filters.keyword
      if (filters.date_range && filters.date_range.length === 2) {
        params.start_date = filters.date_range[0].toISOString()
        params.end_date = filters.date_range[1].toISOString()
      }

      const res = await reportApi.getList(params)
      if (res.success) {
        setReportData(res.data)
        setSelectedRowKeys([])
      }
    } catch (error) {
      console.error('Failed to load reports:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = (values) => {
    loadReports(values)
  }

  const handleReset = () => {
    filterForm.resetFields()
    loadReports({})
  }

  const handleLogout = () => {
    Modal.confirm({
      title: '确认退出',
      content: '确定要退出登录吗？',
      onOk: () => {
        logout()
        navigate('/login')
      }
    })
  }

  const handleCreateReport = async (values) => {
    try {
      const data = {
        ...values,
        deadline: values.deadline ? values.deadline.toISOString() : null,
        test_items: values.test_items || '待填写'
      }
      const res = await reportApi.create(data)
      if (res.success) {
        message.success('报告单创建成功')
        setShowCreateModal(false)
        createForm.resetFields()
        loadReports(currentFilters)
      }
    } catch (error) {
      console.error('Failed to create report:', error)
    }
  }

  const handleBatchAssign = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择要派发的报告单')
      return
    }

    Modal.confirm({
      title: '批量派发',
      content: `确定要派发选中的 ${selectedRowKeys.length} 份报告单吗？`,
      onOk: async () => {
        try {
          const res = await reportApi.batchOperation({
            report_ids: selectedRowKeys,
            action: '派发任务',
            to_status: '处理中',
            remarks: '批量派发'
          })
          if (res.success) {
            message.success(res.message)
            loadReports(currentFilters)
          }
        } catch (error) {
          console.error('Batch operation failed:', error)
        }
      }
    })
  }

  const renderReportCard = (report) => {
    const priorityText = { high: '高', normal: '中', low: '低' }
    const priorityColor = { high: 'red', normal: 'blue', low: 'green' }

    return (
      <Card
        key={report.id}
        className="report-card"
        onClick={() => navigate(`/reports/${report.id}`)}
        hoverable
      >
        <div className="report-card-header">
          <div className="report-card-title">
            <Space>
              <Checkbox
                onClick={(e) => e.stopPropagation()}
                checked={selectedRowKeys.includes(report.id)}
                onChange={(e) => {
                  if (e.target.checked) {
                    setSelectedRowKeys([...selectedRowKeys, report.id])
                  } else {
                    setSelectedRowKeys(selectedRowKeys.filter(id => id !== report.id))
                  }
                }}
              />
              {report.report_no}
            </Space>
          </div>
          <Tag color={statusColors[report.status]}>
            {getStatusText(report.status)}
          </Tag>
        </div>

        <div className="report-card-meta">
          <div><strong>项目：</strong>{report.project_name}</div>
          <div><strong>类型：</strong>{report.test_type}</div>
          <div><strong>当前阶段：</strong>{getStageText(report.current_stage)}</div>
          <div><strong>处理人：</strong>{report.current_handler_name || '未分配'}</div>
          <div><strong>创建人：</strong>{report.creator_name}</div>
          <div><strong>优先级：</strong>
            <Tag color={priorityColor[report.priority]}>
              {priorityText[report.priority]}
            </Tag>
          </div>
          <div><strong>截止日期：</strong>
            {report.deadline ? dayjs(report.deadline).format('YYYY-MM-DD') : '未设置'}
          </div>
          <div><strong>更新时间：</strong>
            {dayjs(report.updated_at).format('YYYY-MM-DD HH:mm')}
          </div>
        </div>

        <div className="report-card-tags">
          {report.is_overdue && (
            <Tag color="red" icon={<ExclamationCircleOutlined />}>已逾期</Tag>
          )}
          {report.is_near_deadline && !report.is_overdue && (
            <Tag color="orange" icon={<ClockCircleOutlined />}>临期</Tag>
          )}
          {report.evidence_missing && (
            <Tag color="red" icon={<WarningOutlined />}>缺证据</Tag>
          )}
          {report.has_correction && (
            <Tag color="blue" icon={<EditOutlined />}>
              需补正({report.correction_count})
            </Tag>
          )}
        </div>
      </Card>
    )
  }

  const renderGroup = (title, reports, icon, color) => {
    const overdueCount = reports.filter(r => r.is_overdue).length
    const nearCount = reports.filter(r => r.is_near_deadline && !r.is_overdue).length

    return (
      <div className="group-section">
        <div className="group-title" style={{ borderColor: color }}>
          {icon}
          {title}
          <span className="group-count" style={{ background: color }}>
            {reports.length}
          </span>
          {overdueCount > 0 && (
            <Tag color="red">逾期 {overdueCount}</Tag>
          )}
          {nearCount > 0 && (
            <Tag color="orange">临期 {nearCount}</Tag>
          )}
        </div>
        {reports.length === 0 ? (
          <Empty description="暂无数据" />
        ) : (
          reports.map(renderReportCard)
        )}
      </div>
    )
  }

  const { statistics } = reportData

  return (
    <Layout className="main-layout">
      <Header className="header">
        <div className="logo">
          <FileTextOutlined />
          环境检测报告单管理系统
        </div>
        <div className="user-info">
          <Space>
            <span>{user?.real_name}</span>
            <Tag color="blue">{getRoleName(user?.role)}</Tag>
            <Button
              type="text"
              icon={<LogoutOutlined />}
              onClick={handleLogout}
              style={{ color: 'white' }}
            >
              退出
            </Button>
          </Space>
        </div>
      </Header>

      <Content className="content">
        {showPermissionInfo && permissionExplanation && (
          <PermissionExplanation
            data={permissionExplanation}
            onClose={() => setShowPermissionInfo(false)}
          />
        )}

        {!showPermissionInfo && (
          <Button
            type="link"
            onClick={() => setShowPermissionInfo(true)}
            style={{ marginBottom: 16 }}
          >
            查看权限校验说明和处理流程
          </Button>
        )}

        <div className="statistics-cards">
          <div className="stat-card">
            <Statistic
              title="待派发"
              value={statistics.pending_count || 0}
              valueStyle={{ color: '#fa8c16' }}
              prefix={<ClockCircleOutlined />}
            />
          </div>
          <div className="stat-card warning">
            <Statistic
              title="处理中"
              value={statistics.processing_count || 0}
              valueStyle={{ color: '#1890ff' }}
              prefix={<WarningOutlined />}
            />
          </div>
          <div className="stat-card success">
            <Statistic
              title="已关闭"
              value={statistics.closed_count || 0}
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
            />
          </div>
          <div className="stat-card danger">
            <Statistic
              title="已逾期"
              value={statistics.overdue?.total || 0}
              valueStyle={{ color: '#f5222d' }}
              prefix={<ExclamationCircleOutlined />}
            />
          </div>
          <div className="stat-card warning">
            <Statistic
              title="临期"
              value={statistics.near_deadline || 0}
              valueStyle={{ color: '#fa8c16' }}
              prefix={<ClockCircleOutlined />}
            />
          </div>
          <div className="stat-card danger">
            <Statistic
              title="缺证据"
              value={statistics.evidence_missing || 0}
              valueStyle={{ color: '#f5222d' }}
              prefix={<WarningOutlined />}
            />
          </div>
          <div className="stat-card">
            <Statistic
              title="需补正"
              value={statistics.has_correction || 0}
              valueStyle={{ color: '#1890ff' }}
              prefix={<EditOutlined />}
            />
          </div>
          <div className="stat-card danger">
            <Statistic
              title="高优先级"
              value={statistics.high_priority || 0}
              valueStyle={{ color: '#f5222d' }}
              prefix={<ExclamationCircleOutlined />}
            />
          </div>
        </div>

        <Card className="filter-panel">
          <Form
            form={filterForm}
            layout="inline"
            onFinish={handleSearch}
          >
            <Form.Item name="status" label="状态">
              <Select placeholder="全部状态" allowClear style={{ width: 120 }}>
                <Option value="待派发">待派发</Option>
                <Option value="处理中">处理中</Option>
                <Option value="已关闭">已关闭</Option>
              </Select>
            </Form.Item>
            <Form.Item name="test_type" label="检测类型">
              <Select placeholder="全部类型" allowClear style={{ width: 120 }}>
                <Option value="废水检测">废水检测</Option>
                <Option value="大气检测">大气检测</Option>
                <Option value="医疗废水">医疗废水</Option>
                <Option value="噪声检测">噪声检测</Option>
                <Option value="土壤检测">土壤检测</Option>
                <Option value="油气检测">油气检测</Option>
                <Option value="饮用水">饮用水</Option>
                <Option value="室内空气">室内空气</Option>
              </Select>
            </Form.Item>
            <Form.Item name="priority" label="优先级">
              <Select placeholder="全部优先级" allowClear style={{ width: 100 }}>
                <Option value="high">高</Option>
                <Option value="normal">中</Option>
                <Option value="low">低</Option>
              </Select>
            </Form.Item>
            <Form.Item name="is_overdue" label="逾期" valuePropName="checked">
              <Checkbox>仅显示逾期</Checkbox>
            </Form.Item>
            <Form.Item name="evidence_missing" label="缺证据" valuePropName="checked">
              <Checkbox>仅显示缺证据</Checkbox>
            </Form.Item>
            <Form.Item name="has_correction" label="需补正" valuePropName="checked">
              <Checkbox>仅显示需补正</Checkbox>
            </Form.Item>
            <Form.Item name="keyword" label="关键词">
              <Input placeholder="报告单号/项目名称" style={{ width: 180 }} />
            </Form.Item>
            <Form.Item name="date_range" label="创建时间">
              <RangePicker />
            </Form.Item>
            <Form.Item>
              <Space>
                <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                  查询
                </Button>
                <Button onClick={handleReset} icon={<ReloadOutlined />}>
                  重置
                </Button>
              </Space>
            </Form.Item>
          </Form>
        </Card>

        <Space style={{ marginBottom: 16 }}>
          {hasPermission('创建报告单') && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setShowCreateModal(true)}
            >
              新建报告单
            </Button>
          )}
          {selectedRowKeys.length > 0 && hasPermission('派发任务') && (
            <Button onClick={handleBatchAssign}>
              批量派发 ({selectedRowKeys.length})
            </Button>
          )}
          {selectedRowKeys.length > 0 && (
            <Button onClick={() => setSelectedRowKeys([])}>
              取消选择
            </Button>
          )}
          <Button onClick={() => loadReports(currentFilters)} icon={<ReloadOutlined />}>
            刷新
          </Button>
        </Space>

        {renderGroup('待派发', reportData.pending, <ClockCircleOutlined />, '#fa8c16')}
        {renderGroup('处理中', reportData.processing, <WarningOutlined />, '#1890ff')}
        {renderGroup('已关闭', reportData.closed, <CheckCircleOutlined />, '#52c41a')}

        <Modal
          title="新建检测报告单"
          open={showCreateModal}
          onCancel={() => setShowCreateModal(false)}
          footer={null}
          width={600}
        >
          <Form
            form={createForm}
            layout="vertical"
            onFinish={handleCreateReport}
          >
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  label="报告单编号"
                  name="report_no"
                  rules={[{ required: true, message: '请输入报告单编号' }]}
                >
                  <Input placeholder="如：HJ202606009" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="样品编号"
                  name="sample_no"
                >
                  <Input placeholder="如：FS-2026-0609" />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item
              label="项目名称"
              name="project_name"
              rules={[{ required: true, message: '请输入项目名称' }]}
            >
              <Input placeholder="请输入项目名称" />
            </Form.Item>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  label="检测类型"
                  name="test_type"
                  rules={[{ required: true, message: '请选择检测类型' }]}
                >
                  <Select placeholder="请选择检测类型">
                    <Option value="废水检测">废水检测</Option>
                    <Option value="大气检测">大气检测</Option>
                    <Option value="医疗废水">医疗废水</Option>
                    <Option value="噪声检测">噪声检测</Option>
                    <Option value="土壤检测">土壤检测</Option>
                    <Option value="油气检测">油气检测</Option>
                    <Option value="饮用水">饮用水</Option>
                    <Option value="室内空气">室内空气</Option>
                  </Select>
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="优先级"
                  name="priority"
                  initialValue="normal"
                >
                  <Select>
                    <Option value="high">高</Option>
                    <Option value="normal">中</Option>
                    <Option value="low">低</Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>
            <Form.Item
              label="检测项目"
              name="test_items"
              rules={[{ required: true, message: '请输入检测项目' }]}
            >
              <Input.TextArea
                placeholder="如：pH、COD、BOD5、氨氮、总磷、总氮"
                rows={3}
              />
            </Form.Item>
            <Form.Item
              label="截止日期"
              name="deadline"
            >
              <DatePicker showTime style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              label="备注"
              name="remarks"
            >
              <Input.TextArea rows={2} placeholder="请输入备注信息" />
            </Form.Item>
            <Form.Item>
              <Space>
                <Button type="primary" htmlType="submit">
                  创建
                </Button>
                <Button onClick={() => setShowCreateModal(false)}>
                  取消
                </Button>
              </Space>
            </Form.Item>
          </Form>
        </Modal>
      </Content>
    </Layout>
  )
}
