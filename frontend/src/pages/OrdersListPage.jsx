import React, { useEffect, useState, useMemo } from 'react';
import { Tabs, Table, Tag, Button, Input, Space, Select, Badge, Empty } from 'antd';
import { PlusOutlined, SearchOutlined, ReloadOutlined, FilterOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ordersApi, statisticsApi } from '../services/api.js';
import { OrderStatus, OrderStatusLabels, OrderStatusColors, UserRole, renderExamEvidenceTag, renderLensEvidenceTag, renderPickupEvidenceTag } from '../types/index.js';
import { useAuthStore } from '../store/auth.js';
import dayjs from 'dayjs';

export default function OrdersListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState(searchParams.get('status') || 'all');
  const [data, setData] = useState({ all: [], pending: [], review: [], approved: [], completed: [] });
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [searchField, setSearchField] = useState('all');

  useEffect(() => {
    loadStats();
    loadOrders();
  }, [activeTab]);

  const loadStats = async () => {
    try {
      const res = await statisticsApi.get();
      if (res.success) setStats(res.data);
    } catch (e) {}
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const paramsMap = {
        all: undefined,
        pending: OrderStatus.PENDING_CORRECTION,
        review: OrderStatus.UNDER_REVIEW,
        approved: OrderStatus.DOCTOR_APPROVED,
        completed: OrderStatus.COMPLETED,
      };
      const res = await ordersApi.list(paramsMap[activeTab], 1, 200);
      if (res.success) {
        const list = res.data || [];
        setData((prev) => ({
          ...prev,
          [activeTab]: list,
        }));
      }
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };

  const displayList = useMemo(() => {
    const list = data[activeTab] || [];
    if (!searchText) return list;
    return list.filter((o) => {
      const text = searchText.toLowerCase();
      switch (searchField) {
        case 'order_no':
          return o.order_no.toLowerCase().includes(text);
        case 'patient_name':
          return o.patient_name.toLowerCase().includes(text);
        case 'patient_phone':
          return o.patient_phone.includes(text);
        default:
          return (
            o.order_no.toLowerCase().includes(text) ||
            o.patient_name.toLowerCase().includes(text) ||
            o.patient_phone.includes(text)
          );
      }
    });
  }, [data, activeTab, searchText, searchField]);

  const columns = [
    {
      title: '订单号',
      dataIndex: 'order_no',
      width: 180,
      fixed: 'left',
      render: (v, r) => <a onClick={() => navigate(`/orders/${r.id}`)}>{v}</a>,
    },
    { title: '患者姓名', dataIndex: 'patient_name', width: 100 },
    { title: '联系电话', dataIndex: 'patient_phone', width: 130 },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (v) => (
        <Badge status={
          v === OrderStatus.PENDING_CORRECTION ? 'warning' :
          v === OrderStatus.UNDER_REVIEW ? 'processing' :
          v === OrderStatus.COMPLETED ? 'success' : 'error'
        } text={<Tag color={OrderStatusColors[v]}>{OrderStatusLabels[v]}</Tag>} />
      ),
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
    {
      title: '版本',
      dataIndex: 'version',
      width: 70,
      render: (v) => `v${v}`,
    },
    {
      title: '操作',
      key: 'action',
      width: 140,
      fixed: 'right',
      render: (_, r) => (
        <Space size="small">
          <Button type="link" size="small" onClick={() => navigate(`/orders/${r.id}`)}>
            详情
          </Button>
          {(r.status === OrderStatus.PENDING_CORRECTION || r.status === OrderStatus.REJECTED) && user?.role === UserRole.OPTOMETRIST && (
            <Button type="link" size="small" onClick={() => navigate(`/orders/${r.id}`)}>
              补正
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const canCreate = user?.role === UserRole.OPTOMETRIST;

  const tabItems = [
    {
      key: 'all',
      label: (
        <span>
          全部订单
          {stats && <Badge count={stats.total} style={{ marginLeft: 8, backgroundColor: '#1677ff' }} />}
        </span>
      ),
    },
    {
      key: 'pending',
      label: (
        <span>
          待补正
          {stats && <Badge count={stats.pending_correction} style={{ marginLeft: 8, backgroundColor: '#fa8c16' }} />}
        </span>
      ),
    },
    {
      key: 'review',
      label: (
        <span>
          医生复核中
          {stats && <Badge count={stats.under_review} style={{ marginLeft: 8 }} />}
        </span>
      ),
    },
    {
      key: 'approved',
      label: (
        <span>
          待主管办结
          {stats && <Badge count={stats.doctor_approved} style={{ marginLeft: 8, backgroundColor: '#13c2c2' }} />}
        </span>
      ),
    },
    {
      key: 'completed',
      label: (
        <span>
          办结
          {stats && <Badge count={stats.completed} style={{ marginLeft: 8, backgroundColor: '#52c41a' }} />}
        </span>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">配镜订单列表</h2>
          <div style={{ color: '#8c8c8c', fontSize: 13, marginTop: 4 }}>
            按状态分组查看配镜订单，点击订单号查看详情
          </div>
        </div>
        <Space>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/orders/create')}>
              新建配镜订单
            </Button>
          )}
          <Button icon={<ReloadOutlined />} onClick={loadOrders}>
            刷新
          </Button>
        </Space>
      </div>

      <div style={{ marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <Select
          value={searchField}
          onChange={setSearchField}
          style={{ width: 140 }}
          options={[
            { value: 'all', label: <span><FilterOutlined /> 全部字段</span> },
            { value: 'order_no', label: '订单号' },
            { value: 'patient_name', label: '患者姓名' },
            { value: 'patient_phone', label: '联系电话' },
          ]}
        />
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="搜索订单号、患者姓名或电话"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          style={{ width: 360 }}
        />
      </div>

      <div className="order-tabs">
        <Tabs
          activeKey={activeTab}
          onChange={(k) => {
            setActiveTab(k);
          }}
          items={tabItems}
          tabBarExtraContent={
            <Space>
              <Button onClick={() => navigate('/batch')}>批量处理</Button>
              <Button onClick={() => navigate('/statistics')}>统计导出</Button>
            </Space>
          }
        />
      </div>

      {displayList.length === 0 ? (
        <Empty description="暂无订单数据" />
      ) : (
        <Table
          dataSource={displayList}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            pageSize: 20,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (t) => `共 ${t} 条记录`,
          }}
          scroll={{ x: 1200 }}
        />
      )}
    </div>
  );
}
