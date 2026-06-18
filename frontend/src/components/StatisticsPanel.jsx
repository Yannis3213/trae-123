import React from 'react'
import { Row, Col, Card, Statistic, Progress, List, Tag, Spin } from 'antd'
import {
  FileTextOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons'
import { getStatistics } from '../api/index.js'
import { STAGE_MAP } from '../utils/constants.js'

function StatisticsPanel() {
  const [loading, setLoading] = React.useState(false)
  const [stats, setStats] = React.useState(null)

  React.useEffect(() => {
    const fetchStats = async () => {
      setLoading(true)
      try {
        const res = await getStatistics()
        setStats(res)
      } catch (e) {
      } finally {
        setLoading(false)
      }
    }
    fetchStats()
  }, [])

  if (loading) {
    return (
      <div className="spin-container">
        <Spin />
      </div>
    )
  }

  if (!stats) {
    return null
  }

  const stageData = [
    { key: 'booking', count: stats.booking || 0 },
    { key: 'sorting', count: stats.sorting || 0 },
    { key: 'sales', count: stats.sales || 0 },
  ]
  const totalStages = stageData.reduce((a, b) => a + b.count, 0) || 1
  const totalVerified = (stats.verify_completed || 0) + (stats.verify_failed || 0)
  const passRate = totalVerified > 0 ? Math.round(((stats.verify_completed || 0) / totalVerified) * 100) : 0

  return (
    <div className="statistics-panel">
      <Row gutter={[16, 16]}>
        <Col span={12}>
          <Card>
            <Statistic
              title="任务总数"
              value={stats.total || 0}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card>
            <Statistic
              title="待核验"
              value={stats.pending_verify || 0}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card>
            <Statistic
              title="核验失败"
              value={stats.verify_failed || 0}
              prefix={<CloseCircleOutlined />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col span={12}>
          <Card>
            <Statistic
              title="核验完成"
              value={stats.verify_completed || 0}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <Card title="各阶段任务分布" style={{ marginTop: 16 }}>
        <List
          dataSource={stageData}
          renderItem={({ key, count }) => (
            <List.Item key={key}>
              <div style={{ width: '100%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <Tag color={STAGE_MAP[key]?.color}>{STAGE_MAP[key]?.label}</Tag>
                  <span>{count} 项</span>
                </div>
                <Progress
                  percent={Math.round((count / totalStages) * 100)}
                  showInfo={false}
                  strokeColor={
                    key === 'booking' ? '#2f54eb' : key === 'sorting' ? '#722ed1' : '#13c2c2'
                  }
                />
              </div>
            </List.Item>
          )}
        />
      </Card>

      <Card title="核验通过率" style={{ marginTop: 16 }}>
        <Progress
          type="dashboard"
          percent={passRate}
          strokeColor="#52c41a"
        />
        <p style={{ textAlign: 'center', color: '#666', marginTop: 8 }}>
          共完成核验 {totalVerified} 项，通过 {stats.verify_completed || 0} 项
        </p>
      </Card>
    </div>
  )
}

export default StatisticsPanel
