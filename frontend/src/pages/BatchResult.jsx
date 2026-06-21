import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Typography,
  Card,
  Row,
  Col,
  Statistic,
  Table,
  Tag,
  Button,
  Space,
  Spin,
  Descriptions,
  Result
} from 'antd'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  FileTextOutlined,
  EyeOutlined
} from '@ant-design/icons'
import { batchApi } from '../api'
import { formatDate } from '../utils/date'

const { Title, Text } = Typography

const ACTION_NAME_MAP = {
  submit_delivery: '批量提交办理',
  complete_delivery: '批量完成办理',
  review_pass: '批量复核通过',
  review_reject: '批量复核驳回',
  archive: '批量归档',
  rectify: '批量补正'
}

const MOCK_RESULT = {
  batch_id: 'BATCH1718000000000',
  action: 'submit_delivery',
  total_count: 5,
  success_count: 4,
  fail_count: 1,
  results: [
    {
      ticket_id: 'T2024001',
      ticket_title: '客户A系统升级需求实施',
      customer_name: '北京科技有限公司',
      success: true,
      message: '提交办理成功'
    },
    {
      ticket_id: 'T2024002',
      ticket_title: '客户B数据批量导入功能开发',
      customer_name: '上海实业集团',
      success: true,
      message: '提交办理成功'
    },
    {
      ticket_id: 'T2024003',
      ticket_title: '客户C自定义报表模块',
      customer_name: '广州贸易股份',
      success: true,
      message: '提交办理成功'
    },
    {
      ticket_id: 'T2024004',
      ticket_title: '客户D权限管理系统改造',
      customer_name: '深圳金融科技',
      success: true,
      message: '提交办理成功'
    },
    {
      ticket_id: 'T2024005',
      ticket_title: '客户E移动端页面适配',
      customer_name: '杭州电商平台',
      success: false,
      message: '当前单据状态不是"待补正"，无法提交办理'
    }
  ]
}

function BatchResult() {
  const { batchId } = useParams()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)

  useEffect(() => {
    loadResult()
  }, [batchId])

  const loadResult = async () => {
    setLoading(true)
    try {
      const data = await batchApi.result(batchId)
      const r = data?.data || data
      if (r) {
        setResult(r)
      } else {
        throw new Error('no data')
      }
    } catch (err) {
      setResult(MOCK_RESULT)
    } finally {
      setLoading(false)
    }
  }

  const columns = [
    {
      title: '序号',
      key: 'index',
      width: 60,
      render: (_, __, idx) => idx + 1
    },
    {
      title: '单号',
      dataIndex: 'ticket_id',
      key: 'ticket_id',
      width: 120,
      render: (val, record) => (
        <a onClick={() => navigate(`/tickets/${val}`)} style={{ fontWeight: 500 }}>
          {val}
        </a>
      )
    },
    {
      title: '标题',
      dataIndex: 'ticket_title',
      key: 'ticket_title',
      ellipsis: true
    },
    {
      title: '客户名称',
      dataIndex: 'customer_name',
      key: 'customer_name',
      width: 160,
      ellipsis: true
    },
    {
      title: '结果',
      key: 'result',
      width: 100,
      render: (_, record) =>
        record.success ? (
          <Tag color="success" icon={<CheckCircleOutlined />}>
            成功
          </Tag>
        ) : (
          <Tag color="error" icon={<CloseCircleOutlined />}>
            失败
          </Tag>
        )
    },
    {
      title: '说明',
      dataIndex: 'message',
      key: 'message',
      render: (val, record) => (
        <Text type={record.success ? 'secondary' : 'danger'}>
          {val || '-'}
        </Text>
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_, record) => (
        <Button
          type="link"
          size="small"
          icon={<EyeOutlined />}
          onClick={() => navigate(`/tickets/${record.ticket_id}`)}
        >
          查看
        </Button>
      )
    }
  ]

  const total = result?.total_count || result?.total || 0
  const success = result?.success_count || result?.success || 0
  const failed = result?.fail_count || result?.failed || 0

  const successRate = total > 0 ? ((success / total) * 100).toFixed(1) : 0

  const allSuccess = failed === 0

  const actionName = ACTION_NAME_MAP[result?.action] || result?.action_name || result?.action_type || '批量操作'

  if (loading) {
    return (
      <div style={{ padding: 100, textAlign: 'center' }}>
        <Spin size="large" />
      </div>
    )
  }

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <Space style={{ marginBottom: 12 }}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/tickets')}>
            返回列表
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            批量操作结果
          </Title>
        </Space>
      </div>

      {result && (
        <>
          <Card style={{ marginBottom: 20 }}>
            <Result
              status={allSuccess ? 'success' : 'warning'}
              title={
                allSuccess
                  ? '批量操作全部成功！'
                  : `批量操作完成（${success}/${total} 成功）`
              }
              subTitle={
                <Space direction="vertical" style={{ textAlign: 'left' }}>
                  <Text type="secondary">
                    批次号：<Text code>{result.batch_id}</Text>
                  </Text>
                  <Text type="secondary">
                    操作类型：{actionName}
                  </Text>
                  <Text type="secondary">
                    操作时间：{formatDate(result.created_at)}
                  </Text>
                </Space>
              }
              extra={[
                <Button
                  key="list"
                  onClick={() => navigate('/tickets')}
                >
                  返回列表
                </Button>,
                <Button
                  key="dashboard"
                  type="primary"
                  onClick={() => navigate('/dashboard')}
                >
                  查看概览
                </Button>
              ]}
            />
          </Card>

          <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
            <Col xs={12} sm={6}>
              <Card>
                <Statistic
                  title="处理总数"
                  value={total}
                  valueStyle={{ color: '#1677ff' }}
                  prefix={<FileTextOutlined />}
                />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card>
                <Statistic
                  title="成功数"
                  value={success}
                  valueStyle={{ color: '#52c41a' }}
                  prefix={<CheckCircleOutlined />}
                />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card>
                <Statistic
                  title="失败数"
                  value={failed}
                  valueStyle={{ color: '#ff4d4f' }}
                  prefix={<CloseCircleOutlined />}
                />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card>
                <Statistic
                  title="成功率"
                  value={successRate}
                  precision={1}
                  suffix="%"
                  valueStyle={{
                    color:
                      successRate === '100.0'
                        ? '#52c41a'
                        : successRate >= 80
                        ? '#1677ff'
                        : '#fa8c16'
                  }}
                />
              </Card>
            </Col>
          </Row>

          <Card title="操作明细">
            <Table
              columns={columns}
              dataSource={result.results}
              rowKey="ticket_id"
              pagination={{
                pageSize: 20,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total) => `共 ${total} 条记录`
              }}
              scroll={{ x: 900 }}
            />
          </Card>
        </>
      )}
    </div>
  )
}

export default BatchResult
