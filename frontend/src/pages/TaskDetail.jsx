import React from 'react'
import {
  Descriptions,
  Tag,
  Table,
  Timeline,
  Card,
  Row,
  Col,
  Button,
  Space,
  Modal,
  List,
  Empty,
  Spin,
  message,
} from 'antd'
import {
  LeftOutlined,
  CheckOutlined,
  CloseOutlined,
  RollbackOutlined,
  EditOutlined,
  RedoOutlined,
  CheckCircleOutlined,
  PaperClipOutlined,
  FileOutlined,
} from '@ant-design/icons'
import { useNavigate, useParams } from 'react-router-dom'
import dayjs from 'dayjs'
import {
  getTaskDetail,
  verifyTasks,
  confirmTask,
} from '../api/index.js'
import {
  STATUS_MAP,
  STAGE_MAP,
  SOURCE_MAP,
  ACTION_MAP,
} from '../utils/constants.js'
import { getUser } from '../utils/auth.js'
import TaskFlow from '../components/TaskFlow.jsx'
import ReturnModal from '../components/ReturnModal.jsx'
import CorrectModal from '../components/CorrectModal.jsx'
import ResubmitModal from '../components/ResubmitModal.jsx'

function TaskDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [loading, setLoading] = React.useState(false)
  const [task, setTask] = React.useState(null)
  const [returnVisible, setReturnVisible] = React.useState(false)
  const [correctVisible, setCorrectVisible] = React.useState(false)
  const [resubmitVisible, setResubmitVisible] = React.useState(false)
  const user = getUser()

  const userRole = user?.role || ''
  const taskStatus = task?.status || ''
  const taskStage = task?.stage || ''

  const fetchDetail = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await getTaskDetail(id)
      setTask(res)
    } catch (e) {
    } finally {
      setLoading(false)
    }
  }, [id])

  React.useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  const handleVerifyPass = () => {
    Modal.confirm({
      title: '确认核验通过？',
      onOk: async () => {
        try {
          await verifyTasks({
            task_ids: [task.id],
            passed: true,
          })
          message.success('核验通过成功')
          fetchDetail()
        } catch (e) {
        }
      },
    })
  }

  const handleVerifyFail = () => {
    Modal.confirm({
      title: '确认核验失败？',
      onOk: async () => {
        try {
          await verifyTasks({
            task_ids: [task.id],
            passed: false,
          })
          message.success('核验失败已记录')
          fetchDetail()
        } catch (e) {
        }
      },
    })
  }

  const handleConfirm = () => {
    Modal.confirm({
      title: '确认完成此任务？',
      onOk: async () => {
        try {
          await confirmTask({
            task_id: task.id,
          })
          message.success('确认完成成功')
          fetchDetail()
        } catch (e) {
        }
      },
    })
  }

  const canVerifyPass =
    (userRole === 'water_engineer' || userRole === 'base_manager') &&
    taskStatus === 'pending_verify'
  const canVerifyFail =
    (userRole === 'water_engineer' || userRole === 'base_manager') &&
    taskStatus === 'pending_verify'
  const canReturn =
    (userRole === 'water_engineer' || userRole === 'base_manager') &&
    taskStatus === 'pending_verify'
  const canCorrect = userRole === 'pond_admin' && taskStatus === 'verify_failed'
  const canResubmit = userRole === 'pond_admin' && taskStatus === 'verify_failed'
  const canConfirm =
    userRole === 'base_manager' &&
    taskStage === 'sales' &&
    taskStatus === 'pending_verify' &&
    !!task?.sales_weight &&
    !!task?.sales_date &&
    !!task?.sales_operator &&
    !!task?.buyer_name
  const canAdvance = userRole === 'pond_admin' && taskStatus === 'pending_verify'

  const diffFields = task?.diff_fields || []
  const hasDiff = diffFields.some(
    (d) => d.imported_value !== d.online_value
  )

  const diffColumns = [
    {
      title: '字段名称',
      dataIndex: 'label',
      width: 160,
      render: (text, record) => {
        const isDiff = record.imported_value !== record.online_value
        return <span className={isDiff ? 'diff-highlight' : ''}>{text}</span>
      },
    },
    {
      title: '导入值',
      dataIndex: 'imported_value',
      width: 200,
      render: (value, record) => {
        const isDiff = record.imported_value !== record.online_value
        return (
          <span className={isDiff ? 'diff-highlight' : ''}>
            {String(value ?? '-')}
          </span>
        )
      },
    },
    {
      title: '线上值',
      dataIndex: 'online_value',
      width: 200,
      render: (value, record) => {
        const isDiff = record.imported_value !== record.online_value
        return (
          <span className={isDiff ? 'diff-highlight' : ''}>
            {String(value ?? '-')}
          </span>
        )
      },
    },
  ]

  const processingRecords = task?.processing_records || []
  const attachments = task?.attachments || []
  const auditNotes = task?.audit_notes || []
  const exceptionReasons = task?.exception_reasons || []

  if (loading) {
    return (
      <div className="page-container spin-container">
        <Spin size="large" />
      </div>
    )
  }

  if (!task) {
    return (
      <div className="page-container spin-container">
        <Empty description="任务不存在" />
      </div>
    )
  }

  return (
    <div className="page-container">
      <div className="detail-header">
        <Button icon={<LeftOutlined />} onClick={() => navigate('/tasks')}>
          返回列表
        </Button>
        <h2 className="detail-title">
          任务详情 - {task.task_no}
          <Tag color={STATUS_MAP[task.status]?.color}>
            {STATUS_MAP[task.status]?.label}
          </Tag>
          <Tag color={STAGE_MAP[task.stage]?.color}>
            {STAGE_MAP[task.stage]?.label}
          </Tag>
          <Tag color="default">{SOURCE_MAP[task.source]?.label}</Tag>
          {task.has_diff && <Tag color="red">有差异</Tag>}
        </h2>
      </div>

      <Row gutter={16}>
        <Col span={24}>
          <Card title="基础信息" className="detail-card">
            <Descriptions column={3} bordered size="small">
              <Descriptions.Item label="任务单号">
                {task.task_no}
              </Descriptions.Item>
              <Descriptions.Item label="塘口号">
                {task.pond_no}
              </Descriptions.Item>
              <Descriptions.Item label="鱼种">
                {task.fish_species}
              </Descriptions.Item>
              <Descriptions.Item label="计划量(kg)">
                {task.plan_weight !== undefined && task.plan_weight !== null
                  ? Number(task.plan_weight).toFixed(2)
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="实际量(kg)">
                {task.actual_weight !== undefined && task.actual_weight !== null
                  ? Number(task.actual_weight).toFixed(2)
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="计划日期">
                {task.plan_date || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="实际日期">
                {task.actual_date || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="操作人">
                {task.operator || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="创建人">
                {task.created_by_name || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {task.created_at
                  ? dayjs(task.created_at).format('YYYY-MM-DD HH:mm:ss')
                  : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="更新时间">
                {task.updated_at
                  ? dayjs(task.updated_at).format('YYYY-MM-DD HH:mm:ss')
                  : '-'}
              </Descriptions.Item>
              {task.sorting_weight !== undefined &&
                task.sorting_weight !== null && (
                  <Descriptions.Item label="分拣重量(kg)">
                    {Number(task.sorting_weight).toFixed(2)}
                  </Descriptions.Item>
                )}
              {task.sorting_date && (
                <Descriptions.Item label="分拣日期">
                  {task.sorting_date}
                </Descriptions.Item>
              )}
              {task.sorting_operator && (
                <Descriptions.Item label="分拣操作人">
                  {task.sorting_operator}
                </Descriptions.Item>
              )}
              {task.sales_weight !== undefined &&
                task.sales_weight !== null && (
                  <Descriptions.Item label="销售重量(kg)">
                    {Number(task.sales_weight).toFixed(2)}
                  </Descriptions.Item>
                )}
              {task.sales_date && (
                <Descriptions.Item label="销售日期">
                  {task.sales_date}
                </Descriptions.Item>
              )}
              {task.sales_operator && (
                <Descriptions.Item label="销售操作人">
                  {task.sales_operator}
                </Descriptions.Item>
              )}
              {task.buyer_name && (
                <Descriptions.Item label="收购方">
                  {task.buyer_name}
                </Descriptions.Item>
              )}
            </Descriptions>
          </Card>
        </Col>

        <Col span={24}>
          <Card
            title={
              <span>
                差异字段对比
                {hasDiff && (
                  <Tag color="red" style={{ marginLeft: 8 }}>
                    存在差异
                  </Tag>
                )}
              </span>
            }
            className="detail-card"
          >
            {diffFields && diffFields.length > 0 ? (
              <Table
                rowKey="field"
                dataSource={diffFields}
                columns={diffColumns}
                pagination={false}
                size="small"
                rowClassName={(record) =>
                  record.imported_value !== record.online_value
                    ? 'diff-row'
                    : ''
                }
              />
            ) : (
              <Empty description="暂无差异字段" />
            )}
          </Card>
        </Col>

        <Col span={12}>
          <Card title="阶段办理流程" className="detail-card">
            {canAdvance ? (
              <TaskFlow task={task} onSuccess={fetchDetail} />
            ) : (
              <TaskFlow task={task} />
            )}
          </Card>
        </Col>

        <Col span={12}>
          <Card title="附件" className="detail-card">
            {attachments && attachments.length > 0 ? (
              <List
                dataSource={attachments}
                renderItem={(item) => (
                  <List.Item key={item.id}>
                    <Space>
                      <FileOutlined />
                      <span>{item.file_name}</span>
                      <Tag color="blue">{item.stage}</Tag>
                    </Space>
                  </List.Item>
                )}
              />
            ) : (
              <Empty description="暂无附件" />
            )}
          </Card>
        </Col>

        <Col span={24}>
          <Card title="处理记录" className="detail-card">
            {processingRecords && processingRecords.length > 0 ? (
              <Timeline
                items={processingRecords.map((item) => ({
                  color: 'blue',
                  children: (
                    <div className="timeline-item">
                      <div className="timeline-action">
                        <strong>
                          {ACTION_MAP[item.action]?.label || item.action}
                        </strong>
                        <span className="timeline-time">
                          {item.processed_at
                            ? dayjs(item.processed_at).format(
                                'YYYY-MM-DD HH:mm:ss'
                              )
                            : ''}
                        </span>
                      </div>
                      <div className="timeline-operator">
                        操作人：{item.operator_name || item.operator_name || '-'}
                        {item.operator_role_label && `（${item.operator_role_label}）`}
                      </div>
                      {item.remark && (
                        <div className="timeline-remark">
                          备注：{item.remark}
                        </div>
                      )}
                      {item.previous_handler_result && (
                        <div className="timeline-remark" style={{ color: '#d46b08' }}>
                          上一处理人结果：{item.previous_handler_result}
                        </div>
                      )}
                    </div>
                  ),
                }))}
              />
            ) : (
              <Empty description="暂无处理记录" />
            )}
          </Card>
        </Col>

        <Col span={24}>
          <Card title="审计备注" className="detail-card">
            {auditNotes && auditNotes.length > 0 ? (
              <List
                dataSource={auditNotes}
                renderItem={(item, idx) => (
                  <List.Item key={idx}>
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{item.operator_name || '系统'}</strong>
                        <span className="timeline-time">
                          {item.created_at
                            ? dayjs(item.created_at).format('YYYY-MM-DD HH:mm:ss')
                            : ''}
                        </span>
                      </div>
                      <div style={{ color: '#666' }}>{item.content}</div>
                    </Space>
                  </List.Item>
                )}
              />
            ) : (
              <Empty description="暂无审计备注" />
            )}
          </Card>
        </Col>

        {exceptionReasons && exceptionReasons.length > 0 && (
          <Col span={24}>
            <Card title="异常原因" className="detail-card">
              <List
                dataSource={exceptionReasons}
                renderItem={(item, idx) => (
                  <List.Item key={idx}>
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Space>
                          <Tag color="red">{item.reason_type || '异常'}</Tag>
                          <strong>{item.operator_name || ''}</strong>
                        </Space>
                        <span className="timeline-time">
                          {item.created_at
                            ? dayjs(item.created_at).format('YYYY-MM-DD HH:mm:ss')
                            : ''}
                        </span>
                      </div>
                      <div style={{ color: '#666' }}>描述：{item.description}</div>
                      {item.correct_reason && <div style={{ color: '#d46b08' }}>补正原因：{item.correct_reason}</div>}
                      {item.return_opinion && <div style={{ color: '#cf1322' }}>退回意见：{item.return_opinion}</div>}
                      {item.previous_handler_result && <div style={{ color: '#1890ff' }}>上一处理人结果：{item.previous_handler_result}</div>}
                    </Space>
                  </List.Item>
                )}
              />
            </Card>
          </Col>
        )}

        <Col span={24}>
          <Card className="detail-card action-card">
            <Space wrap>
              {canVerifyPass && (
                <Button type="primary" icon={<CheckOutlined />} onClick={handleVerifyPass}>
                  核验通过
                </Button>
              )}
              {canVerifyFail && (
                <Button danger icon={<CloseOutlined />} onClick={handleVerifyFail}>
                  核验失败
                </Button>
              )}
              {canReturn && (
                <Button icon={<RollbackOutlined />} onClick={() => setReturnVisible(true)}>
                  退回
                </Button>
              )}
              {canCorrect && (
                <Button
                  type="warning"
                  icon={<EditOutlined />}
                  onClick={() => setCorrectVisible(true)}
                >
                  补正
                </Button>
              )}
              {canResubmit && (
                <Button
                  type="primary"
                  icon={<RedoOutlined />}
                  onClick={() => setResubmitVisible(true)}
                >
                  重新提交
                </Button>
              )}
              {canConfirm && (
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  onClick={handleConfirm}
                >
                  确认完成
                </Button>
              )}
              {userRole === 'base_manager' && taskStage === 'sales' && taskStatus === 'pending_verify' && !canConfirm && (
                <Tag color="error">销售交接证据不完整，无法确认（需填写销售量、销售日期、销售交接人、收购方）</Tag>
              )}
            </Space>
          </Card>
        </Col>
      </Row>

      <ReturnModal
        open={returnVisible}
        onCancel={() => setReturnVisible(false)}
        onSuccess={() => {
          setReturnVisible(false)
          fetchDetail()
        }}
        taskId={task.id}
      />

      <CorrectModal
        open={correctVisible}
        onCancel={() => setCorrectVisible(false)}
        onSuccess={() => {
          setCorrectVisible(false)
          fetchDetail()
        }}
        taskId={task.id}
        task={task}
      />

      <ResubmitModal
        open={resubmitVisible}
        onCancel={() => setResubmitVisible(false)}
        onSuccess={() => {
          setResubmitVisible(false)
          fetchDetail()
        }}
        taskId={task.id}
      />
    </div>
  )
}

export default TaskDetail
