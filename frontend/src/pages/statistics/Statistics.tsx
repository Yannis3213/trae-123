import { useState, useEffect } from 'react';
import { Card, Row, Col, Statistic, List, Avatar, Progress, Space, Tag } from 'antd';
import {
  FileTextOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  TeamOutlined,
  ExclamationCircleOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import type { StatisticsData, RoleStatistics } from '@/types';
import { getStatistics } from '@/api/statistics';

const Statistics = () => {
  const [statistics, setStatistics] = useState<StatisticsData | null>(null);
  const [roleStats, setRoleStats] = useState<RoleStatistics[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await getStatistics();
      setStatistics(result.statusStats);
      setRoleStats(result.roleStats);
    } catch (error) {
      console.error('加载统计数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  if (!statistics) return null;

  const statusCards = [
    { title: '待接单', value: statistics.pending, icon: <ClockCircleOutlined />, color: '#faad14', bgColor: '#fffbe6' },
    { title: '已接单', value: statistics.accepted, icon: <FileTextOutlined />, color: '#1890ff', bgColor: '#e6f7ff' },
    { title: '验收通过', value: statistics.passed, icon: <CheckCircleOutlined />, color: '#52c41a', bgColor: '#f6ffed' },
    { title: '复核通过', value: statistics.reviewed, icon: <CheckCircleOutlined />, color: '#722ed1', bgColor: '#f9f0ff' },
    { title: '已归档', value: statistics.archived, icon: <FileTextOutlined />, color: '#13c2c2', bgColor: '#e6fffb' },
    { title: '异常总数', value: statistics.abnormal, icon: <WarningOutlined />, color: '#ff4d4f', bgColor: '#fff1f0' },
  ];

  const abnormalItems = [
    { name: '缺材料', value: statistics.lackOfMaterial, color: '#fa8c16', icon: <ExclamationCircleOutlined /> },
    { name: '逾期', value: statistics.overdue, color: '#ff4d4f', icon: <ClockCircleOutlined /> },
    { name: '退回补正', value: statistics.returned, color: '#eb2f96', icon: <RollbackOutlined /> },
  ];

  return (
    <div>
      <Card title="数据概览" style={{ marginBottom: 16 }} loading={loading}>
        <Row gutter={16}>
          <Col span={4}>
            <Statistic
              title="总记录数"
              value={statistics.total}
              prefix={<FileTextOutlined />}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title="待处理"
              value={statistics.pending + statistics.accepted}
              valueStyle={{ color: '#faad14' }}
              prefix={<ClockCircleOutlined />}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title="已完成"
              value={statistics.archived}
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
            />
          </Col>
          <Col span={4}>
            <Statistic
              title="异常数"
              value={statistics.abnormal}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<WarningOutlined />}
            />
          </Col>
        </Row>
      </Card>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        {statusCards.map((card, index) => (
          <Col span={4} key={index}>
            <Card style={{ backgroundColor: card.bgColor, border: 'none' }}>
              <Space>
                {card.icon}
                <div>
                  <p style={{ margin: 0, color: '#666', fontSize: 14 }}>{card.title}</p>
                  <p style={{ margin: 0, fontSize: 28, fontWeight: 'bold', color: card.color }}>
                    {card.value}
                  </p>
                </div>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>

      <Row gutter={16}>
        <Col span={12}>
          <Card title="各状态分布" loading={loading}>
            <List
              dataSource={[
                { name: '待接单', value: statistics.pending, color: '#faad14' },
                { name: '已接单', value: statistics.accepted, color: '#1890ff' },
                { name: '验收通过', value: statistics.passed, color: '#52c41a' },
                { name: '复核通过', value: statistics.reviewed, color: '#722ed1' },
                { name: '已归档', value: statistics.archived, color: '#13c2c2' },
                { name: '异常', value: statistics.abnormal, color: '#ff4d4f' },
              ]}
              renderItem={(item) => (
                <List.Item>
                  <List.Item.Meta
                    title={
                      <Space>
                        <span
                          style={{
                            display: 'inline-block',
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            backgroundColor: item.color,
                          }}
                        />
                        {item.name}
                      </Space>
                    }
                    description={
                      <Progress
                        percent={Math.round((item.value / statistics.total) * 100)}
                        showInfo={false}
                        strokeColor={item.color}
                        size="small"
                      />
                    }
                  />
                  <div style={{ fontWeight: 'bold' }}>{item.value}</div>
                </List.Item>
              )}
            />
          </Card>
        </Col>

        <Col span={12}>
          <Card title="角色统计" loading={loading}>
            <List
              dataSource={roleStats}
              renderItem={(item) => (
                <List.Item>
                  <List.Item.Meta
                    avatar={
                      <Avatar icon={<TeamOutlined />} style={{ backgroundColor: '#1890ff' }} />
                    }
                    title={item.roleName}
                    description={`处理数量：${item.count}`}
                  />
                  <Progress
                    type="circle"
                    percent={Math.round((item.count / statistics.total) * 100)}
                    size={60}
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default Statistics;
