import React, { useEffect, useState, useMemo } from 'react';
import {
  Card, Table, Button, Tag, Select, Space, Alert, Modal, Form, Input, Checkbox,
  Statistic, Row, Col, Empty, message, Divider,
} from 'antd';
import {
  CheckOutlined, CloseOutlined, RollbackOutlined, ThunderboltOutlined,
  CheckCircleTwoTone, CloseCircleTwoTone, ExclamationCircleOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { ordersApi, statisticsApi } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';
import {
  OrderStatus, OrderStatusLabels, OrderStatusColors, ProcessAction,
  ExceptionType, ExceptionTypeLabels, ExceptionTypeColors, UserRole,
  renderExamEvidenceTag, renderLensEvidenceTag, renderPickupEvidenceTag,
} from '../types/index.js';
import dayjs from 'dayjs';

export default function BatchProcessPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [batchAction, setBatchAction] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [batchResult, setBatchResult] = useState(null);
  const [stats, setStats] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    loadStats();
  }, []);

  const allowedFilter = useMemo(() => {
    switch (user?.role) {
      case UserRole.OPTOMETRIST: return ['pending_correction'];
      case UserRole.OPHTHALMOLOGIST: return ['under_review'];
      case UserRole.OPERATIONS_MANAGER: return ['doctor_approved', 'under_review'];
      default: return ['pending_correction'];
    }
  }, [user?.role]);

  useEffect(() => {
    setStatusFilter(allowedFilter[0] || '');
  }, [allowedFilter]);

  useEffect(() => {
    if (statusFilter) loadOrders();
  }, [statusFilter]);

  const loadStats = async () => {
    try {
      const res = await statisticsApi.get();
      if (res.success) setStats(res.data);
    } catch (e) {}
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await ordersApi.list(statusFilter, 1, 200);
      if (res.success) setOrders(res.data || []);
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };

  const getActions = () => {
    const selectedOrders = selected.map((id) => orders.find((o) => o.id === id)).filter(Boolean);
    const statuses = Array.from(new Set(selectedOrders.map((o) => o.status)));

    const all = (s) => selectedOrders.every((o) => o.status === s);
    const any = (s) => selectedOrders.some((o) => o.status === s);

    switch (user?.role) {
      case UserRole.OPTOMETRIST:
        return [
          {
            key: ProcessAction.SUBMIT_FOR_REVIEW,
            label: '批量提交复核',
            icon: <CheckOutlined />,
            type: 'primary',
            disabled: selected.length === 0 || !all(OrderStatus.PENDING_CORRECTION),
            disabledReason: selected.length > 0 && !all(OrderStatus.PENDING_CORRECTION) ? '仅可提交「待补正」状态的订单' : '',
          },
        ];
      case UserRole.OPHTHALMOLOGIST:
        return [
          {
            key: ProcessAction.APPROVE,
            label: '批量通过',
            icon: <CheckOutlined />,
            type: 'primary',
            disabled: selected.length === 0 || !all(OrderStatus.UNDER_REVIEW),
            disabledReason: selected.length > 0 && !all(OrderStatus.UNDER_REVIEW) ? '仅可通过「医生复核中」状态的订单' : '',
          },
          {
            key: ProcessAction.REJECT,
            label: '批量拒绝',
            icon: <CloseOutlined />,
            danger: true,
            disabled: selected.length === 0 || !all(OrderStatus.UNDER_REVIEW),
            disabledReason: selected.length > 0 && !all(OrderStatus.UNDER_REVIEW) ? '仅可拒绝「医生复核中」状态的订单' : '',
          },
          {
            key: ProcessAction.SEND_BACK_FOR_CORRECTION,
            label: '批量退回补正',
            icon: <RollbackOutlined />,
            disabled: selected.length === 0 || !(any(OrderStatus.UNDER_REVIEW) || any(OrderStatus.DOCTOR_APPROVED)),
            disabledReason: selected.length > 0 ? '仅可退回「复核中/待主管办结」状态的订单' : '',
          },
        ];
      case UserRole.OPERATIONS_MANAGER:
        return [
          {
            key: ProcessAction.COMPLETE,
            label: '批量办结',
            icon: <CheckOutlined />,
            type: 'primary',
            style: { background: '#52c41a' },
            disabled: selected.length === 0 || !all(OrderStatus.DOCTOR_APPROVED),
            disabledReason: selected.length > 0 && !all(OrderStatus.DOCTOR_APPROVED) ? '仅可办结「待主管办结」状态的订单' : '',
          },
          {
            key: ProcessAction.SEND_BACK_FOR_CORRECTION,
            label: '批量退回补正',
            icon: <RollbackOutlined />,
            disabled: selected.length === 0 || !(any(OrderStatus.UNDER_REVIEW) || any(OrderStatus.DOCTOR_APPROVED) || any(OrderStatus.REJECTED)),
            disabledReason: selected.length > 0 ? '仅可退回「复核中/待办结/已退回」状态的订单' : '',
          },
        ];
      default:
        return [];
    }
  };

  const handleBatchAction = (action) => {
    if (selected.length === 0) {
      message.warning('请先选择要处理的订单');
      return;
    }
    const actions = getActions();
    const meta = actions.find((a) => a.key === action);
    if (meta?.disabled) {
      message.warning(meta.disabledReason || '当前状态不可执行该操作');
      return;
    }
    setBatchAction(action);
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    setProcessing(true);
    setBatchResult(null);
    try {
      const notesInput = document.getElementById('batch-notes');
      const notes = notesInput?.value || '';

      const items = selected.map((id) => {
        const order = orders.find((o) => o.id === id);
        return { order_id: id, expected_version: order?.version || 1 };
      });

      const res = await ordersApi.batchProcess({
        items,
        action: batchAction,
        notes,
      });
      if (res.success) {
        setBatchResult(res.data);
        message.success(`完成：成功 ${res.data.success_count} / ${res.data.total}，失败 ${res.data.failed_count}`);
        loadOrders();
        loadStats();
        setSelected([]);
      }
    } catch (e) {
    } finally {
      setProcessing(false);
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
      title: '版本',
      dataIndex: 'version',
      width: 70,
      render: (v) => `v${v}`,
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 160,
      render: (v) => dayjs(v).format('YYYY-MM-DD HH:mm'),
    },
  ];

  const rowSelection = {
    selectedRowKeys: selected,
    onChange: (keys) => setSelected(keys),
    preserveSelectedRowKeys: true,
  };

  const actionLabel = (a) => ({
    [ProcessAction.SUBMIT_FOR_REVIEW]: '提交复核',
    [ProcessAction.APPROVE]: '通过处理',
    [ProcessAction.REJECT]: '拒绝处理',
    [ProcessAction.COMPLETE]: '办结订单',
    [ProcessAction.SEND_BACK_FOR_CORRECTION]: '退回补正',
  }[a] || a);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">批量处理配镜订单</h2>
          <div style={{ color: '#8c8c8c', fontSize: 13, marginTop: 4 }}>
            选择多条订单，一次性执行流转操作；失败项会单独列原因（缺证据/越权/旧版本/状态冲突）
          </div>
        </div>
        <Space>
          <Button onClick={loadOrders}>刷新</Button>
        </Space>
      </div>

      {stats && (
        <Row gutter={16} style={{ marginBottom: 20 }}>
          <Col span={6}>
            <Card><Statistic title="待补正" value={stats.pending_correction} valueStyle={{ color: '#fa8c16' }} /></Card>
          </Col>
          <Col span={6}>
            <Card><Statistic title="复核中" value={stats.under_review} valueStyle={{ color: '#1677ff' }} /></Card>
          </Col>
          <Col span={6}>
            <Card><Statistic title="已办结" value={stats.completed} valueStyle={{ color: '#52c41a' }} /></Card>
          </Col>
          <Col span={6}>
            <Card><Statistic title="总计" value={stats.total} valueStyle={{ color: '#262626' }} /></Card>
          </Col>
        </Row>
      )}

      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Space size="large">
            <div>
              <span style={{ color: '#8c8c8c', marginRight: 8 }}>可处理状态：</span>
              <Select
                value={statusFilter}
                onChange={setStatusFilter}
                style={{ width: 160 }}
                options={allowedFilter.map((s) => ({ value: s, label: OrderStatusLabels[s] }))}
              />
            </div>
            <span style={{ color: '#8c8c8c' }}>
              已选择 <strong style={{ color: '#1677ff' }}>{selected.length}</strong> / {orders.length} 条
            </span>
          </Space>
          <Space>
            {getActions().map((a) => (
              <Button
                key={a.key}
                type={a.type || 'default'}
                danger={a.danger}
                style={a.style}
                icon={a.icon}
                disabled={selected.length === 0}
                onClick={() => handleBatchAction(a.key)}
              >
                {a.label}
              </Button>
            ))}
          </Space>
        </div>

        <Alert
          type="info"
          showIcon
          icon={<ThunderboltOutlined />}
          message="批量处理说明"
          description="系统会逐条执行校验：验光档案材料、镜片订购时限、取镜通知证据。成功的订单直接流转，失败的订单会区分缺证据、越权、旧版本（版本冲突）、状态冲突四类异常原因，不会悄悄推进。"
          style={{ marginBottom: 16 }}
        />

        {orders.length === 0 ? (
          <Empty description={`暂无${OrderStatusLabels[statusFilter] || ''}的可处理订单`} />
        ) : (
          <Table
            dataSource={orders}
            columns={columns}
            rowKey="id"
            rowSelection={rowSelection}
            loading={loading}
            pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
            scroll={{ x: 1200 }}
          />
        )}
      </Card>

      <Modal
        title={`${actionLabel(batchAction)}（共 ${selected.length} 条）`}
        open={confirmOpen}
        onOk={handleConfirm}
        onCancel={() => { setConfirmOpen(false); setBatchResult(null); }}
        confirmLoading={processing}
        okText="确认执行"
        cancelText="取消"
        width={640}
        okButtonProps={{
          danger: batchAction === ProcessAction.REJECT || batchAction === ProcessAction.SEND_BACK_FOR_CORRECTION,
          style: batchAction === ProcessAction.COMPLETE ? { background: '#52c41a' } : undefined,
        }}
      >
        {!batchResult ? (
          <>
            <Alert
              type={(batchAction === ProcessAction.REJECT || batchAction === ProcessAction.SEND_BACK_FOR_CORRECTION) ? 'warning' : 'info'}
              showIcon
              message={`确认对 ${selected.length} 条订单执行「${actionLabel(batchAction)}」操作？`}
              description={
                batchAction === ProcessAction.SUBMIT_FOR_REVIEW
                  ? '系统将自动校验验光档案是否齐全，缺失证据的订单会标记为失败。'
                  : batchAction === ProcessAction.APPROVE
                    ? '系统将自动校验镜片订购时限是否在截止日期内。'
                    : batchAction === ProcessAction.COMPLETE
                      ? '系统将自动校验取镜通知证据是否齐全，请确保已通知取镜。'
                      : '退回的订单将返回给验光师补正，请在下方备注原因。'
              }
              style={{ marginBottom: 16 }}
            />
            <div style={{ marginBottom: 8 }}>操作备注（建议填写）：</div>
            <Input.TextArea
              id="batch-notes"
              rows={3}
              placeholder={
                batchAction === ProcessAction.REJECT || batchAction === ProcessAction.SEND_BACK_FOR_CORRECTION
                  ? '请说明退回/拒绝的原因，返回给验光师参考'
                  : '（可选）批量处理的统一备注说明'
              }
            />
            <Divider orientation="left" plain style={{ fontSize: 13 }}>
              所选订单（前10条）
            </Divider>
            <div style={{ maxHeight: 200, overflow: 'auto' }}>
              {selected.slice(0, 10).map((id) => {
                const order = orders.find((o) => o.id === id);
                return (
                  <div key={id} style={{ padding: '4px 0', fontSize: 13, borderBottom: '1px solid #f0f0f0' }}>
                    <strong>{order?.order_no}</strong>
                    <span style={{ color: '#8c8c8c', margin: '0 8px' }}>·</span>
                    {order?.patient_name}
                    <span style={{ color: '#8c8c8c', margin: '0 8px' }}>·</span>
                    <Tag color={OrderStatusColors[order?.status]}>{OrderStatusLabels[order?.status]}</Tag>
                  </div>
                );
              })}
              {selected.length > 10 && (
                <div style={{ textAlign: 'center', color: '#8c8c8c', marginTop: 8, fontSize: 12 }}>
                  还有 {selected.length - 10} 条未显示...
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <Row gutter={16} style={{ marginBottom: 20 }}>
              <Col span={8}>
                <Card style={{ textAlign: 'center' }}>
                  <Statistic
                    title="总计"
                    value={batchResult.total}
                    valueStyle={{ fontSize: 28 }}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card style={{ textAlign: 'center', background: '#f6ffed' }}>
                  <CheckCircleTwoTone twoToneColor="#52c41a" style={{ fontSize: 28 }} />
                  <Statistic
                    title="成功"
                    value={batchResult.success_count}
                    valueStyle={{ color: '#52c41a', fontSize: 28 }}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card style={{ textAlign: 'center', background: '#fff1f0' }}>
                  <CloseCircleTwoTone twoToneColor="#ff4d4f" style={{ fontSize: 28 }} />
                  <Statistic
                    title="失败"
                    value={batchResult.failed_count}
                    valueStyle={{ color: '#ff4d4f', fontSize: 28 }}
                  />
                </Card>
              </Col>
            </Row>

            {batchResult.success_count > 0 && (
              <>
                <Divider orientation="left" plain>成功的订单</Divider>
                <div style={{ maxHeight: 160, overflow: 'auto' }}>
                  {batchResult.success_ids.map((id) => {
                    const order = orders.find((o) => o.id === id);
                    return (
                      <div key={id} className="batch-success-item">
                        <CheckCircleTwoTone twoToneColor="#52c41a" />
                        <span style={{ marginLeft: 8 }}>
                          <strong>{order?.order_no || id}</strong>
                          {order?.patient_name && ` · ${order.patient_name}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {batchResult.failed_count > 0 && (
              <>
                <Divider orientation="left" plain>失败的订单及原因</Divider>
                <div style={{ maxHeight: 240, overflow: 'auto' }}>
                  {batchResult.failures.map((f, idx) => {
                    const order = orders.find((o) => o.id === f.order_id);
                    return (
                      <div key={idx} className="batch-fail-item">
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>
                            <CloseCircleTwoTone twoToneColor="#ff4d4f" />
                            <span style={{ marginLeft: 8, fontWeight: 600 }}>
                              {order?.order_no || f.order_id}
                              {order?.patient_name && ` · ${order.patient_name}`}
                            </span>
                          </span>
                          <Tag color={ExceptionTypeColors[f.exception_type] || 'default'}>
                            {ExceptionTypeLabels[f.exception_type] || f.exception_type}
                          </Tag>
                        </div>
                        <div style={{ color: '#8c8c8c', marginTop: 4, fontSize: 12 }}>
                          {f.reason}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
