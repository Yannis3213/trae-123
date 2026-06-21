import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Row,
  Col,
  Card,
  Statistic,
  Typography,
  Table,
  Tag,
  Spin,
  Space,
  Button
} from 'antd'
import {
  FileTextOutlined,
  WarningOutlined,
  ClockCircleOutlined,
  AuditOutlined,
  CheckCircleOutlined,
  FireOutlined,
  ClockCircleTwoTone,
  BellOutlined,
  ExclamationCircleOutlined,
  ArrowRightOutlined
} from '@ant-design/icons'
import { ticketApi } from '../api'
import {
  STATUS,
  STATUS_TEXT,
  STATUS_COLOR,
  PRIORITY_TEXT,
  PRIORITY_COLOR,
  PRIORITY,
  ROLE
} from '../utils/constants'
import { formatDateShort, isNearDue, isOverdue, getDueStatus, isUrgent } from '../utils/date'

const { Title } = Typography

const mockStats = {
  total: 128,
  my_pending: 15,
  status_counts: {
    '待补正': 15,
    '办理中': 42,
    '复核中': 23,
    '已办结': 38,
    '已归档': 10
  },
  priority_counts: {
    '高': 30,
    '中': 68,
    '低': 30
  },
  date_counts: {
    overdue: 5,
    urgent: 8,
    normal: 115
  }
}

const mockRecent = Array.from({ length: 8 }).map((_, i) => {
  const statusOrder = [STATUS.PENDING_RECTIFY, STATUS.IN_PROGRESS, STATUS.IN_PROGRESS, STATUS.UNDER_REVIEW, STATUS.COMPLETED, STATUS.PENDING_RECTIFY, STATUS.UNDER_REVIEW, STATUS.COMPLETED]
  const priorityOrder = [PRIORITY.HIGH, PRIORITY.MEDIUM, PRIORITY.HIGH, PRIORITY.LOW, PRIORITY.MEDIUM, PRIORITY.HIGH, PRIORITY.MEDIUM, PRIORITY.LOW]
  const dayOffsets = [1, 7, -1, 2, -10, 15, 3, -5]
  const dueDate = new Date(Date.now() + 86400000 * dayOffsets[i])
  const status = statusOrder[i]
  return {
    id: `T${2024001 + i}`,
    ticket_no: `T${2024001 + i}`,
    title: [
      '客户A系统升级需求',
      '客户B数据导入功能',
      '客户C报表定制开发',
      '客户D权限系统改造',
      '客户E移动端适配',
      '客户F接口对接',
      '客户G性能优化',
      '客户H安全审计'
    ][i],
    customer_name: ['北京科技', '上海实业', '广州贸易', '深圳金融', '杭州电商', '成都物流', '武汉制造', '南京教育'][i],
    priority: priorityOrder[i],
    status,
    due_date: dueDate.toISOString(),
    csm_name: '张三',
    delivery_name: status !== STATUS.PENDING_RECTIFY ? '李四' : null,
    leader_name: status === STATUS.UNDER_REVIEW || status === STATUS.COMPLETED ? '王五' : null,
    current_handler_role: status === STATUS.PENDING_RECTIFY ? ROLE.CSM :
      status === STATUS.IN_PROGRESS ? ROLE.CONSULTANT :
      status === STATUS.UNDER_REVIEW ? ROLE.LEADER : null,
    date_group: getDueStatus(dueDate),
    created_at: new Date(Date.now() - 86400000 * i * 2).toISOString()
  }
})

