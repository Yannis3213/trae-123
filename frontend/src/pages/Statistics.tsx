import { useEffect, useState } from 'react';
import { Card, Row, Col, Statistic, Table, Tag, Progress, Space } from 'antd';
import { getLeaseList } from '@/api/lease';
import { LeaseApplication, LeaseStatus, ProcessStage } from '@/types';
import { statusColorMap, stageColorMap } from '@/utils/format';

const Statistics = () => {
  const [list, setList] = useState<LeaseApplication[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const res = await getLeaseList({ page: 1, pageSize: 1000 });
      setList(res.data?.list || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const total = list.length;
  const pending = list.filter((l) => l.status === LeaseStatus.PENDING).length;
  const approved = list.filter((l) => l.status === LeaseStatus.APPROVED).length;
  const synced = list.filter((l) => l.status === LeaseStatus.SYNCED).length;
  const overdue = list.filter((l) => l.isOverdue).length;
  const missingDocs = list.filter((l) => l.hasMissingDocs).length;
  const totalAttachments = list.reduce((sum, l) => sum + (l.attachments?.length || 0), 0);

  const stageStats = [
    { name: ProcessStage.TENANT_SIGNING, count: list.filter((l) => l.currentStage === ProcessStage.TENANT_SIGNING).length },
    { name: ProcessStage.ROOM_STATUS_CONFIRM, count: list.filter((l) => l.currentStage === ProcessStage.ROOM_STATUS_CONFIRM).length },
    { name: ProcessStage.CHECKIN_HANDOVER, count: list.filter((l) => l.currentStage === ProcessStage.CHECKIN_HANDOVER).length }
  ];

  const overdueList = list.filter((l) => l.isOverdue);

  return (
    <div>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4}>
          <Card>
            <Statistic title="总申请数" value={total} valueStyle={{ color: '#1677ff' }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic
              title="待审核"
              value={pending}
              suffix={`/ ${total}`}
              valueStyle={{ color: '#fa8c16' }}
            />
            <Progress percent={total ? Math.round((pending / total) * 100) : 0} showInfo={false} />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic title="审核通过" value={approved} valueStyle={{ color: '#1677ff' }} />
            <Progress percent={total ? Math.round((approved / total) * 100) : 0} showInfo={false} />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic title="已同步" value={synced} valueStyle={{ color: '#52c41a' }} />
            <Progress percent={total ? Math.round((synced / total) * 100) : 0} showInfo={false} strokeColor="#52c41a" />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic title="超期未处理" value={overdue} valueStyle={{ color: '#ff4d4f' }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic title="缺材料" value={missingDocs} valueStyle={{ color: '#fa8c16' }} />
          </Card>
        </Col>
        <Col span={4}>
          <Card>
            <Statistic title="附件总数" value={totalAttachments} suffix="个" valueStyle={{ color: '#722ed1' }} />
          </Card>
        </Col>
      </Row>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        {stageStats.map((s) => (
          <Col span={8} key={s.name}>
            <Card title={`阶段统计 - ${s.name}`} size="small">
              <Space align="center">
                <Tag color={stageColorMap[s.name]}>{s.name}</Tag>
                <Statistic value={s.count} />
              </Space>
              <Progress percent={total ? Math.round((s.count / total) * 100) : 0} />
            </Card>
          </Col>
        ))}
      </Row>

      <Card title="超期未处理申请明细" size="small" loading={loading}>
        <Table
          rowKey="id"
          size="small"
          dataSource={overdueList}
          bordered
          pagination={false}
          columns={[
            { title: '租约号', dataIndex: 'leaseNo', key: 'leaseNo' },
            { title: '租客', dataIndex: 'tenantName', key: 'tenantName' },
            { title: '房号', dataIndex: 'roomNo', key: 'roomNo' },
            {
              title: '状态',
              dataIndex: 'status',
              key: 'status',
              render: (v) => (v ? <Tag color={statusColorMap[v as LeaseStatus]}>{v}</Tag> : null)
            },
            {
              title: '阶段',
              dataIndex: 'currentStage',
              key: 'currentStage',
              render: (v) => (v ? <Tag color={stageColorMap[v as ProcessStage]}>{v}</Tag> : null)
            },
            {
              title: '超期时长',
              dataIndex: 'overdueHours',
              key: 'overdueHours',
              render: (v) => <span style={{ color: '#ff4d4f', fontWeight: 600 }}>{v} 小时</span>
            }
          ]}
          locale={{ emptyText: '暂无超期数据，处理及时！' }}
        />
      </Card>
    </div>
  );
};

export default Statistics;
