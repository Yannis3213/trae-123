import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Layout, Button, Tag, Space, Card, Descriptions, Timeline,
  Modal, Form, Input, Select, message, Divider, Alert,
  Upload, Table, Empty, Popconfirm, Row, Col, Statistic
} from 'antd'
import {
  ArrowLeftOutlined, FileTextOutlined, LogoutOutlined,
  UploadOutlined, CheckCircleOutlined, CloseCircleOutlined,
  EditOutlined, SaveOutlined, WarningOutlined,
  ExclamationCircleOutlined, ClockCircleOutlined, PaperClipOutlined,
  ExperimentOutlined, FileSearchOutlined, FileDoneOutlined,
  DeleteOutlined, DownloadOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { reportApi, systemApi } from '../api'
import {
  getUser, logout, getRoleName, hasPermission,
  getStatusText, getStageText, getToken
} from '../utils/auth'
import PermissionExplanation from '../components/PermissionExplanation.jsx'
import { useRefresh } from '../App.jsx'

const { Header, Content } = Layout
const { TextArea } = Input
const { Option } = Select
const { Dragger } = Upload

const statusColors = {
  '待派发': 'orange',
  '处理中': 'blue',
  '已关闭': 'green'
}

const priorityText = { high: '高', normal: '中', low: '低' }
const priorityColor = { high: 'red', normal: 'blue', low: 'green' }

export default function ReportDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { triggerRefresh } = useRefresh()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(false)
  const [uploadLoading, setUploadLoading] = useState(false)
  const [report, setReport] = useState(null)
  const [permissionExplanation, setPermissionExplanation] = useState(null)
  const [showPermissionInfo, setShowPermissionInfo] = useState(true)
  const [showTransitionModal, setShowTransitionModal] = useState(false)
  const [transitionType, setTransitionType] = useState(null)
  const [transitionForm] = Form.useForm()
  const [showCorrectionModal, setShowCorrectionModal] = useState(false)
  const [correctionForm] = Form.useForm()
  const [correctionTrace, setCorrectionTrace] = useState(null)

  useEffect(() => {
    const currentUser = getUser()
    setUser(currentUser)
    loadReport()
    loadPermissionExplanation()
  }, [id])

  const loadReport = async () => {
    setLoading(true)
    try {
      const res = await reportApi.getDetail(id)
      if (res.success) {
        setReport(res.data)
      }
    } catch (error) {
      console.error('Failed to load report:', error)
    } finally {
      setLoading(false)
    }
  }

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

  const getAvailableActions = () => {
    if (!report || report.status === '已关闭') return []

    const actions = []
    const currentStage = report.current_stage || '登记'

    if (report.status === '待派发' && hasPermission('派发任务', '登记')) {
      actions.push({
        actionType: 'assign',
        label: '派发任务',
        action: '派发任务',
        to_status: '处理中',
        stage: '实验检测',
        icon: <FileTextOutlined />,
        buttonType: 'primary'
      })
    }

    if (currentStage === '实验检测' && hasPermission('录入检测数据', '实验检测')) {
      actions.push({
        actionType: 'submit_test_data',
        label: '录入检测数据',
        action: '录入检测数据',
        to_status: '处理中',
        stage: '实验检测',
        icon: <ExperimentOutlined />,
        buttonType: 'primary'
      })
    }

    if (currentStage === '数据复核' && hasPermission('复核通过', '数据复核')) {
      actions.push({
        actionType: 'approve',
        label: '复核通过',
        action: '复核通过',
        to_status: '处理中',
        stage: '数据复核',
        icon: <CheckCircleOutlined />,
        buttonType: 'primary'
      })
    }

    if (currentStage === '数据复核' && hasPermission('退回补正', '数据复核')) {
      actions.push({
        actionType: 'reject',
        label: '退回补正',
        action: '退回补正',
        to_status: '处理中',
        stage: '数据复核',
        icon: <CloseCircleOutlined />,
        buttonType: 'danger'
      })
    }

    if (report.evidence_missing && hasPermission('补正后重新提交', '实验检测')) {
      actions.push({
        actionType: 'resubmit',
        label: '补正后重新提交',
        action: '补正后重新提交',
        to_status: '处理中',
        stage: '数据复核',
        icon: <EditOutlined />,
        buttonType: 'primary'
      })
    }

    if (currentStage === '报告出具' && hasPermission('出具报告', '报告出具')) {
      actions.push({
        actionType: 'issue',
        label: '出具报告',
        action: '出具报告',
        to_status: '已关闭',
        stage: '报告出具',
        icon: <FileDoneOutlined />,
        buttonType: 'primary'
      })
    }

    return actions
  }

  const openTransitionModal = (actionConfig) => {
    setTransitionType(actionConfig.actionType)
    transitionForm.setFieldsValue({
      action: actionConfig.action,
      to_status: actionConfig.to_status,
      stage: actionConfig.stage
    })
    setShowTransitionModal(true)
  }

  const openCorrectionModal = (trace) => {
    setCorrectionTrace(trace)
    correctionForm.setFieldsValue({
      action: '补正后重新提交',
      to_status: '处理中',
      stage: '数据复核',
      correction_content: '',
      test_data: report.test_data
    })
    setShowCorrectionModal(true)
  }

  const handleTransition = async (values) => {
    try {
      const requestData = {
        ...values
      }

      const res = await reportApi.transition(id, requestData)
      if (res.success) {
        message.success(`${values.action}操作成功`)
        setShowTransitionModal(false)
        setShowCorrectionModal(false)
        transitionForm.resetFields()
        correctionForm.resetFields()
        loadReport()
        triggerRefresh()
      }
    } catch (error) {
      console.error('Transition failed:', error)
    }
  }

  const handleCorrection = async (values) => {
    try {
      const requestData = {
        ...values,
        action: '补正后重新提交',
        to_status: '处理中',
        stage: '数据复核'
      }

      const res = await reportApi.transition(id, requestData)
      if (res.success) {
        message.success('补正提交成功')
        setShowCorrectionModal(false)
        correctionForm.resetFields()
        loadReport()
        triggerRefresh()
      }
    } catch (error) {
      console.error('Correction failed:', error)
    }
  }

  const renderTraceItem = (trace) => {
    const isCorrectionNeeded = trace.action === '退回补正' &&
      report.evidence_missing &&
      hasPermission('补正后重新提交')

    return {
      color: trace.action.includes('退回') ? 'red' :
        trace.action.includes('补正') ? 'blue' :
        trace.action.includes('出具') ? 'green' : 'blue',
      children: (
        <div>
          <div className="trace-action">
            {trace.action}
            {isCorrectionNeeded && (
              <Button
                size="small"
                type="primary"
                style={{ marginLeft: 12 }}
                onClick={() => openCorrectionModal(trace)}
              >
                <EditOutlined /> 补正
              </Button>
            )}
          </div>
          <div className="trace-meta">
            {trace.operator_name} · {trace.stage && `${trace.stage} · `}
            {dayjs(trace.created_at).format('YYYY-MM-DD HH:mm:ss')}
          </div>
          {trace.remarks && (
            <div style={{ marginTop: 4, color: '#595959', fontSize: 13 }}>
              {trace.remarks}
            </div>
          )}
          {trace.fail_reason && (
            <div className="trace-fail-reason">
              <strong>退回原因：</strong>{trace.fail_reason}
            </div>
          )}
          {trace.correction_content && (
            <div className="trace-correction">
              <strong>补正要求/内容：</strong>{trace.correction_content}
            </div>
          )}
        </div>
      )
    }
  }

  const uploadProps = {
    name: 'file',
    action: '/api/upload',
    headers: {
      authorization: `Bearer ${getToken()}`
    },
    data: {
      report_id: id
    },
    customRequest: async ({ file, onSuccess, onError }) => {
      try {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('report_id', id)
        formData.append('description', file.name)

        const response = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${getToken()}`
          },
          body: formData
        })

        const result = await response.json()

        if (result.success) {
          onSuccess(result, file)
        } else {
          const errorCode = result.error_code || 'UNKNOWN'
          const errorMessage = result.message || '上传失败'
          const error = new Error(errorMessage)
          error.error_code = errorCode
          onError(error)
        }
      } catch (err) {
        onError(err)
      }
    },
    onChange(info) {
      const { status } = info.file
      if (status === 'uploading') {
        setUploadLoading(true)
      }
      if (status === 'done') {
        message.success(`${info.file.name} 上传成功`)
        setUploadLoading(false)
        loadReport()
        triggerRefresh()
      } else if (status === 'error') {
        setUploadLoading(false)
        const err = info.file.error
        const errorCode = err?.error_code
        if (errorCode === 'PERMISSION_DENIED') {
          message.error(`${info.file.name} 上传被拒绝：${err.message || '权限不足'}`)
        } else if (errorCode === 'NOT_FOUND') {
          message.error(`${info.file.name} 上传失败：${err.message || '报告单不存在'}`)
        } else {
          message.error(`${info.file.name} 上传错误：${err?.message || '未知错误，请重试'}`)
        }
      }
    },
  }

  const handleDeleteAttachment = async (attachmentId) => {
    try {
      const res = await reportApi.deleteAttachment(id, attachmentId)
      if (res.success) {
        message.success('删除成功')
        loadReport()
        triggerRefresh()
      }
    } catch (error) {
      console.error('Delete attachment failed:', error)
      const errorCode = error?.error_code
      if (errorCode === 'PERMISSION_DENIED') {
        message.error(`删除被拒绝：${error.message || '权限不足'}`)
      } else if (errorCode === 'NOT_FOUND') {
        message.error(`删除失败：${error.message || '附件或报告单不存在'}`)
      } else {
        message.error(`删除错误：${error?.message || '未知错误，请重试'}`)
      }
    }
  }

  const availableActions = getAvailableActions()

  if (!report) {
    return (
      <Layout className="main-layout">
        <Content className="content">
          <Empty description="加载中..." />
        </Content>
      </Layout>
    )
  }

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
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate('/')}
          style={{ marginBottom: 16 }}
        >
          返回列表
        </Button>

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

        {report.is_overdue && (
          <Alert
            message="已逾期"
            description={`该检测报告单已超过截止日期 ${dayjs(report.deadline).format('YYYY-MM-DD')}，请尽快处理！`}
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        {report.is_near_deadline && !report.is_overdue && (
          <Alert
            message="临期提醒"
            description={`该检测报告单将于 ${dayjs(report.deadline).format('YYYY-MM-DD')} 到期，请抓紧处理！`}
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        {report.evidence_missing && (
          <Alert
            message="证据不齐全"
            description={report.fail_reason || '存在需要补正的内容，请及时处理'}
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            action={
              hasPermission('补正后重新提交') && (
                <Button
                  size="small"
                  type="primary"
                  onClick={() => {
                    const lastReject = [...report.traces].reverse().find(t => t.action === '退回补正')
                    if (lastReject) {
                      openCorrectionModal(lastReject)
                    }
                  }}
                >
                  <EditOutlined /> 立即补正
                </Button>
              )
            }
          />
        )}

        <div className="detail-page">
          <div className="detail-main">
            <Card
              title={
                <Space>
                  <FileTextOutlined />
                  {report.report_no} - {report.project_name}
                  <Tag color={statusColors[report.status]}>
                    {getStatusText(report.status)}
                  </Tag>
                  {report.current_stage && (
                    <Tag color="geekblue">
                      {getStageText(report.current_stage)}
                    </Tag>
                  )}
                </Space>
              }
              style={{ marginBottom: 24 }}
            >
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="项目名称">{report.project_name}</Descriptions.Item>
                <Descriptions.Item label="检测类型">{report.test_type}</Descriptions.Item>
                <Descriptions.Item label="样品编号">{report.sample_no || '-'}</Descriptions.Item>
                <Descriptions.Item label="优先级">
                  <Tag color={priorityColor[report.priority]}>
                    {priorityText[report.priority]}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="检测项目">{report.test_items}</Descriptions.Item>
                <Descriptions.Item label="截止日期">
                  <Space>
                    {report.deadline ? dayjs(report.deadline).format('YYYY-MM-DD HH:mm') : '未设置'}
                    {report.is_overdue && <Tag color="red">已逾期</Tag>}
                    {report.is_near_deadline && !report.is_overdue && <Tag color="orange">临期</Tag>}
                  </Space>
                </Descriptions.Item>
                <Descriptions.Item label="创建人">{report.creator_name}</Descriptions.Item>
                <Descriptions.Item label="当前处理人">{report.current_handler_name || '未分配'}</Descriptions.Item>
                <Descriptions.Item label="创建时间">
                  {dayjs(report.created_at).format('YYYY-MM-DD HH:mm:ss')}
                </Descriptions.Item>
                <Descriptions.Item label="更新时间">
                  {dayjs(report.updated_at).format('YYYY-MM-DD HH:mm:ss')}
                </Descriptions.Item>
                <Descriptions.Item label="补正次数" span={2}>
                  <Space>
                    {report.correction_count} 次
                    {report.has_correction && <Tag color="blue">需补正</Tag>}
                    {report.evidence_missing && <Tag color="red">缺证据</Tag>}
                  </Space>
                </Descriptions.Item>
                {report.remarks && (
                  <Descriptions.Item label="备注" span={2}>{report.remarks}</Descriptions.Item>
                )}
                {report.fail_reason && (
                  <Descriptions.Item label="失败原因" span={2}>
                    <span style={{ color: '#f5222d' }}>{report.fail_reason}</span>
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Card>

            <div className="data-section">
              <div className="data-section-title">
                <ExperimentOutlined style={{ color: '#1890ff' }} />
                实验检测数据（实验检测员负责入口数据）
              </div>
              {report.test_data ? (
                <div className="data-content">{report.test_data}</div>
              ) : (
                <Empty description="暂无检测数据" />
              )}
            </div>

            <div className="data-section">
              <div className="data-section-title">
                <FileSearchOutlined style={{ color: '#fa8c16' }} />
                复核数据（数据复核员负责过程核对）
              </div>
              {report.review_data ? (
                <div className="data-content">{report.review_data}</div>
              ) : (
                <Empty description="暂无复核数据" />
              )}
            </div>

            <div className="data-section">
              <div className="data-section-title">
                <FileDoneOutlined style={{ color: '#52c41a' }} />
                最终证据（报告出具员负责最终证据）
              </div>
              {report.final_evidence ? (
                <div className="data-content">{report.final_evidence}</div>
              ) : (
                <Empty description="暂无最终证据" />
              )}
            </div>

            <Card
              title={
                <Space>
                  <PaperClipOutlined />
                  附件列表
                </Space>
              }
              style={{ marginBottom: 24 }}
              extra={
                <Dragger
                  {...uploadProps}
                  fileList={report.attachments?.map(a => ({
                    uid: a.id,
                    name: a.file_name,
                    status: 'done',
                    size: a.file_size
                  }))}
                  style={{ padding: '12px 24px' }}
                >
                  <Button icon={<UploadOutlined />}>上传附件</Button>
                </Dragger>
              }
            >
              {report.attachments?.length > 0 ? (
                <Table
                  size="small"
                  dataSource={report.attachments}
                  rowKey="id"
                  columns={[
                    { title: '文件名', dataIndex: 'file_name' },
                    { title: '类型', dataIndex: 'file_type', width: 120 },
                    {
                      title: '大小',
                      dataIndex: 'file_size',
                      width: 100,
                      render: (size) => size ? `${(size / 1024 / 1024).toFixed(2)} MB` : '-'
                    },
                    {
                      title: '上传时间',
                      dataIndex: 'uploaded_at',
                      width: 160,
                      render: (date) => dayjs(date).format('YYYY-MM-DD HH:mm')
                    },
                    { title: '说明', dataIndex: 'description' },
                    {
                      title: '操作',
                      width: 120,
                      render: (_, record) => (
                        <Space>
                          <Button
                            type="link"
                            size="small"
                            icon={<DownloadOutlined />}
                            onClick={() => window.open(record.file_path, '_blank')}
                          >
                            下载
                          </Button>
                          <Popconfirm
                            title="确定删除此附件？"
                            onConfirm={() => handleDeleteAttachment(record.id)}
                          >
                            <Button type="link" danger size="small" icon={<DeleteOutlined />}>
                              删除
                            </Button>
                          </Popconfirm>
                        </Space>
                      )
                    }
                  ]}
                  pagination={false}
                />
              ) : (
                <Empty description="暂无附件" />
              )}
            </Card>

            <Card
              title={
                <Space>
                  <ClockCircleOutlined />
                  处理轨迹
                </Space>
              }
            >
              {report.traces?.length > 0 ? (
                <Timeline
                  className="trace-timeline"
                  items={report.traces.map(renderTraceItem)}
                />
              ) : (
                <Empty description="暂无处理轨迹" />
              )}
            </Card>
          </div>

          <div className="detail-sidebar">
            <div className="sidebar-card">
              <div className="sidebar-card-title">统计信息</div>
              <Row gutter={[8, 8]}>
                <Col span={12}>
                  <Statistic
                    title="处理阶段"
                    value={getStageText(report.current_stage)}
                    valueStyle={{ fontSize: 14 }}
                  />
                </Col>
                <Col span={12}>
                  <Statistic
                    title="状态"
                    value={getStatusText(report.status)}
                    valueStyle={{ fontSize: 14, color: report.status === '已关闭' ? '#52c41a' : '#1890ff' }}
                  />
                </Col>
                <Col span={12}>
                  <Statistic
                    title="补正次数"
                    value={report.correction_count}
                    valueStyle={{ fontSize: 14 }}
                  />
                </Col>
                <Col span={12}>
                  <Statistic
                    title="附件数量"
                    value={report.attachments?.length || 0}
                    valueStyle={{ fontSize: 14 }}
                  />
                </Col>
              </Row>
            </div>

            {availableActions.length > 0 && (
              <div className="sidebar-card">
                <div className="sidebar-card-title">可执行操作</div>
                <div className="action-buttons">
                  {availableActions.map(action => (
                    <Button
                      key={action.actionType}
                      type={action.buttonType}
                      icon={action.icon}
                      onClick={() => openTransitionModal(action)}
                      block
                    >
                      {action.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {availableActions.length === 0 && report.status !== '已关闭' && (
              <div className="sidebar-card">
                <div className="sidebar-card-title">操作说明</div>
                <Alert
                  message="暂无可执行操作"
                  description={
                    <div style={{ fontSize: 12, color: '#595959' }}>
                      <p>• 请确认您的角色权限是否允许操作此阶段</p>
                      <p>• 当前阶段：{getStageText(report.current_stage)}</p>
                      <p>• 您的角色：{getRoleName(user?.role)}</p>
                      <p>• 各角色只能在职责范围内操作</p>
                    </div>
                  }
                  type="info"
                  showIcon
                />
              </div>
            )}

            {report.status === '已关闭' && (
              <div className="sidebar-card">
                <Alert
                  message="流程已结束"
                  description="该检测报告单已出具正式报告并归档，不可再修改"
                  type="success"
                  showIcon
                />
              </div>
            )}

            <div className="sidebar-card">
              <div className="sidebar-card-title">流程进度</div>
              <Timeline
                size="small"
                items={[
                  {
                    color: report.traces?.length > 0 ? 'green' : 'gray',
                    children: '登记 - 采样员建单'
                  },
                  {
                    color: report.current_stage && ['实验检测', '数据复核', '报告出具'].includes(report.current_stage) ? 'green' : 'gray',
                    children: '派发 - 检测主管推进'
                  },
                  {
                    color: report.current_stage && ['数据复核', '报告出具'].includes(report.current_stage) ? 'green' :
                      report.current_stage === '实验检测' ? 'blue' : 'gray',
                    children: '实验检测 - 录入数据'
                  },
                  {
                    color: report.current_stage === '报告出具' ? 'green' :
                      report.current_stage === '数据复核' ? 'blue' : 'gray',
                    children: '数据复核 - 项目负责人复核'
                  },
                  {
                    color: report.status === '已关闭' ? 'green' : 'gray',
                    children: '报告出具 - 流程结束'
                  }
                ]}
              />
            </div>
          </div>
        </div>

        <Modal
          title={
            transitionType === 'assign' ? '派发任务' :
            transitionType === 'submit_test_data' ? '录入检测数据' :
            transitionType === 'approve' ? '复核通过' :
            transitionType === 'reject' ? '退回补正' :
            transitionType === 'resubmit' ? '补正后重新提交' :
            transitionType === 'issue' ? '出具报告' : '状态流转'
          }
          open={showTransitionModal}
          onCancel={() => {
            setShowTransitionModal(false)
            transitionForm.resetFields()
          }}
          footer={null}
          width={600}
        >
          <Form
            form={transitionForm}
            layout="vertical"
            onFinish={handleTransition}
          >
            <Form.Item name="action" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="to_status" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="stage" hidden>
              <Input />
            </Form.Item>

            {transitionType === 'submit_test_data' && (
              <Form.Item
                label="检测数据"
                name="test_data"
                rules={[{ required: true, message: '请输入检测数据' }]}
              >
                <TextArea
                  rows={6}
                  placeholder='例如：{"pH": "7.2", "COD": "45mg/L", "BOD5": "15mg/L"}'
                />
              </Form.Item>
            )}

            {transitionType === 'approve' && (
              <Form.Item
                label="复核意见"
                name="review_data"
                rules={[{ required: true, message: '请输入复核意见' }]}
              >
                <TextArea
                  rows={4}
                  placeholder='例如：{"数据完整性": "完整", "准确性": "符合要求"}'
                />
              </Form.Item>
            )}

            {transitionType === 'reject' && (
              <>
                <Form.Item
                  label="退回原因"
                  name="fail_reason"
                  rules={[{ required: true, message: '请输入退回原因' }]}
                >
                  <TextArea
                    rows={4}
                    placeholder="请详细说明需要补正的内容和原因"
                  />
                </Form.Item>
                <Form.Item
                  label="补正要求"
                  name="correction_content"
                  rules={[{ required: true, message: '请输入补正要求' }]}
                >
                  <TextArea
                    rows={3}
                    placeholder="请明确说明需要补正的具体内容"
                  />
                </Form.Item>
              </>
            )}

            {transitionType === 'resubmit' && (
              <>
                <Form.Item
                  label="补正内容"
                  name="correction_content"
                  rules={[{ required: true, message: '请输入补正内容' }]}
                >
                  <TextArea
                    rows={3}
                    placeholder="请说明已完成的补正内容"
                  />
                </Form.Item>
                <Form.Item
                  label="更新检测数据（如有）"
                  name="test_data"
                  initialValue={report.test_data}
                >
                  <TextArea
                    rows={6}
                    placeholder="如检测数据有更新，请在此处修改"
                  />
                </Form.Item>
              </>
            )}

            {transitionType === 'issue' && (
              <Form.Item
                label="最终证据/报告内容"
                name="final_evidence"
                rules={[{ required: true, message: '请输入最终证据内容' }]}
              >
                <TextArea
                  rows={6}
                  placeholder='例如：{"检测结论": "符合标准要求", "检测人": "XXX", "复核人": "XXX"}'
                />
              </Form.Item>
            )}

            <Form.Item
              label="备注"
              name="remarks"
            >
              <TextArea rows={2} placeholder="请输入备注信息（可选）" />
            </Form.Item>

            <Form.Item>
              <Space>
                <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
                  提交
                </Button>
                <Button onClick={() => {
                  setShowTransitionModal(false)
                  transitionForm.resetFields()
                }}>
                  取消
                </Button>
              </Space>
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          title="补正处理"
          open={showCorrectionModal}
          onCancel={() => {
            setShowCorrectionModal(false)
            setCorrectionTrace(null)
            correctionForm.resetFields()
          }}
          footer={null}
          width={600}
          className="correction-modal"
        >
          {correctionTrace && (
            <>
              <Alert
                message="退回原因"
                description={correctionTrace.fail_reason}
                type="error"
                showIcon
                style={{ marginBottom: 16 }}
              />
              <Alert
                message="补正要求"
                description={correctionTrace.correction_content}
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
              />
            </>
          )}

          <Form
            form={correctionForm}
            layout="vertical"
            onFinish={handleCorrection}
          >
            <Form.Item name="action" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="to_status" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="stage" hidden>
              <Input />
            </Form.Item>

            <Form.Item
              label="补正内容说明"
              name="correction_content"
              rules={[{ required: true, message: '请输入补正内容说明' }]}
            >
              <TextArea
                rows={4}
                placeholder="请详细说明已完成的补正内容"
              />
            </Form.Item>

            <Form.Item
              label="检测数据（如有更新）"
              name="test_data"
            >
              <TextArea
                rows={6}
                placeholder="如检测数据有更新，请在此处修改"
              />
            </Form.Item>

            <Form.Item
              label="备注"
              name="remarks"
            >
              <TextArea rows={2} placeholder="请输入备注信息（可选）" />
            </Form.Item>

            <Form.Item>
              <Space>
                <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
                  提交补正
                </Button>
                <Button onClick={() => {
                  setShowCorrectionModal(false)
                  setCorrectionTrace(null)
                  correctionForm.resetFields()
                }}>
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
