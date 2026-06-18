import { useState, useEffect } from 'react'
import { Table, Tag, Space, Button, Select, Input, Statistic, Row, Col, Card, Typography, Tooltip, message } from 'antd'
import { SearchOutlined, EyeOutlined, ExclamationCircleOutlined, CheckCircleOutlined, ClockCircleOutlined, WarningOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import { useAuth } from '../hooks/useAuth'
import { getEvents, getStats } from '../api'
import { BaggageEvent, Stats, STATUS_OPTIONS, EVENT_TYPE_OPTIONS, PRIORITY_OPTIONS, QUEUE_TYPE_MAP } from '../types'

const { Title } = Typography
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

const EventList = () => {
  const [events, setEvents] = useState<BaggageEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [stats, setStats] = useState<Stats | null>(null)
  const [filters, setFilters] = useState({
    status: undefined as string | undefined,
    event_type: undefined as string | undefined,
    is_overdue: undefined as boolean | undefined,
    keyword: ''
  })
  const { user } = useAuth()
  const navigate = useNavigate()

  const loadData = async () => {
    if (!user) return
    setLoading(true)
    try {
      const queueType = QUEUE_TYPE_MAP[user.role]
      const [eventsData, statsData] = await Promise.all([
        getEvents({
          queue_type: queueType,
          status: filters.status,
          event_type: filters.event_type,
          is_overdue: filters.is_overdue
        }),
        getStats()
      ])
      
      const filtered = filters.keyword 
        ? eventsData.filter(e => 
            e.event_no.includes(filters.keyword) ||
            e.passenger_name.includes(filters.keyword) ||
            e.flight_no.includes(filters.keyword)
          )
        : eventsData
      
      setEvents(filtered)
      setStats(statsData)
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载数据失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [user, filters])

  const columns = [
    {
      title: '事件单号',
      dataIndex: 'event_no',
      key: 'event_no',
      width: 140,
      render: (text: string, record: BaggageEvent) => (
        <Space>
          {record.is_overdue && <Tooltip title="逾期"><WarningOutlined style={{ color: 'red' }} /></Tooltip>}
          <a onClick={() => navigate(`/events/${record.id}`)}>{text}</a>
        </Space>
      )
    },
    {
      title: '事件类型',
      dataIndex: 'event_type',
      key: 'event_type',
      width: 100,
      render: (text: string) => {
        const icons: Record<string, string> = {
          '遗失行李': '🔍',
          '查找派单': '📦',
          '赔付确认': '💰'
        }
        return <span>{icons[text] || ''} {text}</span>
      }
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
      width: 100
    },
    {
      title: '责任人',
      dataIndex: 'responsible_person',
      key: 'responsible_person',
      width: 100
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 80,
      render: (text: string) => (
        <Tag color={priorityColorMap[text]}>{text}</Tag>
      )
    },
    {
      title: '截止时间',
      dataIndex: 'deadline',
      key: 'deadline',
      width: 170,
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
      width: 100
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (text: string) => (
        <Tag color={statusColorMap[text]}>{text}</Tag>
      )
    },
    {
      title: '异常标签',
      dataIndex: 'abnormal_tags',
      key: 'abnormal_tags',
      width: 180,
      render: (text: string) => (
        text ? text.split(',').map(tag => <Tag key={tag} color="gold">{tag}</Tag>) : '-'
      )
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, record: BaggageEvent) => (
        <Button
          type="link"
          icon={<EyeOutlined />}
          onClick={() => navigate(`/events/${record.id}`)}
        >
          详情
        </Button>
      )
    }
  ]

  return (
    <div>
      <Title level={3} style={{ marginTop: 0 }}>
        行李事件单列表 - {QUEUE_TYPE_MAP[user?.role || '']}
      </Title>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col span={4}>
          <Card>
            <Statistic
              title="待核验"
              value={stats?.pending || 0}
              prefix={<ClockCircleOutlined style={{ color: '#faad14' }} />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="核验失败"
              value={stats?.failed || 0}
              prefix={<ExclamationCircleOutlined style={{ color: '#ff4d4f' }} />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="核验完成"
              value={stats?.completed || 0}
              prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="逾期"
              value={stats?.overdue || 0}
              prefix={<WarningOutlined style={{ color: '#ff4d4f' }} />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="总数"
              value={stats?.total || 0}
            />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Button type="primary" block onClick={() => navigate('/batch')}>
              批量处理
            </Button>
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
          <Select
            placeholder="事件类型"
            style={{ width: 150 }}
            value={filters.event_type}
            onChange={value => setFilters({ ...filters, event_type: value })}
            allowClear
          >
            {EVENT_TYPE_OPTIONS.map(opt => (
              <Option key={opt.value} value={opt.value}>{opt.label}</Option>
            ))}
          </Select>
          <Select
            placeholder="逾期筛选"
            style={{ width: 150 }}
            value={filters.is_overdue}
            onChange={value => setFilters({ ...filters, is_overdue: value })}
            allowClear
          >
            <Option value={true}>已逾期</Option>
            <Option value={false}>未逾期</Option>
          </Select>
          <Button onClick={() => setFilters({ status: undefined, event_type: undefined, is_overdue: undefined, keyword: '' })}>
            重置筛选
          </Button>
          <Button type="primary" onClick={loadData}>
            刷新
          </Button>
        </Space>
      </Card>

      <Table
        columns={columns}
        dataSource={events}
        rowKey="id"
        loading={loading}
        pagination={{
          pageSize: 10,
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total) => `共 ${total} 条`
        }}
        scroll={{ x: 1300 }}
      />
    </div>
  )
}

export default EventList
