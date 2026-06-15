import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Row,
  Col,
  Card,
  Statistic,
  List,
  Tag,
  Button,
  Space,
  Alert,
  Badge,
  Avatar,
} from 'antd'
import {
  FileTextOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  RollbackOutlined,
  WarningOutlined,
  ArrowRightOutlined,
  FileSearchOutlined,
  FileDoneOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { ticketApi } from '../api'
import { useAuth } from '../context/AuthContext'

function Dashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [stats, setStats] = useState(null)
  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const [statsData, ticketsData] = await Promise.all([
        ticketApi.stats(),
        ticketApi.list({ page: 1, page_size: 10, my_tickets: true }),
      ])
      setStats(statsData)
      setTickets(ticketsData.items || [])
    } catch (e) {
      console.error('加载数据失败:', e)
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status) => {
    const colors = {
      pending_dispatch: 'gold',
      processing: 'blue',
      closed: 'green',
      returned_for_correction: 'orange',
      overdue: 'red',
      inspection: 'purple',
    }
    return colors[status] || 'default'
  }

  const getPriorityColor = (priority) => {
    const colors = { high: 'red', medium: 'orange', low: 'green' }
    return colors[priority] || 'default'
  }

  const getPriorityText = (p) => ({ high: '高', medium: '中', low: '低' }[p] || '普通')

  return (
    <div>
      <Alert
        message="为什么投诉工单停在详情保留痕？"
        description="每一步处理都记录操作人、操作时间、操作内容和状态变化，确保投诉处理全程可追溯。处理顺序：派单客服提交 → 服务督导核查 → 城市经理确认，每一步都有明确的角色和证据要求。"
        type="info"
        showIcon
        style={{ marginBottom: 24 }}
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} md={6}>
          <Card className="stat-card" onClick={() => navigate('/tickets?status=pending_dispatch')}>
            <Statistic
              title="待派发"
              value={stats?.pending_dispatch || 0}
              prefix={<ClockCircleOutlined style={{ color: '#faad14' }} />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card className="stat-card" onClick={() => navigate('/tickets?status=processing')}>
            <Statistic
              title="处理中"
              value={stats?.processing || 0}
              prefix={<FileTextOutlined style={{ color: '#1890ff' }} />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card className="stat-card" onClick={() => navigate('/tickets?status=returned_for_correction')}>
            <Statistic
              title="退回补正"
              value={stats?.returned || 0}
              prefix={<RollbackOutlined style={{ color: '#fa8c16' }} />}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card className="stat-card" onClick={() => navigate('/tickets?status=closed')}>
            <Statistic
              title="已关闭"
              value={stats?.closed || 0}
              prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <div className="dashboard-grid">
        <Card
          title="投诉工单队列"
          extra={
            <Space>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/tickets?action=create')}>
                新建工单
              </Button>
              <Button onClick={() => navigate('/tickets')}>
                查看全部 <ArrowRightOutlined />
              </Button>
            </Space>
          }
        >
          {tickets.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: '#8c8c8c' }}>
              暂无待处理工单
            </div>
          ) : (
            <List
              dataSource={tickets}
              renderItem={(item) => (
                <List.Item
                  key={item.id}
                  onClick={() => navigate(`/tickets/${item.id}`)}
                  style={{ cursor: 'pointer', padding: '12px 0' }}
                >
                  <List.Item.Meta
                    avatar={<Avatar icon={<FileTextOutlined />} />}
                    title={
                      <Space size="small">
                        <span style={{ fontWeight: 500 }}>{item.ticket_no}</span>
                        <Tag color={getStatusColor(item.status)}>{item.status_name}</Tag>
                        {item.is_overdue && (
                          <Badge status="error" text="已逾期" />
                        )}
                      </Space>
                    }
                    description={
                      <div>
                        <div style={{ color: '#262626', marginBottom: 4 }}>{item.title}</div>
                        <div style={{ color: '#8c8c8c', fontSize: 12 }}>
                          客户：{item.customer_name} · {item.service_type} ·
                          优先级：<Tag color={getPriorityColor(item.priority)} style={{ marginLeft: 4 }}>
                            {getPriorityText(item.priority)}
                          </Tag>
                        </div>
                        <div style={{ color: '#bfbfbf', fontSize: 12, marginTop: 4 }}>
                          创建时间：{dayjs(item.created_at).format('YYYY-MM-DD HH:mm')}
                          {item.current_handler_name && ` · 当前处理：${item.current_handler_name}`}
                        </div>
                      </div>
                    }
                  />
                </List.Item>
              )}
            />
          )}
        </Card>

        <div>
          <Card
            className="evidence-summary-card"
            title={
              <Space>
                <FileSearchOutlined style={{ color: '#fa8c16' }} />
                <span>投诉受理 - 证据核查</span>
              </Space>
            }
            extra={
              <Button type="link" onClick={() => navigate('/tickets?status=returned_for_correction')}>
                {stats?.evidence_pending_count || 0} 项待补正
              </Button>
            }
            onClick={() => navigate('/tickets?status=returned_for_correction')}
            style={{ cursor: 'pointer' }}
          >
            <Alert
              message="退回补正工单需重新提交"
              description="投诉材料不完整或证据不足时，由审核人员退回，投诉登记员补充材料后重新派发。"
              type="warning"
              showIcon
              size="small"
            />
            <div style={{ marginTop: 12, fontSize: 13, color: '#595959' }}>
              <div>• 缺少投诉材料：{stats?.evidence_pending_count || 0} 条</div>
              <div>• 需补充：投诉录音、服务协议、收费凭证等</div>
            </div>
          </Card>

          <Card
            className="evidence-summary-card"
            title={
              <Space>
                <FileSearchOutlined style={{ color: '#1890ff' }} />
                <span>处理中 - 证据核查</span>
              </Space>
            }
            extra={
              <Button type="link" onClick={() => navigate('/tickets?status=processing')}>
                {stats?.inspection_pending_count || 0} 项待核查
              </Button>
            }
            onClick={() => navigate('/tickets?status=processing')}
            style={{ cursor: 'pointer' }}
          >
            <Alert
              message="服务督导正在核查证据"
              description="派单后由服务督导核查投诉内容，核实情况并收集处理证据。"
              type="info"
              showIcon
              size="small"
            />
            <div style={{ marginTop: 12, fontSize: 13, color: '#595959' }}>
              <div>• 待核查证据：{stats?.inspection_pending_count || 0} 条</div>
              <div>• 核查内容：现场照片、沟通记录、服务记录等</div>
            </div>
          </Card>

          <Card
            className="evidence-summary-card"
            title={
              <Space>
                <FileDoneOutlined style={{ color: '#52c41a' }} />
                <span>处理关闭 - 证据归档</span>
              </Space>
            }
            extra={
              <Button type="link" onClick={() => navigate('/tickets?status=processing')}>
                {stats?.resolution_pending_count || 0} 项待办结
              </Button>
            }
            onClick={() => navigate('/tickets?status=processing')}
            style={{ cursor: 'pointer' }}
          >
            <Alert
              message="城市经理确认办结"
              description="处理完成后，由城市经理确认关闭，并上传办结证明归档。"
              type="success"
              showIcon
              size="small"
            />
            <div style={{ marginTop: 12, fontSize: 13, color: '#595959' }}>
              <div>• 待办结工单：{stats?.resolution_pending_count || 0} 条</div>
              <div>• 办结材料：处理结果确认单、客户满意度反馈等</div>
            </div>
          </Card>

          {stats?.overdue > 0 && (
            <Alert
              message={`有 ${stats.overdue} 个工单已逾期`}
              description="请及时处理逾期工单，避免影响服务质量评分"
              type="error"
              showIcon
              icon={<WarningOutlined />}
              onClick={() => navigate('/tickets?is_overdue=true')}
              style={{ cursor: 'pointer' }}
            />
          )}

          <Card
            style={{ marginTop: 16 }}
            title="处理流程说明"
            size="small"
          >
            <div style={{ fontSize: 13, lineHeight: 1.8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Tag color="blue">1</Tag>
                <span><strong>派单客服</strong>：接收投诉 → 登记工单 → 派发工单</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Tag color="purple">2</Tag>
                <span><strong>服务督导</strong>：接单核查 → 收集证据 → 处理问题</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tag color="green">3</Tag>
                <span><strong>城市经理</strong>：结果确认 → 关闭工单 → 证据归档</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

export default Dashboard
