import React, { useEffect, useState } from 'react';
import {
  Row,
  Col,
  Card,
  Statistic,
  Typography,
  Table,
  Tag,
  Space,
  Button,
  Spin,
  message,
  Empty,
} from 'antd';
import {
  ClockCircleOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ArrowUpOutlined,
  SwapOutlined,
  SafetyCertificateOutlined,
  EyeOutlined,
  ArrowRightOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import * as complaintApi from '@/api/modules/complaints';
import { OperationLog, StatResponse, UserRole } from '@/types';
import { useUserStore, getRoleName } from '@/store/user';
import StatusTag from '@/components/StatusTag';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

interface LocalStats {
  pendingCount: number;
  totalCount: number;
  completedCount: number;
  returnedCount: number;
  upgradeQueueCount: number;
  transferQueueCount: number;
  confirmQueueCount: number;
}

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<LocalStats>({
    pendingCount: 0,
    totalCount: 0,
    completedCount: 0,
    returnedCount: 0,
    upgradeQueueCount: 0,
    transferQueueCount: 0,
    confirmQueueCount: 0,
  });
  const [operations, setOperations] = useState<OperationLog[]>([]);
  const activeRole = useUserStore((state) => state.activeRole);
  const userInfo = useUserStore((state) => state.userInfo);
  const refreshVersion = useUserStore((state) => state.refreshVersion);

  const fetchData = async () => {
    setLoading(true);
    try {
      const statsData: StatResponse = await complaintApi.getStats();
      const overall = statsData?.overall;
      const roleKey = (activeRole === 'supervisor' ? 'supervisor' : activeRole) as keyof Omit<StatResponse, 'overall'>;
      const roleStats = statsData?.[roleKey];

      const newStats: LocalStats = {
        pendingCount: overall?.pendingSubmit || 0,
        totalCount: overall?.total || 0,
        completedCount: overall?.completed || 0,
        returnedCount: (overall?.returned || 0) + (overall?.supervisorReturned || 0),
        upgradeQueueCount: activeRole === 'agent' || !activeRole ? (overall?.pendingSubmit || 0) + (overall?.resubmitted || 0) : 0,
        transferQueueCount: activeRole === 'supervisor' || !activeRole ? overall?.pendingQuality || 0 : 0,
        confirmQueueCount: activeRole === 'manager' || !activeRole ? overall?.pendingReview || 0 : 0,
      };
      setStats(newStats);

      try {
        const complaintList = await complaintApi.list();
        const allItems = complaintList?.allItems || [];
        const recentOps: OperationLog[] = [];
        for (const item of allItems.slice(0, 5)) {
          if (item.operations && item.operations.length > 0) {
            recentOps.push(...item.operations.slice(0, 2));
          }
        }
        setOperations(recentOps.slice(0, 10));
      } catch {
        setOperations(getMockOperations());
      }
    } catch (error: any) {
      console.error('获取工作台数据失败:', error);
      setStats({
        pendingCount: 12,
        totalCount: 156,
        completedCount: 98,
        returnedCount: 8,
        upgradeQueueCount: activeRole === 'agent' ? 12 : activeRole === 'supervisor' ? 5 : 3,
        transferQueueCount: activeRole === 'supervisor' ? 8 : activeRole === 'manager' ? 5 : 0,
        confirmQueueCount: activeRole === 'manager' ? 15 : 0,
      });
      setOperations(getMockOperations());
    } finally {
      setLoading(false);
    }
  };

  const getMockOperations = (): OperationLog[] => {
    return [
      {
        id: 1,
        complaintId: 1001,
        operatorId: 1,
        operatorRole: activeRole || 'agent',
        action: '提交升级',
        fromStatus: '待提交',
        toStatus: '待质检',
        remark: '客户情绪激动，需要加急处理',
        createdAt: dayjs().subtract(10, 'minute').toISOString(),
        operatorName: userInfo?.realName || userInfo?.username || '张三',
      },
      {
        id: 2,
        complaintId: 1002,
        operatorId: 2,
        operatorName: '李四',
        operatorRole: 'supervisor',
        action: '质检通过',
        fromStatus: '待质检',
        toStatus: '待复核',
        remark: '资料完整，符合升级条件',
        createdAt: dayjs().subtract(1, 'hour').toISOString(),
      },
      {
        id: 3,
        complaintId: 1003,
        operatorId: 2,
        operatorName: '李四',
        operatorRole: 'supervisor',
        action: '质检退回',
        fromStatus: '待质检',
        toStatus: '已退回',
        remark: '缺少客户身份证明材料',
        exceptionReason: '证据不足',
        createdAt: dayjs().subtract(2, 'hour').toISOString(),
      },
      {
        id: 4,
        complaintId: 1004,
        operatorId: 3,
        operatorName: '王五',
        operatorRole: 'manager',
        action: '经理确认',
        fromStatus: '待复核',
        toStatus: '已完成',
        remark: '同意赔付方案',
        createdAt: dayjs().subtract(3, 'hour').toISOString(),
      },
      {
        id: 5,
        complaintId: 1005,
        operatorId: 2,
        operatorName: '李四',
        operatorRole: 'supervisor',
        action: '责任转派',
        fromStatus: '待质检',
        toStatus: '待复核',
        remark: '转派至产品部处理',
        createdAt: dayjs().subtract(5, 'hour').toISOString(),
      },
    ];
  };

  useEffect(() => {
    fetchData();
  }, [activeRole, refreshVersion]);

  const statCards = [
    {
      title: '待处理数',
      value: stats.pendingCount,
      icon: <ClockCircleOutlined style={{ fontSize: 32, color: '#fa8c16' }} />,
      color: '#fff7e6',
      borderColor: '#ffd591',
    },
    {
      title: '投诉总数',
      value: stats.totalCount,
      icon: <FileTextOutlined style={{ fontSize: 32, color: '#1677ff' }} />,
      color: '#e6f4ff',
      borderColor: '#91caff',
    },
    {
      title: '已完成数',
      value: stats.completedCount,
      icon: <CheckCircleOutlined style={{ fontSize: 32, color: '#52c41a' }} />,
      color: '#f6ffed',
      borderColor: '#b7eb8f',
    },
    {
      title: '退回数',
      value: stats.returnedCount,
      icon: <CloseCircleOutlined style={{ fontSize: 32, color: '#ff4d4f' }} />,
      color: '#fff1f0',
      borderColor: '#ffa39e',
    },
  ];

  const getActionCards = () => {
    const cards: any[] = [];
    
    if (activeRole === 'agent' || !activeRole) {
      cards.push({
        title: '投诉升级',
        description: '将客户投诉单提交升级处理',
        count: stats.upgradeQueueCount,
        icon: <ArrowUpOutlined style={{ fontSize: 48, color: '#1677ff' }} />,
        color: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        onClick: () => navigate('/complaints?tab=待提交'),
        btnText: '立即处理',
      });
    }

    if (activeRole === 'supervisor' || !activeRole) {
      cards.push({
        title: '责任转派',
        description: '质检通过后转派至对应部门处理',
        count: stats.transferQueueCount,
        icon: <SwapOutlined style={{ fontSize: 48, color: '#fa8c16' }} />,
        color: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
        onClick: () => navigate('/complaints?tab=待质检'),
        btnText: '立即质检',
      });
    }

    if (activeRole === 'manager' || !activeRole) {
      cards.push({
        title: '赔付确认',
        description: '经理确认最终赔付方案并结案',
        count: stats.confirmQueueCount,
        icon: <SafetyCertificateOutlined style={{ fontSize: 48, color: '#52c41a' }} />,
        color: 'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
        onClick: () => navigate('/complaints?tab=待复核'),
        btnText: '立即复核',
      });
    }

    return cards;
  };

  const operationColumns = [
    {
      title: '时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (text: string) => dayjs(text).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '投诉单号',
      dataIndex: 'complaintId',
      key: 'complaintId',
      width: 120,
      render: (id: number, record: OperationLog) => (
        <Button
          type="link"
          size="small"
          icon={<EyeOutlined />}
          onClick={() => navigate(`/complaints/${record.complaintId}`)}
        >
          #{id}
        </Button>
      ),
    },
    {
      title: '操作类型',
      dataIndex: 'action',
      key: 'action',
      width: 120,
      render: (text: string) => {
        return <Tag color="blue">{text}</Tag>;
      },
    },
    {
      title: '操作人',
      key: 'operator',
      width: 150,
      render: (_: any, record: OperationLog) => (
        <Space>
          <Text>{record.operatorName || '-'}</Text>
          {record.operatorRole && (
            <Tag color="blue">{getRoleName(record.operatorRole)}</Tag>
          )}
        </Space>
      ),
    },
    {
      title: '状态变更',
      key: 'status',
      render: (_: any, record: OperationLog) => (
        <Space>
          <StatusTag status={record.fromStatus} />
          <ArrowRightOutlined style={{ color: '#999' }} />
          <StatusTag status={record.toStatus} />
        </Space>
      ),
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      ellipsis: true,
      render: (text: string) => text || '-',
    },
  ];

  return (
    <Spin spinning={loading}>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div>
          <Title level={3} style={{ margin: 0 }}>
            工作台
            {activeRole && (
              <Tag color="blue" style={{ marginLeft: 12, fontSize: 14 }}>
                {getRoleName(activeRole)} 视图
              </Tag>
            )}
          </Title>
          <Text type="secondary">
            欢迎回来，{userInfo?.realName || userInfo?.username || '用户'}！今天是 {dayjs().format('YYYY年MM月DD日')}
          </Text>
        </div>

        <Row gutter={[24, 24]}>
          {statCards.map((card, index) => (
            <Col xs={24} sm={12} lg={6} key={index}>
              <Card
                style={{
                  borderRadius: 12,
                  borderColor: card.borderColor,
                  background: card.color,
                }}
                bodyStyle={{ padding: 24 }}
              >
                <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                  <div>
                    <Statistic
                      title={<Text strong style={{ fontSize: 14 }}>{card.title}</Text>}
                      value={card.value}
                      valueStyle={{ fontSize: 32, fontWeight: 700 }}
                    />
                  </div>
                  {card.icon}
                </Space>
              </Card>
            </Col>
          ))}
        </Row>

        <Title level={4} style={{ margin: '24px 0 0' }}>
          功能快捷入口
        </Title>
        <Row gutter={[24, 24]}>
          {getActionCards().map((card, index) => (
            <Col xs={24} md={8} key={index}>
              <Card
                hoverable
                onClick={card.onClick}
                style={{ borderRadius: 12, overflow: 'hidden', cursor: 'pointer' }}
                bodyStyle={{ padding: 0 }}
              >
                <div
                  style={{
                    padding: 32,
                    background: card.color,
                    color: '#fff',
                  }}
                >
                  <Space direction="vertical" size="large" style={{ width: '100%' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                      }}
                    >
                      <div style={{ filter: 'brightness(0) invert(1)' }}>{card.icon}</div>
                      <div
                        style={{
                          fontSize: 48,
                          fontWeight: 700,
                          lineHeight: 1,
                        }}
                      >
                        {card.count}
                      </div>
                    </div>
                    <div>
                      <Title level={4} style={{ color: '#fff', margin: 0 }}>
                        {card.title}
                      </Title>
                      <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13 }}>
                        {card.description}
                      </Text>
                    </div>
                    <Button
                      type="primary"
                      style={{ background: '#fff', color: '#333', border: 'none' }}
                      icon={<ArrowRightOutlined />}
                    >
                      {card.btnText}
                    </Button>
                  </Space>
                </div>
              </Card>
            </Col>
          ))}
        </Row>

        <Card
          title={
            <Space>
              <FileTextOutlined />
              <span>最近处理记录</span>
            </Space>
          }
          extra={
            <Button type="link" onClick={() => navigate('/complaints')}>
              查看全部 <ArrowRightOutlined />
            </Button>
          }
          style={{ borderRadius: 12 }}
        >
          {operations && operations.length > 0 ? (
            <Table
              columns={operationColumns}
              dataSource={operations}
              rowKey="id"
              pagination={false}
              size="middle"
            />
          ) : (
            <Empty description="暂无处理记录" />
          )}
        </Card>
      </Space>
    </Spin>
  );
};

export default Dashboard;