function Dashboard() {
  const [loading, setLoading] = useState(false)
  const [stats, setStats] = useState(mockStats)
  const [recent, setRecent] = useState(mockRecent)
  const navigate = useNavigate()

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      const result = await ticketApi.statistics()
      if (result?.data) {
        setStats(result.data)
      }
    } catch (err) {
      console.log('使用模拟统计数据')
    } finally {
      setLoading(false)
    }
  }

  const getStatusCount = (statusList) => {
    return statusList.reduce((sum, s) => sum + (stats.status_counts?.[s] || 0), 0)
  }

  const statCards = [
    {
      title: '需求跟踪单总数',
      value: stats.total || 0,
      icon: <FileTextOutlined style={{ fontSize: 32, color: '#1677ff' }} />,
      color: '#1677ff',
      filter: null
    },
    {
      title: '待我处理',
      value: stats.my_pending || 0,
      icon: <WarningOutlined style={{ fontSize: 32, color: '#fa8c16' }} />,
      color: '#fa8c16',
      filter: { my_role: true }
    },
    {
      title: '待补正',
      value: getStatusCount([STATUS.PENDING_RECTIFY]),
      icon: <WarningOutlined style={{ fontSize: 32, color: '#fa8c16' }} />,
      color: '#fa8c16',
      filter: { status: STATUS.PENDING_RECTIFY }
    },
    {
      title: '办理中',
      value: getStatusCount([STATUS.IN_PROGRESS]),
      icon: <ClockCircleOutlined style={{ fontSize: 32, color: '#1677ff' }} />,
      color: '#1677ff',
      filter: { status: STATUS.IN_PROGRESS }
    },
    {
      title: '复核中',
      value: getStatusCount([STATUS.UNDER_REVIEW]),
      icon: <AuditOutlined style={{ fontSize: 32, color: '#d48806' }} />,
      color: '#d48806',
      filter: { status: STATUS.UNDER_REVIEW }
    },
    {
      title: '已办结',
      value: getStatusCount([STATUS.COMPLETED, STATUS.ARCHIVED]),
      icon: <CheckCircleOutlined style={{ fontSize: 32, color: '#52c41a' }} />,
      color: '#52c41a',
      filter: { status: [STATUS.COMPLETED, STATUS.ARCHIVED] }
    },
    {
      title: '临期（3天内）',
      value: stats.date_counts?.urgent || 0,
      icon: <BellOutlined style={{ fontSize: 32, color: '#fa8c16' }} />,
      color: '#fa8c16',
      filter: { date_group: 'urgent' }
    },
    {
      title: '已逾期',
      value: stats.date_counts?.overdue || 0,
      icon: <ExclamationCircleOutlined style={{ fontSize: 32, color: '#cf1322' }} />,
      color: '#cf1322',
      filter: { date_group: 'overdue' }
    }
  ]

  const pieData = [
    { type: '待补正', value: getStatusCount([STATUS.PENDING_RECTIFY]), color: '#fa8c16' },
    { type: '办理中', value: getStatusCount([STATUS.IN_PROGRESS]), color: '#1677ff' },
    { type: '复核中', value: getStatusCount([STATUS.UNDER_REVIEW]), color: '#d48806' },
    { type: '已办结', value: getStatusCount([STATUS.COMPLETED, STATUS.ARCHIVED]), color: '#52c41a' }
  ]

  const totalForPie = pieData.reduce((sum, item) => sum + item.value, 0) || 1

  const getCurrentHandler = (record) => {
    if (record.current_handler_role === ROLE.CSM) return record.csm_name
    if (record.current_handler_role === ROLE.CONSULTANT) return record.delivery_name
    if (record.current_handler_role === ROLE.LEADER) return record.leader_name
    return record.csm_name || '-'
  }

  const recentColumns = [
    {
      title: '单号',
      dataIndex: 'ticket_no',
      key: 'ticket_no',
      width: 110,
      render: (val, record) => <a onClick={() => navigate(`/tickets/${record.id}`)}>{val || record.id}</a>
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true
    },
    {
      title: '客户名称',
      dataIndex: 'customer_name',
      key: 'customer_name',
      width: 120
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (val) => (
        <Tag color={PRIORITY_COLOR[val]}>{PRIORITY_TEXT[val]}</Tag>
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
        return content
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (val) => (
        <Tag color={STATUS_COLOR[val]}>{STATUS_TEXT[val]}</Tag>
      )
    },
    {
      title: '当前处理人',
      key: 'current_handler',
      width: 100,
      render: (_, record) => getCurrentHandler(record)
    }
  ]

  const handleStatClick = (filter) => {
    const params = new URLSearchParams()
    if (filter?.status) {
      const statuses = Array.isArray(filter.status) ? filter.status : [filter.status]
      params.set('status', statuses.join(','))
    }
    if (filter?.date_group) {
      params.set('date_group', filter.date_group)
    }
    if (filter?.my_role) {
      params.set('my_role', 'true')
    }
    navigate(`/tickets?${params.toString()}`)
  }

  const renderPieChart = () => {
    let cumulativePercent = 0
    const radius = 80
    const cx = 100
    const cy = 100

    const getArcPath = (startPercent, endPercent) => {
      const startAngle = startPercent * 2 * Math.PI - Math.PI / 2
      const endAngle = endPercent * 2 * Math.PI - Math.PI / 2
      const x1 = cx + radius * Math.cos(startAngle)
      const y1 = cy + radius * Math.sin(startAngle)
      const x2 = cx + radius * Math.cos(endAngle)
      const y2 = cy + radius * Math.sin(endAngle)
      const largeArcFlag = endPercent - startPercent > 0.5 ? 1 : 0
      return `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`
    }

    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
        <svg width="220" height="220">
          {pieData.map((item, index) => {
            if (item.value === 0) return null
            const startPercent = cumulativePercent
            const endPercent = cumulativePercent + item.value / totalForPie
            cumulativePercent = endPercent
            return (
              <path
                key={item.type}
                d={getArcPath(startPercent, endPercent)}
                fill={item.color}
                opacity={0.85}
              >
                <title>{`${item.type}: ${item.value} (${((item.value / totalForPie) * 100).toFixed(1)}%)`}</title>
              </path>
            )
          })}
          <circle cx={cx} cy={cy} r={45} fill="#fff" />
          <text x={cx} y={cy - 5} textAnchor="middle" fontSize="14" fill="#8c8c8c">
            总数量
          </text>
          <text x={cx} y={cy + 20} textAnchor="middle" fontSize="22" fontWeight="600" fill="#1f1f1f">
            {totalForPie}
          </text>
        </svg>
        <div>
          {pieData.map((item) => (
            <div key={item.type} style={{ marginBottom: 12, display: 'flex', alignItems: 'center' }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 2,
                  backgroundColor: item.color,
                  marginRight: 8
                }}
              />
              <span style={{ minWidth: 70 }}>{item.type}</span>
              <span style={{ fontWeight: 600, marginRight: 8 }}>{item.value}</span>
              <span style={{ color: '#8c8c8c', fontSize: 12 }}>
                {((item.value / totalForPie) * 100).toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <Spin spinning={loading}>
      <div>
        <Title level={3} style={{ marginBottom: 24 }}>
          统计概览
        </Title>

        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          {statCards.map((card, index) => (
            <Col xs={24} sm={12} md={8} lg={8} xl={6} key={index}>
              <Card
                className="stat-card"
                onClick={() => handleStatClick(card.filter)}
                styles={{ body: { padding: 20 } }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ color: '#8c8c8c', marginBottom: 8, fontSize: 14 }}>
                      {card.title}
                    </div>
                    <Statistic
                      value={card.value}
                      valueStyle={{ color: card.color, fontSize: 28, fontWeight: 600 }}
                    />
                  </div>
                  <div style={{ opacity: 0.8 }}>{card.icon}</div>
                </div>
              </Card>
            </Col>
          ))}
        </Row>

        <Row gutter={16}>
          <Col xs={24} lg={10}>
            <Card
              title="状态分布"
              extra={
                <Button type="link" size="small" onClick={() => navigate('/tickets')}>
                  查看全部 <ArrowRightOutlined />
                </Button>
              }
            >
              {renderPieChart()}
            </Card>
          </Col>
          <Col xs={24} lg={14}>
            <Card
              title="最近处理列表"
              extra={
                <Button type="link" size="small" onClick={() => navigate('/tickets')}>
                  查看全部 <ArrowRightOutlined />
                </Button>
              }
            >
              <Table
                columns={recentColumns}
                dataSource={recent}
                rowKey="id"
                pagination={false}
                size="small"
                scroll={{ x: 700 }}
              />
            </Card>
          </Col>
        </Row>
      </div>
    </Spin>
  )
}

export default Dashboard
