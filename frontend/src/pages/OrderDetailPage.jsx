import React, { useEffect, useState } from 'react';
import {
  Card, Button, Tag, Descriptions, Divider, Form, Input, InputNumber, DatePicker,
  Select, Row, Col, Modal, Space, Timeline, message, Alert, Empty, Checkbox, Drawer,
  List, Badge, Tooltip, Upload,
} from 'antd';
import {
  ArrowLeftOutlined, EditOutlined, CheckOutlined, CloseOutlined, RollbackOutlined,
  ClockCircleOutlined, UserOutlined, FileTextOutlined, ExclamationCircleOutlined,
  AuditOutlined, EyeOutlined, ShoppingCartOutlined, BellOutlined, UploadOutlined,
  PaperClipOutlined,
} from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import { ordersApi, attachmentApi } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';
import {
  OrderStatus, OrderStatusLabels, OrderStatusColors, ProcessAction,
  ExceptionType, ExceptionTypeLabels, ExceptionTypeColors, UserRole,
  renderExamEvidenceTag, renderLensEvidenceTag, renderPickupEvidenceTag,
  AttachmentCategory, AttachmentCategoryLabels, AttachmentCategoryUploadHint,
} from '../types/index.js';
import dayjs from 'dayjs';
import { Tabs, Popconfirm } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [correctForm] = Form.useForm();
  const [correctOpen, setCorrectOpen] = useState(false);
  const [processOpen, setProcessOpen] = useState(false);
  const [processAction, setProcessAction] = useState(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditContent, setAuditContent] = useState('');
  const [attachDrawer, setAttachDrawer] = useState(false);

  useEffect(() => {
    loadDetail();
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await ordersApi.detail(id);
      if (res.success) setDetail(res.data);
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };

  if (loading && !detail) {
    return <div style={{ padding: 40, textAlign: 'center' }}>加载中...</div>;
  }

  if (!detail) {
    return (
      <div>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)} style={{ marginBottom: 20 }}>返回</Button>
        <Empty description="订单不存在" />
      </div>
    );
  }

  const order = detail.order;
  const records = detail.processing_records || [];
  const notes = detail.audit_notes || [];
  const exceptions = detail.exceptions || [];

  const canCorrect = (order.status === OrderStatus.PENDING_CORRECTION || order.status === OrderStatus.REJECTED)
    && user?.role === UserRole.OPTOMETRIST;
  const canSubmitReview = order.status === OrderStatus.PENDING_CORRECTION
    && (user?.role === UserRole.OPTOMETRIST);
  const canApprove = order.status === OrderStatus.UNDER_REVIEW
    && user?.role === UserRole.OPHTHALMOLOGIST;
  const canReject = order.status === OrderStatus.UNDER_REVIEW
    && user?.role === UserRole.OPHTHALMOLOGIST;
  const canComplete = order.status === OrderStatus.DOCTOR_APPROVED
    && user?.role === UserRole.OPERATIONS_MANAGER;
  const canSendBack = (order.status === OrderStatus.UNDER_REVIEW || order.status === OrderStatus.DOCTOR_APPROVED || order.status === OrderStatus.REJECTED)
    && (user?.role === UserRole.OPHTHALMOLOGIST || user?.role === UserRole.OPERATIONS_MANAGER);

  const renderActionButtons = () => {
    const actions = [];
    if (canCorrect) {
      actions.push(
        <Button icon={<EditOutlined />} onClick={() => openCorrect()}>补正订单</Button>
      );
    }
    if (canSubmitReview) {
      actions.push(
        <Button type="primary" icon={<CheckOutlined />} onClick={() => openProcess(ProcessAction.SUBMIT_FOR_REVIEW)}>
          提交复核
        </Button>
      );
    }
    if (canApprove) {
      actions.push(
        <Button type="primary" icon={<CheckOutlined />} onClick={() => openProcess(ProcessAction.APPROVE)}>
          通过处理
        </Button>
      );
    }
    if (canReject) {
      actions.push(
        <Button danger icon={<CloseOutlined />} onClick={() => openProcess(ProcessAction.REJECT)}>
          拒绝处理
        </Button>
      );
    }
    if (canComplete) {
      actions.push(
        <Button type="primary" style={{ background: '#52c41a' }} icon={<CheckOutlined />} onClick={() => openProcess(ProcessAction.COMPLETE)}>
          办结订单
        </Button>
      );
    }
    if (canSendBack) {
      actions.push(
        <Button icon={<RollbackOutlined />} onClick={() => openProcess(ProcessAction.SEND_BACK_FOR_CORRECTION)}>
          退回补正
        </Button>
      );
    }
    actions.push(
      <Button icon={<PaperClipOutlined />} onClick={() => setAttachDrawer(true)}>附件</Button>
    );
    actions.push(
      <Button icon={<AuditOutlined />} onClick={() => setAuditOpen(true)}>添加备注</Button>
    );
    return actions;
  };

  const openCorrect = () => {
    correctForm.setFieldsValue({
      patient_name: order.patient_name,
      patient_phone: order.patient_phone,
      patient_id_card: order.patient_id_card,
      left_sphere: order.exam_record?.left_sphere,
      left_cylinder: order.exam_record?.left_cylinder,
      left_axis: order.exam_record?.left_axis,
      right_sphere: order.exam_record?.right_sphere,
      right_cylinder: order.exam_record?.right_cylinder,
      right_axis: order.exam_record?.right_axis,
      pd: order.exam_record?.pd,
      exam_notes: order.exam_record?.notes,
      left_lens_type: order.lens_order?.left_lens_type,
      right_lens_type: order.lens_order?.right_lens_type,
      left_lens_material: order.lens_order?.left_lens_material,
      right_lens_material: order.lens_order?.right_lens_material,
      frame_model: order.lens_order?.frame_model,
      frame_color: order.lens_order?.frame_color,
      order_deadline: order.lens_order?.order_deadline ? dayjs(order.lens_order.order_deadline) : undefined,
      ordered_at: order.lens_order?.ordered_at ? dayjs(order.lens_order.ordered_at) : undefined,
      supplier_name: order.lens_order?.supplier_name,
    });
    setCorrectOpen(true);
  };

  const handleCorrect = async () => {
    try {
      const values = await correctForm.validateFields();
      const examRecord = {
        left_sphere: values.left_sphere || order.exam_record?.left_sphere || 0,
        left_cylinder: values.left_cylinder || order.exam_record?.left_cylinder || 0,
        left_axis: values.left_axis || order.exam_record?.left_axis || 0,
        right_sphere: values.right_sphere || order.exam_record?.right_sphere || 0,
        right_cylinder: values.right_cylinder || order.exam_record?.right_cylinder || 0,
        right_axis: values.right_axis || order.exam_record?.right_axis || 0,
        pd: values.pd || order.exam_record?.pd || 0,
        notes: values.exam_notes || order.exam_record?.notes || '',
      };
      const lensOrder = {
        left_lens_type: values.left_lens_type || order.lens_order?.left_lens_type || '',
        right_lens_type: values.right_lens_type || order.lens_order?.right_lens_type || '',
        left_lens_material: values.left_lens_material || order.lens_order?.left_lens_material || '',
        right_lens_material: values.right_lens_material || order.lens_order?.right_lens_material || '',
        frame_model: values.frame_model || order.lens_order?.frame_model || '',
        frame_color: values.frame_color || order.lens_order?.frame_color || '',
        order_deadline: values.order_deadline ? values.order_deadline.toISOString() : order.lens_order?.order_deadline,
        ordered_at: values.ordered_at ? values.ordered_at.toISOString() : order.lens_order?.ordered_at,
        supplier_name: values.supplier_name || order.lens_order?.supplier_name || '',
      };

      const res = await ordersApi.correct({
        order_id: order.id,
        patient_name: values.patient_name,
        patient_phone: values.patient_phone,
        exam_record: examRecord,
        lens_order: lensOrder,
        correction_notes: values.correction_notes || '',
        expected_version: order.version,
      });
      if (res.success) {
        message.success('补正成功');
        setCorrectOpen(false);
        loadDetail();
      }
    } catch (e) {}
  };

  const openProcess = (action) => {
    setProcessAction(action);
    setProcessOpen(true);
  };

  const handleProcess = async () => {
    try {
      const notesInput = document.getElementById('process-notes');
      const notes = notesInput?.value || '';

      const res = await ordersApi.process({
        order_id: order.id,
        action: processAction,
        notes,
        expected_version: order.version,
      });
      if (res.success) {
        message.success('处理成功');
        setProcessOpen(false);
        loadDetail();
      }
    } catch (e) {}
  };

  const handleAddAuditNote = async () => {
    if (!auditContent.trim()) {
      message.warning('请输入备注内容');
      return;
    }
    try {
      const res = await ordersApi.addAuditNote(order.id, auditContent.trim());
      if (res.success) {
        message.success('备注添加成功');
        setAuditOpen(false);
        setAuditContent('');
        loadDetail();
      }
    } catch (e) {}
  };

  const getProcessTitle = () => ({
    [ProcessAction.SUBMIT_FOR_REVIEW]: '提交复核确认',
    [ProcessAction.APPROVE]: '通过处理确认',
    [ProcessAction.REJECT]: '拒绝处理确认',
    [ProcessAction.COMPLETE]: '办结确认',
    [ProcessAction.SEND_BACK_FOR_CORRECTION]: '退回补正确认',
  }[processAction] || '处理确认');

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>返回列表</Button>
          <div>
            <h2 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {order.order_no}
              <Tag color={OrderStatusColors[order.status]} style={{ fontSize: 14 }}>
                {OrderStatusLabels[order.status]}
              </Tag>
              <span style={{ fontSize: 13, color: '#8c8c8c', fontWeight: 400 }}>
                版本 v{order.version}
              </span>
            </h2>
            <div style={{ color: '#8c8c8c', fontSize: 13 }}>
              患者：{order.patient_name} | 创建人：{order.created_by_name} | {dayjs(order.created_at).format('YYYY-MM-DD HH:mm')}
            </div>
          </div>
        </div>
        <Space>{renderActionButtons()}</Space>
      </div>

      {exceptions.length > 0 && (
        <Alert
          type="warning"
          showIcon
          icon={<ExclamationCircleOutlined />}
          message={`该订单存在 ${exceptions.length} 条异常记录`}
          description="详情见下方异常记录时间线"
          style={{ marginBottom: 20 }}
        />
      )}

      {order.correction_notes && (
        <Alert
          type="info"
          showIcon
          message="补正说明"
          description={order.correction_notes}
          style={{ marginBottom: 20 }}
        />
      )}

      <Row gutter={20}>
        <Col span={15}>
          <Card
            title={<span><EyeOutlined style={{ color: '#1677ff', marginRight: 8 }} />验光档案</span>}
            style={{ marginBottom: 20 }}
            extra={
              (() => {
                const t = renderExamEvidenceTag(order.exam_evidence_attachments);
                return t.color === 'green'
                  ? <Tag color="green">{t.text}</Tag>
                  : <Tooltip title="请上传验光单等证据附件">
                      <Tag color={t.color}>{t.text}</Tag>
                    </Tooltip>;
              })()
            }
          >
            {order.exam_record ? (
              <div>
                <div className="eye-grid">
                  <div className="eye-col">
                    <div className="eye-col-title">左眼（OS）</div>
                    <div className="info-grid">
                      <div className="info-item">
                        <span className="info-label">球镜</span>
                        <span className="info-value">{order.exam_record.left_sphere} DS</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">柱镜</span>
                        <span className="info-value">{order.exam_record.left_cylinder} DC</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">轴位</span>
                        <span className="info-value">{order.exam_record.left_axis}°</span>
                      </div>
                    </div>
                  </div>
                  <div className="eye-col">
                    <div className="eye-col-title">右眼（OD）</div>
                    <div className="info-grid">
                      <div className="info-item">
                        <span className="info-label">球镜</span>
                        <span className="info-value">{order.exam_record.right_sphere} DS</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">柱镜</span>
                        <span className="info-value">{order.exam_record.right_cylinder} DC</span>
                      </div>
                      <div className="info-item">
                        <span className="info-label">轴位</span>
                        <span className="info-value">{order.exam_record.right_axis}°</span>
                      </div>
                    </div>
                  </div>
                </div>
                <Divider style={{ margin: '16px 0' }} />
                <div className="info-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div className="info-item">
                    <span className="info-label">瞳距 (PD)</span>
                    <span className="info-value">{order.exam_record.pd} mm</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">备注</span>
                    <span className="info-value">{order.exam_record.notes || '无'}</span>
                  </div>
                </div>
              </div>
            ) : (
              <Empty description="验光档案未填写" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          <Card
            title={<span><ShoppingCartOutlined style={{ color: '#52c41a', marginRight: 8 }} />镜片订购</span>}
            style={{ marginBottom: 20 }}
            extra={
              (() => {
                const t = renderLensEvidenceTag(order.lens_order_evidence_attachments);
                return <Tag color={t.color}>{t.text}</Tag>;
              })()
            }
          >
            {order.lens_order ? (
              <div>
                <Descriptions column={2} bordered size="small">
                  <Descriptions.Item label="左眼镜片类型">{order.lens_order.left_lens_type}</Descriptions.Item>
                  <Descriptions.Item label="右眼镜片类型">{order.lens_order.right_lens_type}</Descriptions.Item>
                  <Descriptions.Item label="左眼镜片材质">{order.lens_order.left_lens_material}</Descriptions.Item>
                  <Descriptions.Item label="右眼镜片材质">{order.lens_order.right_lens_material}</Descriptions.Item>
                  <Descriptions.Item label="镜架型号">{order.lens_order.frame_model}</Descriptions.Item>
                  <Descriptions.Item label="镜架颜色">{order.lens_order.frame_color}</Descriptions.Item>
                  <Descriptions.Item label="供应商">{order.lens_order.supplier_name}</Descriptions.Item>
                  <Descriptions.Item label="订购截止日期">
                    <span style={{ color: dayjs(order.lens_order.order_deadline).isBefore(dayjs()) ? '#ff4d4f' : undefined }}>
                      {dayjs(order.lens_order.order_deadline).format('YYYY-MM-DD')}
                      {dayjs(order.lens_order.order_deadline).isBefore(dayjs()) && '（已超时）'}
                    </span>
                  </Descriptions.Item>
                  <Descriptions.Item label="已下单时间" span={2}>
                    {order.lens_order.ordered_at ? dayjs(order.lens_order.ordered_at).format('YYYY-MM-DD HH:mm') : '未下单'}
                  </Descriptions.Item>
                </Descriptions>
              </div>
            ) : (
              <Empty description="镜片订购信息未填写" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          <Card
            title={<span><BellOutlined style={{ color: '#fa8c16', marginRight: 8 }} />取镜通知</span>}
            extra={
              (() => {
                const t = renderPickupEvidenceTag(order.pickup_evidence_attachments);
                return <Tag color={t.color}>{t.text}</Tag>;
              })()
            }
          >
            {order.pickup_notification ? (
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="通知时间">
                  {order.pickup_notification.notified_at ? dayjs(order.pickup_notification.notified_at).format('YYYY-MM-DD HH:mm') : '未通知'}
                </Descriptions.Item>
                <Descriptions.Item label="通知方式">{order.pickup_notification.notification_method}</Descriptions.Item>
                <Descriptions.Item label="通知证据" span={2}>{order.pickup_notification.notification_evidence || '无'}</Descriptions.Item>
                <Descriptions.Item label="取镜时间">
                  {order.pickup_notification.picked_up_at ? dayjs(order.pickup_notification.picked_up_at).format('YYYY-MM-DD HH:mm') : '未取镜'}
                </Descriptions.Item>
                <Descriptions.Item label="签收人">
                  {order.pickup_notification.recipient_name || '—'}（{order.pickup_notification.recipient_id || '—'}）
                </Descriptions.Item>
              </Descriptions>
            ) : (
              <Empty description="取镜通知信息未填写，由运营主管在办结时补全" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>
        </Col>

        <Col span={9}>
          <Card
            title={<span><FileTextOutlined style={{ color: '#1677ff', marginRight: 8 }} />患者信息</span>}
            style={{ marginBottom: 20 }}
          >
            <div className="info-grid" style={{ gridTemplateColumns: '1fr' }}>
              <div className="info-item">
                <span className="info-label">订单号</span>
                <span className="info-value">{order.order_no}</span>
              </div>
              <div className="info-item">
                <span className="info-label">姓名</span>
                <span className="info-value">{order.patient_name}</span>
              </div>
              <div className="info-item">
                <span className="info-label">电话</span>
                <span className="info-value">{order.patient_phone}</span>
              </div>
              <div className="info-item">
                <span className="info-label">身份证号</span>
                <span className="info-value">{order.patient_id_card || '未提供'}</span>
              </div>
            </div>
          </Card>

          <Card
            title={<span><ClockCircleOutlined style={{ color: '#722ed1', marginRight: 8 }} />处理时间线</span>}
            style={{ marginBottom: 20 }}
          >
            {records.length > 0 ? (
              <Timeline
                items={records.map((r) => ({
                  color: r.action === 'create' ? 'blue'
                    : r.action === 'correct' ? 'cyan'
                    : r.action === 'approve' || r.action === 'complete' ? 'green'
                    : r.action === 'reject' || r.action === 'send_back_for_correction' ? 'red'
                    : 'gray',
                  children: (
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {{
                          create: '创建订单',
                          correct: '补正订单',
                          submit_for_review: '提交复核',
                          approve: '通过处理',
                          reject: '拒绝处理',
                          complete: '办结订单',
                          send_back_for_correction: '退回补正',
                        }[r.action] || r.action}
                        <span style={{ marginLeft: 8, fontWeight: 400, color: '#8c8c8c', fontSize: 13 }}>
                          {r.processed_by_name} · {dayjs(r.processed_at).format('MM-DD HH:mm')}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, color: '#595959', marginTop: 4 }}>
                        {OrderStatusLabels[r.previous_status] || '无'}
                        {' → '}
                        <Tag color={OrderStatusColors[r.new_status]} style={{ margin: 0 }}>
                          {OrderStatusLabels[r.new_status]}
                        </Tag>
                      </div>
                      {r.notes && (
                        <div style={{ fontSize: 13, color: '#8c8c8c', marginTop: 4 }}>备注：{r.notes}</div>
                      )}
                    </div>
                  ),
                }))}
              />
            ) : (
              <Empty description="暂无处理记录" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          {notes.length > 0 && (
            <Card
              title={<span><AuditOutlined style={{ color: '#eb2f96', marginRight: 8 }} />审计备注 ({notes.length})</span>}
              style={{ marginBottom: 20 }}
            >
              <List
                dataSource={notes}
                renderItem={(n) => (
                  <List.Item>
                    <List.Item.Meta
                      avatar={<UserOutlined />}
                      title={
                        <span>
                          {n.author_name}
                          <span style={{ marginLeft: 8, fontSize: 12, color: '#8c8c8c' }}>
                            {dayjs(n.created_at).format('YYYY-MM-DD HH:mm')}
                          </span>
                        </span>
                      }
                      description={n.content}
                    />
                  </List.Item>
                )}
              />
            </Card>
          )}

          {exceptions.length > 0 && (
            <Card
              title={<span><ExclamationCircleOutlined style={{ color: '#fa8c16', marginRight: 8 }} />异常记录 ({exceptions.length})</span>}
            >
              {exceptions.map((e) => (
                <div key={e.id} className="exception-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Tag color={ExceptionTypeColors[e.exception_type] || 'default'} style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>
                      {ExceptionTypeLabels[e.exception_type] || e.exception_type}
                    </Tag>
                    <span style={{ fontSize: 12, color: '#8c8c8c' }}>{dayjs(e.created_at).format('YYYY-MM-DD HH:mm')}</span>
                  </div>
                  <div style={{ fontSize: 13, color: '#595959', lineHeight: 1.6 }}>
                    {e.reason}
                  </div>
                  <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 6 }}>
                    操作：{e.operation} | 操作人ID：{e.operator}
                  </div>
                </div>
              ))}
            </Card>
          )}
        </Col>
      </Row>

      <Modal
        title={<span><EditOutlined /> 补正订单信息</span>}
        open={correctOpen}
        onCancel={() => setCorrectOpen(false)}
        onOk={handleCorrect}
        width={800}
        okText="提交补正"
        confirmLoading={false}
      >
        <Alert
          type="info"
          showIcon
          message="补正说明"
          description="请补全缺失或错误的信息。提交补正后订单状态仍为'待补正'，如需流转请另行提交复核。"
          style={{ marginBottom: 16 }}
        />
        <Form form={correctForm} layout="vertical" size="middle">
          <div className="form-section-title">患者基本信息</div>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item label="患者姓名" name="patient_name" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="联系电话" name="patient_phone" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="身份证号" name="patient_id_card">
                <Input />
              </Form.Item>
            </Col>
          </Row>

          <div className="form-section-title">验光档案</div>
          <Row gutter={12}>
            <Col span={4}><Form.Item label="左球镜" name="left_sphere"><InputNumber style={{ width: '100%' }} step={0.25} /></Form.Item></Col>
            <Col span={4}><Form.Item label="左柱镜" name="left_cylinder"><InputNumber style={{ width: '100%' }} step={0.25} /></Form.Item></Col>
            <Col span={4}><Form.Item label="左轴位" name="left_axis"><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={4}><Form.Item label="右球镜" name="right_sphere"><InputNumber style={{ width: '100%' }} step={0.25} /></Form.Item></Col>
            <Col span={4}><Form.Item label="右柱镜" name="right_cylinder"><InputNumber style={{ width: '100%' }} step={0.25} /></Form.Item></Col>
            <Col span={4}><Form.Item label="右轴位" name="right_axis"><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Row gutter={16}>
            <Col span={8}><Form.Item label="瞳距" name="pd"><InputNumber style={{ width: '100%' }} step={0.5} /></Form.Item></Col>
            <Col span={16}><Form.Item label="验光备注" name="exam_notes"><Input.TextArea rows={1} /></Form.Item></Col>
          </Row>

          <div className="form-section-title">镜片订购</div>
          <Row gutter={16}>
            <Col span={6}><Form.Item label="左片类型" name="left_lens_type"><Input style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={6}><Form.Item label="右片类型" name="right_lens_type"><Input style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={6}><Form.Item label="左片材质" name="left_lens_material"><Input style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={6}><Form.Item label="右片材质" name="right_lens_material"><Input style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Row gutter={16}>
            <Col span={6}><Form.Item label="镜架型号" name="frame_model"><Input /></Form.Item></Col>
            <Col span={6}><Form.Item label="镜架颜色" name="frame_color"><Input /></Form.Item></Col>
            <Col span={6}><Form.Item label="订购截止" name="order_deadline"><DatePicker style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={6}><Form.Item label="供应商" name="supplier_name"><Input /></Form.Item></Col>
          </Row>
          <Form.Item label="补正原因说明" name="correction_notes" rules={[{ required: true, message: '请填写补正说明' }]}>
            <Input.TextArea rows={2} placeholder="说明补正的内容和原因，作为审计留痕" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={getProcessTitle()}
        open={processOpen}
        onCancel={() => setProcessOpen(false)}
        onOk={handleProcess}
        okText="确认处理"
        okButtonProps={{
          danger: processAction === ProcessAction.REJECT || processAction === ProcessAction.SEND_BACK_FOR_CORRECTION,
          type: processAction === ProcessAction.COMPLETE ? 'primary' : 'primary',
          style: processAction === ProcessAction.COMPLETE ? { background: '#52c41a' } : undefined,
        }}
      >
        <div id="process-check-form">
          {processAction === ProcessAction.SUBMIT_FOR_REVIEW && (
            <Alert type="info" showIcon style={{ marginBottom: 16 }}
              message="系统将自动校验：验光档案记录、验光单附件、镜片订购信息、镜片订购确认单附件是否齐全" />
          )}
          {processAction === ProcessAction.APPROVE && (
            <Alert type="info" showIcon style={{ marginBottom: 16 }}
              message="系统将自动校验：验光档案及附件、镜片订购信息及附件、镜片订购截止日期是否有效" />
          )}
          {processAction === ProcessAction.COMPLETE && (
            <Alert type="info" showIcon style={{ marginBottom: 16 }}
              message="系统将自动校验：取镜通知记录、通知证据、患者已取镜确认是否齐全" />
          )}
          {(processAction === ProcessAction.REJECT || processAction === ProcessAction.SEND_BACK_FOR_CORRECTION) && (
            <Alert type="warning" showIcon message="退回或拒绝操作将返回给验光师补正，请详细说明原因" style={{ marginBottom: 16 }} />
          )}
          <div style={{ marginBottom: 8, fontWeight: 500 }}>处理备注：</div>
          <Input.TextArea
            id="process-notes"
            rows={3}
            placeholder={
              processAction === ProcessAction.REJECT || processAction === ProcessAction.SEND_BACK_FOR_CORRECTION
                ? '请说明退回/拒绝的具体原因，供验光师参考'
                : '（可选）填写处理意见或备注信息'
            }
          />
        </div>
      </Modal>

      <Modal
        title={<span><AuditOutlined /> 添加审计备注</span>}
        open={auditOpen}
        onCancel={() => setAuditOpen(false)}
        onOk={handleAddAuditNote}
        okText="提交备注"
      >
        <Input.TextArea
          value={auditContent}
          onChange={(e) => setAuditContent(e.target.value)}
          rows={4}
          placeholder="输入审计备注内容，用于跨角色沟通和留痕记录"
        />
      </Modal>

      <Drawer
        title={<span><PaperClipOutlined /> 证据附件管理：{order.order_no}</span>}
        open={attachDrawer}
        onClose={() => { setAttachDrawer(false); loadDetail(); }}
        afterOpenChange={(open) => open && loadDetail()}
        width={560}
      >
        <Alert type="info" showIcon style={{ marginBottom: 16 }}
          message="上传附件后将自动同步到订单对应证据字段，并触发版本号更新" />
        <AttachmentList orderId={order.id} onChanged={loadDetail} />
      </Drawer>
    </div>
  );
}


function AttachmentList({ orderId, onChanged }) {
  const [activeCat, setActiveCat] = useState(AttachmentCategory.EXAM_EVIDENCE);
  const [listMap, setListMap] = useState({
    [AttachmentCategory.EXAM_EVIDENCE]: [],
    [AttachmentCategory.LENS_ORDER_EVIDENCE]: [],
    [AttachmentCategory.PICKUP_EVIDENCE]: [],
  });
  const [loadingMap, setLoadingMap] = useState({});
  const [uploadingMap, setUploadingMap] = useState({});

  useEffect(() => {
    loadAll();
  }, [orderId]);

  const loadAll = async () => {
    await Promise.all([
      loadCategory(AttachmentCategory.EXAM_EVIDENCE),
      loadCategory(AttachmentCategory.LENS_ORDER_EVIDENCE),
      loadCategory(AttachmentCategory.PICKUP_EVIDENCE),
    ]);
  };

  const loadCategory = async (cat) => {
    setLoadingMap((m) => ({ ...m, [cat]: true }));
    try {
      const res = await attachmentApi.list(orderId, cat);
      if (res.success) {
        setListMap((m) => ({ ...m, [cat]: res.data || [] }));
      }
    } catch (e) {}
    finally { setLoadingMap((m) => ({ ...m, [cat]: false })); }
  };

  const handleUpload = async (file, cat) => {
    setUploadingMap((m) => ({ ...m, [cat]: true }));
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(((reader.result || '').toString().split(',')[1] || ''));
        reader.onerror = reject;
      });
      const res = await attachmentApi.upload({
        order_id: orderId,
        file_name: file.name,
        file_type: file.type || 'application/octet-stream',
        file_data_base64: base64,
        category: cat,
      });
      if (res.success) {
        message.success(`${AttachmentCategoryLabels[cat]}上传成功`);
        await loadCategory(cat);
        onChanged && onChanged();
      }
    } catch (e) {}
    finally { setUploadingMap((m) => ({ ...m, [cat]: false })); }
  };

  const handleDelete = async (attId, cat, fileName) => {
    try {
      const res = await attachmentApi.remove(attId);
      if (res.success) {
        message.success(`已删除：${fileName}`);
        await loadCategory(cat);
        onChanged && onChanged();
      }
    } catch (e) {}
  };

  const renderCategory = (cat) => {
    const list = listMap[cat] || [];
    const loading = loadingMap[cat];
    const uploading = uploadingMap[cat];
    const hint = AttachmentCategoryUploadHint[cat] || '';

    return (
      <div key={cat}>
        <Upload.Dragger
          multiple={false}
          showUploadList={false}
          loading={uploading}
          beforeUpload={(file) => { handleUpload(file, cat); return false; }}
        >
          <p className="ant-upload-drag-icon"><UploadOutlined /></p>
          <p className="ant-upload-text">点击或拖拽文件上传{AttachmentCategoryLabels[cat]}</p>
          <p className="ant-upload-hint" style={{ fontSize: 12 }}>{hint}</p>
        </Upload.Dragger>

        <Divider orientation="left" plain style={{ margin: '16px 0' }}>
          <Badge count={list.length} color="blue" showZero>
            <span>已上传（{AttachmentCategoryLabels[cat]}）</span>
          </Badge>
        </Divider>

        <List
          size="small"
          loading={loading}
          dataSource={list}
          locale={{ emptyText: <Empty description={`暂无${AttachmentCategoryLabels[cat]}，请上传`} image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ padding: '24px 0' }} /> }}
          renderItem={(f) => (
            <List.Item
              actions={[
                <Popconfirm
                  title={`确认删除 ${f.file_name} ?`}
                  description="删除后将从订单证据中移除，并触发版本号更新"
                  onConfirm={() => handleDelete(f.id, cat, f.file_name)}
                  okText="删除"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                >
                  <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                avatar={<FileTextOutlined style={{ color: '#1890ff' }} />}
                title={
                  <Space>
                    <span>{f.file_name}</span>
                    <Tag color="blue" style={{ marginLeft: 8 }}>
                      {AttachmentCategoryLabels[f.category] || f.category}
                    </Tag>
                  </Space>
                }
                description={
                  <Space split={<Divider type="vertical" />} size={4} style={{ fontSize: 12, color: '#999' }}>
                    <span>{(f.file_size / 1024).toFixed(1)} KB</span>
                    <span>{dayjs(f.uploaded_at).format('YYYY-MM-DD HH:mm')}</span>
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      </div>
    );
  };

  return (
    <Tabs
      activeKey={activeCat}
      onChange={setActiveCat}
      items={Object.values(AttachmentCategory).map((cat) => ({
        key: cat,
        label: (
          <Badge
            count={(listMap[cat] || []).length}
            color={cat === AttachmentCategory.EXAM_EVIDENCE ? 'gold' : cat === AttachmentCategory.LENS_ORDER_EVIDENCE ? 'blue' : 'green'}
            size="small"
            showZero
            style={{ marginRight: 8 }}
          >
            {AttachmentCategoryLabels[cat]}
          </Badge>
        ),
        children: renderCategory(cat),
      }))}
    />
  );
}
