import React, { useEffect, useState } from 'react';
import {
  Card, Row, Col, Statistic, Button, Table, Tag, Select, DatePicker, Progress,
  Empty, Space, message,
} from 'antd';
import {
  BarChartOutlined, DownloadOutlined, FileTextOutlined,
  CheckCircleOutlined, ClockCircleOutlined, WarningOutlined,
  TeamOutlined, EyeOutlined, ShoppingCartOutlined, BellOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { statisticsApi, ordersApi, exportApi } from '../services/api.js';
import {
  OrderStatus, OrderStatusLabels, OrderStatusColors,
  renderExamEvidenceTag, renderLensEvidenceTag, renderPickupEvidenceTag,
} from '../types/index.js';
import dayjs from 'dayjs';

export default function StatisticsPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [allOrders, setAllOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exportStatus, setExportStatus] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, oRes] = await Promise.all([
        statisticsApi.get(),
        ordersApi.list(undefined, 1, 500),
      ]);
      if (sRes.success) setStats(sRes.data);
      if (oRes.success) setAllOrders(oRes.data || []);
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await exportApi.orders(exportStatus || undefined);
      if (res) {
        const blob = new Blob([res], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `配镜订单_${dayjs().format('YYYYMMDD_HHmm')}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        message.success('导出成功');
      }
    } catch (e) {
    } finally {
      setExporting(false);
    }
  };

  const columns = [
    {
      title: '订单号',
      dataIndex: 'order_no',
      width: 180,
      render: (v, r) => <a onClick={() => navigate(`/orders/${r.id}`)}>{v}</a>,
    },
    { title: '患者姓名', dataIndex: 'patient_name', width: 100 },
    { title: '联系电话', dataIndex: 'patient_phone', width: 130 },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (v) => <Tag color={OrderStatusColors[v]}>{OrderStatusLabels[v]}</Tag>,
    },
    {
      title: '验光证据',
      dataIndex: 'exam_evidence_attachments',
      width: 100,
      render: (v) => { const t = renderExamEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    {
      title: '镜片证据',
      dataIndex: 'lens_order_evidence_attachments',
      width: 100,
      render: (v) => { const t = renderLensEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    {
      title: '取镜证据',
      dataIndex: 'pickup_evidence_attachments',
      width: 100,
      render: (v) => { const t = renderPickupEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    { title: '创建人', dataIndex: 'created_by_name', width: 90 },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 160,
      render: (v) => dayjs(v).format('YYYY-MM-DD HH:mm'),
    },
  ];

  const total = stats?.total || 1;
  const pending = stats?.pending_correction || 0;
  const review = stats?.under_review || 0;
  const approved = stats?.doctor_approved || 0;
  const completed = stats?.completed || 0;

  const examCompletion = allOrders.length > 0
    ? Math.round((allOrders.filter((o) => Array.isArray(o.exam_evidence_attachments) && o.exam_evidence_attachments.length > 0).length / allOrders.length) * 100)
    : 0;
  const lensCompletion = allOrders.length > 0
    ? Math.round((allOrders.filter((o) => Array.isArray(o.lens_order_evidence_attachments) && o.lens_order_evidence_attachments.length > 0).length / allOrders.length) * 100)
    : 0;
  const pickupCompletion = allOrders.length > 0
    ? Math.round((allOrders.filter((o) => Array.isArray(o.pickup_evidence_attachments) && o.pickup_evidence_attachments.length > 0).length / allOrders.length) * 100)
    : 0;

  const creatorStats = {};
  allOrders.forEach((o) => {
    const key = o.created_by_name || '未知';
    if (!creatorStats[key]) creatorStats[key] = { total: 0, pending: 0, review: 0, completed: 0 };
    creatorStats[key].total += 1;
    if (o.status === OrderStatus.PENDING_CORRECTION) creatorStats[key].pending += 1;
    if (o.status === OrderStatus.UNDER_REVIEW) creatorStats[key].review += 1;
    if (o.status === OrderStatus.COMPLETED) creatorStats[key].completed += 1;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title"><BarChartOutlined style={{ marginRight: 8 }} />统计与导出</h2>
          <div style={{ color: '#8c8c8c', fontSize: 13, marginTop: 4 }}>
            查看订单状态统计、材料完整度、人员业绩，并支持 CSV 导出
          </div>
        </div>
        <Space>
          <Select
            placeholder="选择导出状态（默认全部）"
            value={exportStatus || undefined}
            onChange={setExportStatus}
            allowClear
            style={{ width: 180 }}
            options={[
              { value: '', label: '全部状态' },
              { value: OrderStatus.PENDING_CORRECTION, label: '待补正' },
              { value: OrderStatus.UNDER_REVIEW, label: '医生复核中' },
              { value: OrderStatus.DOCTOR_APPROVED, label: '待主管办结' },
              { value: OrderStatus.COMPLETED, label: '办结' },
            ]}
          />
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            onClick={handleExport}
            loading={exporting}
          >
            导出 CSV
          </Button>
          <Button onClick={loadData}>刷新</Button>
        </Space>
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col span={6}>
          <Card style={{ background: 'linear-gradient(135deg, #fff7e6, #ffe7ba)' }}>
            <Statistic
              title={<span><WarningOutlined style={{ color: '#fa8c16' }} /> 待补正</span>}
              value={pending}
              valueStyle={{ color: '#d46b08' }}
              suffix={<span style={{ fontSize: 14, fontWeight: 400 }}>
                ({total > 0 ? Math.round((pending / total) * 100) : 0}%)
              </span>}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card style={{ background: 'linear-gradient(135deg, #e6f4ff, #91caff)' }}>
            <Statistic
              title={<span><ClockCircleOutlined style={{ color: '#1677ff' }} /> 医生复核中</span>}
              value={review}
              valueStyle={{ color: '#0958d9' }}
              suffix={<span style={{ fontSize: 14, fontWeight: 400 }}>
                ({total > 0 ? Math.round((review / total) * 100) : 0}%)
              </span>}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card style={{ background: 'linear-gradient(135deg, #e6fffb, #87e8de)' }}>
            <Statistic
              title={<span><CheckCircleOutlined style={{ color: '#13c2c2' }} /> 待主管办结</span>}
              value={approved}
              valueStyle={{ color: '#08979c' }}
              suffix={<span style={{ fontSize: 14, fontWeight: 400 }}>
                ({total > 0 ? Math.round((approved / total) * 100) : 0}%)
              </span>}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card style={{ background: 'linear-gradient(135deg, #f6ffed, #95de64)' }}>
            <Statistic
              title={<span><CheckCircleOutlined style={{ color: '#52c41a' }} /> 已办结</span>}
              value={completed}
              valueStyle={{ color: '#389e0d' }}
              suffix={<span style={{ fontSize: 14, fontWeight: 400 }}>
                ({total > 0 ? Math.round((completed / total) * 100) : 0}%)
              </span>}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col span={8}>
          <Card title={<span><EyeOutlined style={{ color: '#1677ff' }} /> 验光证据完整度</span>}>
            <Progress
              type="dashboard"
              percent={examCompletion}
              strokeColor={examCompletion >= 80 ? '#52c41a' : examCompletion >= 60 ? '#1677ff' : '#fa8c16'}
            />
            <div style={{ textAlign: 'center', marginTop: 8, fontSize: 13, color: '#8c8c8c' }}>
              {allOrders.filter((o) => Array.isArray(o.exam_evidence_attachments) && o.exam_evidence_attachments.length > 0).length} / {allOrders.length} 份已上传
            </div>
          </Card>
        </Col>
        <Col span={8}>
          <Card title={<span><ShoppingCartOutlined style={{ color: '#52c41a' }} /> 镜片证据完整度</span>}>
            <Progress
              type="dashboard"
              percent={lensCompletion}
              strokeColor={lensCompletion >= 80 ? '#52c41a' : lensCompletion >= 60 ? '#1677ff' : '#fa8c16'}
            />
            <div style={{ textAlign: 'center', marginTop: 8, fontSize: 13, color: '#8c8c8c' }}>
              {allOrders.filter((o) => Array.isArray(o.lens_order_evidence_attachments) && o.lens_order_evidence_attachments.length > 0).length} / {allOrders.length} 份已上传
            </div>
          </Card>
        </Col>
        <Col span={8}>
          <Card title={<span><BellOutlined style={{ color: '#fa8c16' }} /> 取镜证据完整度</span>}>
            <Progress
              type="dashboard"
              percent={pickupCompletion}
              strokeColor={pickupCompletion >= 80 ? '#52c41a' : pickupCompletion >= 60 ? '#1677ff' : '#fa8c16'}
            />
            <div style={{ textAlign: 'center', marginTop: 8, fontSize: 13, color: '#8c8c8c' }}>
              {allOrders.filter((o) => Array.isArray(o.pickup_evidence_attachments) && o.pickup_evidence_attachments.length > 0).length} / {allOrders.length} 份已上传
            </div>
          </Card>
        </Col>
      </Row>

      <Card
        title={<span><TeamOutlined style={{ marginRight: 8 }} />人员创建统计</span>}
        style={{ marginBottom: 20 }}
      >
        {Object.keys(creatorStats).length === 0 ? (
          <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Table
            dataSource={Object.entries(creatorStats).map(([name, s]) => ({
              key: name,
              name,
              total: s.total,
              pending: s.pending,
              review: s.review,
              completed: s.completed,
              rate: s.total > 0 ? Math.round((s.completed / s.total) * 100) : 0,
            }))}
            pagination={false}
            columns={[
              { title: '创建人', dataIndex: 'name', width: 200 },
              {
                title: '总数',
                dataIndex: 'total',
                width: 120,
                render: (v) => <strong>{v}</strong>,
              },
              {
                title: '待补正',
                dataIndex: 'pending',
                width: 120,
                render: (v) => <Tag color="orange">{v}</Tag>,
              },
              {
                title: '复核中',
                dataIndex: 'review',
                width: 120,
                render: (v) => <Tag color="blue">{v}</Tag>,
              },
              {
                title: '已办结',
                dataIndex: 'completed',
                width: 120,
                render: (v) => <Tag color="green">{v}</Tag>,
              },
              {
                title: '办结率',
                dataIndex: 'rate',
                render: (v) => (
                  <Progress percent={v} size="small" showInfo style={{ minWidth: 140 }} />
                ),
              },
            ]}
          />
        )}
      </Card>

      <Card
        title={
          <span>
            <FileTextOutlined style={{ marginRight: 8 }} />
            全量订单明细（可直接用于导出参考）
          </span>
        }
      >
        {allOrders.length === 0 ? (
          <Empty description="暂无订单数据" />
        ) : (
          <Table
            dataSource={allOrders}
            columns={columns}
            rowKey="id"
            loading={loading}
            pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
            scroll={{ x: 1200 }}
          />
        )}
      </Card>
    </div>
  );
}
