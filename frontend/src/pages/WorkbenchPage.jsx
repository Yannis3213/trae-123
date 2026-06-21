import React, { useEffect, useState } from 'react';
import { Row, Col, Card, Table, Tag, Button, Statistic, Progress, Empty } from 'antd';
import {
  FileTextOutlined,
  EyeOutlined,
  ShoppingCartOutlined,
  BellOutlined,
  RightOutlined,
  WarningOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { statisticsApi, ordersApi } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';
import { OrderStatus, OrderStatusLabels, OrderStatusColors, UserRole, renderExamEvidenceTag, renderLensEvidenceTag, renderPickupEvidenceTag } from '../types/index.js';
import dayjs from 'dayjs';

export default function WorkbenchPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [stats, setStats] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sRes, oRes] = await Promise.all([
        statisticsApi.get(),
        ordersApi.list(undefined, 1, 10),
      ]);
      if (sRes.success) setStats(sRes.data);
      if (oRes.success) setRecentOrders(oRes.data || []);
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };

  const getRoleTip = () => {
    const tips = {
      [UserRole.OPTOMETRIST]: '您是验光师：负责创建配镜订单和补正订单信息。',
      [UserRole.OPHTHALMOLOGIST]: '您是眼科医生：负责处理复核中的配镜订单，通过或退回。',
      [UserRole.OPERATIONS_MANAGER]: '您是运营主管：负责复核后的最终办结，确认取镜通知。',
    };
    return tips[user?.role] || '';
  };

  const columns = [
    {
      title: '订单号',
      dataIndex: 'order_no',
      width: 160,
      render: (v, r) => (
        <a onClick={() => navigate(`/orders/${r.id}`)}>{v}</a>
      ),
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
      width: 90,
      render: (v) => { const t = renderExamEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    {
      title: '镜片证据',
      dataIndex: 'lens_order_evidence_attachments',
      width: 90,
      render: (v) => { const t = renderLensEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    {
      title: '取镜证据',
      dataIndex: 'pickup_evidence_attachments',
      width: 90,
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

  const total = (stats?.pending_correction || 0) + (stats?.under_review || 0) + (stats?.completed || 0);

  return (
    <div>
      <Card style={{ marginBottom: 20, background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: '#fff', border: 'none' }}>
        <h2 style={{ color: '#fff', margin: 0 }}>
          欢迎回来，{user?.real_name}！
          <span style={{ marginLeft: 12, fontSize: 14, fontWeight: 400, opacity: 0.9 }}>
            {getRoleTip()}
          </span>
        </h2>
      </Card>

      <div className="workbench-grid">
        <div className="workbench-card" onClick={() => navigate('/orders?status=pending_correction')} style={{ cursor: 'pointer' }}>
          <div className="workbench-card-header">
            <div className="workbench-card-icon icon-exam"><EyeOutlined /></div>
            <h3 className="workbench-card-title">验光档案</h3>
          </div>
          <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 8 }}>
            需要完善验光档案的订单
          </div>
          <Statistic
            value={stats?.pending_correction || 0}
            valueStyle={{ color: '#fa8c16', fontSize: 32 }}
            suffix={<span style={{ fontSize: 14 }}>单</span>}
          />
          <Progress
            percent={total > 0 ? Math.round(((stats?.pending_correction || 0) / total) * 100) : 0}
            showInfo={false}
            strokeColor="#fa8c16"
            style={{ marginTop: 12 }}
          />
          <Button type="link" style={{ padding: 0, marginTop: 8 }}>
            去处理 <RightOutlined />
          </Button>
        </div>

        <div className="workbench-card" onClick={() => navigate('/orders?status=under_review')} style={{ cursor: 'pointer' }}>
          <div className="workbench-card-header">
            <div className="workbench-card-icon icon-lens"><ShoppingCartOutlined /></div>
            <h3 className="workbench-card-title">镜片订购</h3>
          </div>
          <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 8 }}>
            医生复核中，等待处理
          </div>
          <Statistic
            value={stats?.under_review || 0}
            valueStyle={{ color: '#1677ff', fontSize: 32 }}
            suffix={<span style={{ fontSize: 14 }}>单</span>}
          />
          <Progress
            percent={total > 0 ? Math.round(((stats?.under_review || 0) / total) * 100) : 0}
            showInfo={false}
            strokeColor="#1677ff"
            style={{ marginTop: 12 }}
          />
          <Button type="link" style={{ padding: 0, marginTop: 8 }}>
            去处理 <RightOutlined />
          </Button>
        </div>

        <div className="workbench-card" onClick={() => navigate('/orders?status=completed')} style={{ cursor: 'pointer' }}>
          <div className="workbench-card-header">
            <div className="workbench-card-icon icon-pickup"><BellOutlined /></div>
            <h3 className="workbench-card-title">取镜通知</h3>
          </div>
          <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 8 }}>
            已完成办结取镜的订单
          </div>
          <Statistic
            value={stats?.completed || 0}
            valueStyle={{ color: '#52c41a', fontSize: 32 }}
            suffix={<span style={{ fontSize: 14 }}>单</span>}
          />
          <Progress
            percent={total > 0 ? Math.round(((stats?.completed || 0) / total) * 100) : 0}
            showInfo={false}
            strokeColor="#52c41a"
            style={{ marginTop: 12 }}
          />
          <Button type="link" style={{ padding: 0, marginTop: 8 }}>
            查看详情 <RightOutlined />
          </Button>
        </div>
      </div>

      <Row gutter={20}>
        <Col span={14}>
          <Card
            title={<span><FileTextOutlined style={{ marginRight: 8 }} />最近配镜订单</span>}
            extra={<Button type="link" onClick={() => navigate('/orders')}>查看全部</Button>}
          >
            {recentOrders.length === 0 ? (
              <Empty description="暂无订单数据" />
            ) : (
              <Table
                dataSource={recentOrders}
                columns={columns}
                rowKey="id"
                size="small"
                pagination={false}
                loading={loading}
              />
            )}
          </Card>
        </Col>

        <Col span={10}>
          <Card
            title={<span><BarChartOutlined style={{ marginRight: 8 }} />订单状态概览</span>}
          >
            {stats && (
              <>
                <Row gutter={[8, 12]}>
                  <Col span={8}>
                    <div className="stat-card" style={{ padding: 12, background: '#fff7e6', borderRadius: 8 }}>
                      <div style={{ color: '#fa8c16', fontSize: 13 }}>待补正</div>
                      <div className="stat-number" style={{ color: '#fa8c16', fontSize: 22 }}>{stats.pending_correction}</div>
                    </div>
                  </Col>
                  <Col span={8}>
                    <div className="stat-card" style={{ padding: 12, background: '#e6f4ff', borderRadius: 8 }}>
                      <div style={{ color: '#1677ff', fontSize: 13 }}>医生复核中</div>
                      <div className="stat-number" style={{ color: '#1677ff', fontSize: 22 }}>{stats.under_review}</div>
                    </div>
                  </Col>
                  <Col span={8}>
                    <div className="stat-card" style={{ padding: 12, background: '#e6fffb', borderRadius: 8 }}>
                      <div style={{ color: '#13c2c2', fontSize: 13 }}>待主管办结</div>
                      <div className="stat-number" style={{ color: '#13c2c2', fontSize: 22 }}>{stats.doctor_approved || 0}</div>
                    </div>
                  </Col>
                  <Col span={12}>
                    <div className="stat-card" style={{ padding: 12, background: '#f6ffed', borderRadius: 8 }}>
                      <div style={{ color: '#52c41a', fontSize: 13 }}>已办结</div>
                      <div className="stat-number" style={{ color: '#52c41a', fontSize: 22 }}>{stats.completed}</div>
                    </div>
                  </Col>
                  <Col span={12}>
                    <div className="stat-card" style={{ padding: 12, background: '#f0f0f0', borderRadius: 8 }}>
                      <div style={{ color: '#595959', fontSize: 13 }}>总计</div>
                      <div className="stat-number" style={{ color: '#262626', fontSize: 22 }}>{stats.total}</div>
                    </div>
                  </Col>
                </Row>

                <div style={{ marginTop: 24 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span>处理进度</span>
                    <span style={{ fontWeight: 600 }}>
                      {total > 0 ? Math.round(((stats.completed || 0) / total) * 100) : 0}%
                    </span>
                  </div>
                  <Progress
                    percent={total > 0 ? Math.round(((stats.completed || 0) / total) * 100) : 0}
                    strokeColor={{ '0%': '#108ee9', '100%': '#87d068' }}
                    size="large"
                  />
                </div>
              </>
            )}
          </Card>

          <Card
            title={<span><WarningOutlined style={{ marginRight: 8, color: '#fa8c16' }} />操作提示</span>}
            style={{ marginTop: 20 }}
          >
            <div style={{ fontSize: 13, lineHeight: 1.8, color: '#595959' }}>
              <p>• <strong>验光师</strong>：新建订单后若缺失材料，订单自动进入"待补正"，补正完成后提交复核。</p>
              <p>• <strong>眼科医生</strong>：处理"复核中"订单，检查验光档案和镜片订购时限，通过或退回。</p>
              <p>• <strong>运营主管</strong>：对医生已通过的订单，确认取镜通知证据齐全后办结。</p>
              <p>• <strong>异常处理</strong>：批量处理失败会区分缺证据、越权、旧版本、状态冲突四类原因。</p>
              <p>• <strong>历史追溯</strong>：同一患者未办结订单会被拦截，防止重复补录或覆盖写入。</p>
            </div>
          </Card>
        </Col>
      </Row>
    </div>
  );
}

function BarChartOutlined(props) {
  return <svg viewBox="64 64 896 896" width="1em" height="1em" fill="currentColor" {...props}><path d="M888 792H200V168c0-4.4-3.6-8-8-8h-56c-4.4 0-8 3.6-8 8v688c0 4.4 3.6 8 8 8h752c4.4 0 8-3.6 8-8v-56c0-4.4-3.6-8-8-8zM305.7 614h62.9c3.2 0 5.8-2.6 5.8-5.8V365.8c0-3.2-2.6-5.8-5.8-5.8h-62.9c-3.2 0-5.8 2.6-5.8 5.8v242.4c0 3.2 2.6 5.8 5.8 5.8zm175.1 208h62.9c3.2 0 5.8-2.6 5.8-5.8V301.8c0-3.2-2.6-5.8-5.8-5.8h-62.9c-3.2 0-5.8 2.6-5.8 5.8V608l-54.8-42.2c-2.7-2.1-6.5-2.1-9.2 0l-170 131.1c-2.7 2.1-2.7 5.9 0 8l41.9 32.3c2.7 2.1 6.9 1.9 9.4-.4l140.1-107.8V816.2c0 3.2 2.6 5.8 5.8 5.8h3.1zm176-342h62.9c3.2 0 5.8-2.6 5.8-5.8v-162c0-3.2-2.6-5.8-5.8-5.8h-62.9c-3.2 0-5.8 2.6-5.8 5.8v162c0 3.2 2.6 5.8 5.8 5.8zm174 134h62.9c3.2 0 5.8-2.6 5.8-5.8V361.8c0-3.2-2.6-5.8-5.8-5.8h-62.9c-3.2 0-5.8 2.6-5.8 5.8v246.4c0 3.2 2.6 5.8 5.8 5.8z"/></svg>;
}
