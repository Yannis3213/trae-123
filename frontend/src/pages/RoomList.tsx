import { useEffect, useState } from 'react';
import { Table, Card, Row, Col, Statistic, Tag } from 'antd';
import { HomeOutlined, CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { getRoomList } from '@/api/room';
import { Room } from '@/types';
import { roomStatusColorMap, formatFileSize } from '@/utils/format';

const RoomList = () => {
  const [list, setList] = useState<Room[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await getRoomList();
      setList(res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const statistics = {
    total: list.length,
    available: list.filter((r) => r.status === '空房').length,
    occupied: list.filter((r) => r.status === '已租').length,
    maintenance: list.filter((r) => r.status === '维修中').length,
  };

  const columns: ColumnsType<Room> = [
    { title: '房号', dataIndex: 'roomNo', key: 'roomNo', width: 100, fixed: 'left' },
    { title: '楼栋', dataIndex: 'building', key: 'building', width: 100 },
    { title: '楼层', dataIndex: 'floor', key: 'floor', width: 100 },
    { title: '户型', dataIndex: 'roomType', key: 'roomType', width: 120 },
    {
      title: '月租金(元)',
      dataIndex: 'monthlyRent',
      key: 'monthlyRent',
      width: 120,
      render: (v) => `¥${v?.toLocaleString() || 0}`,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (v) => (v ? <Tag color={roomStatusColorMap[v]}>{v}</Tag> : '-'),
    },
  ];

  return (
    <div>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="总房间数"
              value={statistics.total}
              prefix={<HomeOutlined style={{ color: '#1677ff' }} />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="空房数"
              value={statistics.available}
              prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="已租数"
              value={statistics.occupied}
              prefix={<HomeOutlined style={{ color: '#1677ff' }} />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="维修中"
              value={statistics.maintenance}
              prefix={<WarningOutlined style={{ color: '#ff4d4f' }} />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
      </Row>

      <Card title="房态列表">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list}
          loading={loading}
          pagination={false}
          bordered
        />
      </Card>
    </div>
  );
};

export default RoomList;
