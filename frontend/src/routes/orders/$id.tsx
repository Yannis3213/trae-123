import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  Descriptions,
  Button,
  Card,
  Tag,
  Space,
  Timeline,
  Table,
  Form,
  Input,
  Select,
  Modal,
  message,
  Divider,
  Row,
  Col,
  Alert,
  Typography,
  Steps,
  List,
  Badge
} from 'antd';
import {
  ArrowLeftOutlined,
  SendOutlined,
  CheckCircleOutlined,
  RollbackOutlined,
  FileTextOutlined,
  UserOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  SafetyCertificateOutlined,
  EditOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useAuth } from '../../utils/auth';
import { exceptionOrdersApi, evidenceApi } from '../../utils/api';
import {
  STATUS_NAMES,
  STATUS_COLORS,
  STATUS,
  EXCEPTION_TYPE_NAMES,
  EXCEPTION_LEVEL_NAMES,
  EXCEPTION_LEVEL_COLORS,
  EVIDENCE_STAGE_NAMES,
  EVIDENCE_STAGES,
  DUE_STATUS_COLORS,
  DUE_STATUS_NAMES,
  ACTIONS,
  ROLES
} from '../../utils/constants';

const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

interface OrderDetail {
  id: number;
  order_no: string;
  transport_order_no: string;
  customer_name: string;
  exception_type: string;
  exception_type_name: string;
  exception_level: string;
  exception_level_name: string;
  description: string;
  status: string;
  status_name: string;
  current_handler: string;
  creator_id: number;
  creator_name: string;
  due_date: string;
  actual_close_date: string | null;
  due_status: string;
  due_status_name: string;
  version: number;
  created_at: string;
  updated_at: string;
  reasons: any[];
  attachments: any[];
  processing_records: any[];
  audit_notes: any[];
  evidence_chain: any[];
}

const DetailPage: React.FC = () => {
  const params = Route.useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, hasPermission } = useAuth();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionModal, setActionModal] = useState<{ open: boolean; action: string; to_status?: string }>({ open: false, action: '' });
  const [actionForm] = Form.useForm();
  const [evidenceModal, setEvidenceModal] = useState<{ open: boolean; stage: string }>({ open: false, stage: '' });
  const [evidenceForm] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const fetchDetail = async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const response = await exceptionOrdersApi.get(parseInt(params.id));
      setOrder(response.data);
    } catch (error: any) {
      message.error(error.response?.data?.error || '加载详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: '/login' });
    } else {
      fetchDetail();
    }
  }, [isAuthenticated, params.id]);

  const getAvailableActions = () => {
    if (!order || order.status === STATUS.CLOSED) return [];

    const actions: any[] = [];
    const role = user?.role;

    if (role === ROLES.AUDIT_SUPERVISOR) {
      if (order.status === STATUS.PENDING_DISPATCH) {
        actions.push({
          key: 'dispatch',
          label: '派发处理',
          type: 'primary',
          icon: <SendOutlined />,
          to_status: STATUS.PROCESSING
        });
      }
      if (order.status === STATUS.PENDING_DISPATCH || order.status === STATUS.PROCESSING) {
        actions.push({
          key: 'return',
          label: '退回补正',
          type: 'default',
          danger: true,
          icon: <RollbackOutlined />,
          to_status: STATUS.RETURNED
        });
      }
      if (order.status === STATUS.PROCESSING) {
        actions.push({
          key: 'process',
          label: '办理记录',
          type: 'default',
          icon: <EditOutlined />,
          to_status: STATUS.PROCESSING
        });
      }
    }

    if (role === ROLES.EXCEPTION_REGISTRAR) {
      if ((order.status === STATUS.RETURNED || order.status === STATUS.PENDING_DISPATCH) && order.creator_id === user?.id) {
        actions.push({
          key: 'supplement',
          label: '补充材料',
          type: 'primary',
          icon: <FileTextOutlined />,
          to_status: STATUS.PROCESSING
        });
      }
    }

    if (role === ROLES.REVIEW_MANAGER) {
      if (order.status === STATUS.PROCESSING) {
        actions.push({
          key: 'review',
          label: '复核通过',
          type: 'default',
          icon: <SafetyCertificateOutlined />,
          to_status: STATUS.PROCESSING
        });
        actions.push({
          key: 'close',
          label: '归档关闭',
          type: 'primary',
          icon: <CheckCircleOutlined />,
          to_status: STATUS.CLOSED
        });
      }
    }

    return actions;
  };

  const openActionModal = (action: string, to_status?: string) => {
    setActionModal({ open: true, action, to_status });
    actionForm.resetFields();
  };

  const handleAction = async (values: any) => {
    if (!order) return;
    setSubmitting(true);
    try {
      const actionData: any = {
        action: actionModal.action,
        to_status: actionModal.to_status,
        version: order.version,
        remark: values.remark
      };

      if (values.evidence_stage && values.evidence_content) {
        actionData.evidence = {
          stage: values.evidence_stage,
          type: values.evidence_type || 'note',
          content: values.evidence_content
        };
      }

      if (values.reasons && values.reasons.length > 0) {
        actionData.reasons = values.reasons.filter((r: any) => r.reason_detail);
      }

      await exceptionOrdersApi.action(order.id, actionData);
      message.success('操作成功');
      setActionModal({ open: false, action: '' });
      fetchDetail();
    } catch (error: any) {
      const errorData = error.response?.data;
      message.error(errorData?.error || errorData?.details || '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const openEvidenceModal = (stage: string) => {
    setEvidenceModal({ open: true, stage });
    evidenceForm.resetFields();
    evidenceForm.setFieldsValue({ stage });
  };

  const handleSaveEvidence = async (values: any) => {
    if (!order) return;
    setSubmitting(true);
    try {
      await evidenceApi.save(order.id, {
        stage: values.stage,
        evidence_type: values.evidence_type || 'note',
        evidence_content: values.evidence_content
      });
      message.success('证据保存成功');
      setEvidenceModal({ open: false, stage: '' });
      fetchDetail();
    } catch (error: any) {
      message.error(error.response?.data?.error || '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getEvidenceStepStatus = (stage: string) => {
    if (!order) return 'wait';
    const evidence = order.evidence_chain.find(e => e.stage === stage);
    if (evidence?.is_complete) return 'finish';
    if (evidence) return 'process';
    return 'wait';
  };

  const getEvidenceDescription = (stage: string) => {
    if (!order) return '未开始';
    const evidence = order.evidence_chain.find(e => e.stage === stage);
    if (evidence?.is_complete) {
      return (
        <div>
          <Text type="success">✓ 已完成</Text>
          <br />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {evidence.operator_name} @ {dayjs(evidence.completed_at).format('MM-DD HH:mm')}
          </Text>
          <br />
          <Paragraph ellipsis={{ rows: 2 }} style={{ marginTop: 8 }}>
            {evidence.evidence_content}
          </Paragraph>
        </div>
      );
    }
    if (evidence) return '进行中...';
    return '未开始';
  };

  const isEvidenceComplete = order?.evidence_chain.length === 3 &&
    order.evidence_chain.every(e => e.is_complete);

  if (!order) return <Card loading={loading} />;

  const processingRecordsColumns = [
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 160,
      render: (t: string) => dayjs(t).format('YYYY-MM-DD HH:mm:ss')
    },
    {
      title: '操作',
      dataIndex: 'action',
      width: 100,
      render: (a: string) => {
        const actionNames: Record<string, string> = {
          create: '创建', dispatch: '派发', process: '办理',
          supplement: '补正', return: '退回', review: '复核',
          close: '关闭', evidence: '补充证据'
        };
        return <Tag>{actionNames[a] || a}</Tag>;
      }
    },
    {
      title: '状态变更',
      width: 180,
      render: (_: any, record: any) => (
        <Space>
          {record.from_status_name && <Tag color={STATUS_COLORS[record.from_status]}>{record.from_status_name}</Tag>}
          {record.from_status_name && <span>→</span>}
          <Tag color={STATUS_COLORS[record.to_status]}>{record.to_status_name}</Tag>
        </Space>
      )
    },
    {
      title: '处理人',
      dataIndex: 'handler_name',
      width: 100
    },
    {
      title: '角色',
      dataIndex: 'handler_role_name',
      width: 140
    },
    {
      title: '版本',
      width: 80,
      render: (_: any, record: any) => `${record.previous_version || '-'} → ${record.new_version}`
    },
    {
      title: '备注',
      dataIndex: 'remark',
      ellipsis: true
    }
  ];

  const reasonsColumns = [
    { title: '原因类型', dataIndex: 'reason_type', width: 120 },
    { title: '原因详情', dataIndex: 'reason_detail' },
    { title: '责任方', dataIndex: 'responsible_party', width: 120 },
    { title: '认定人', dataIndex: 'identified_by_name', width: 100 },
    {
      title: '认定时间',
      dataIndex: 'identified_at',
      width: 160,
      render: (t: string) => dayjs(t).format('YYYY-MM-DD HH:mm')
    }
  ];

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate({ to: '/' })}>
            返回列表
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            <FileTextOutlined /> 异常单详情
            <Tag style={{ marginLeft: 8 }} color={STATUS_COLORS[order.status]}>
              {order.status_name}
            </Tag>
            <Tag color={DUE_STATUS_COLORS[order.due_status]} style={{ marginLeft: 4 }}>
              {order.due_status_name}
            </Tag>
            {order.due_status !== 'normal' && order.status !== STATUS.CLOSED && (
              <Tag icon={<WarningOutlined />} color="red">
                要求完成: {dayjs(order.due_date).format('YYYY-MM-DD HH:mm')}
              </Tag>
            )}
          </Title>
        </Space>
        <Space>
          <Button icon={<FileTextOutlined />} onClick={() => fetchDetail()}>
            刷新
          </Button>
          {getAvailableActions().map(action => (
            <Button
              key={action.key}
              type={action.type as any}
              danger={action.danger}
              icon={action.icon}
              onClick={() => openActionModal(action.key, action.to_status)}
            >
              {action.label}
            </Button>
          ))}
        </Space>
      </div>

      {order.status === STATUS.RETURNED && order.audit_notes.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="退回补正通知"
          description={order.audit_notes.find(n => n.note_type === 'return_note')?.content}
          style={{ marginBottom: 16 }}
        />
      )}

      {order.status === STATUS.PROCESSING && !isEvidenceComplete && (
        <Alert
          type="info"
          showIcon
          message="证据链不完整"
          description="请在下方补充完整异常滞留、责任登记、补救跟踪三类证据后再进行复核关闭"
          style={{ marginBottom: 16 }}
        />
      )}

      <Row gutter={16}>
        <Col span={16}>
          <Card title="基本信息" style={{ marginBottom: 16 }}>
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="异常单号">
                <Text code>{order.order_no}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="运输单号">
                <Text code>{order.transport_order_no}</Text>
              </Descriptions.Item>
              <Descriptions.Item label="客户名称">{order.customer_name}</Descriptions.Item>
              <Descriptions.Item label="异常类型">
                <Tag color="blue">{order.exception_type_name}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="紧急程度">
                <Tag color={EXCEPTION_LEVEL_COLORS[order.exception_level]}>
                  {order.exception_level_name}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="当前状态">
                <Tag color={STATUS_COLORS[order.status]}>{order.status_name}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="要求完成日期">
                <Space>
                  {dayjs(order.due_date).format('YYYY-MM-DD HH:mm')}
                  <Tag color={DUE_STATUS_COLORS[order.due_status]}>
                    {order.due_status_name}
                  </Tag>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="当前处理人">
                {order.current_handler || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="创建人">{order.creator_name}</Descriptions.Item>
              <Descriptions.Item label="当前版本">
                <Badge count={`v${order.version}`} style={{ backgroundColor: '#1677ff' }} />
              </Descriptions.Item>
              <Descriptions.Item label="创建时间" span={2}>
                {dayjs(order.created_at).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              <Descriptions.Item label="异常描述" span={2}>
                <Paragraph>{order.description}</Paragraph>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <Card
            title={
              <Space>
                <SafetyCertificateOutlined />
                证据链
                {isEvidenceComplete && <Tag color="green">完整</Tag>}
                {!isEvidenceComplete && <Tag color="orange">不完整</Tag>}
              </Space>
            }
            style={{ marginBottom: 16 }}
            extra={
              <Space>
                {[EVIDENCE_STAGES.DETENTION, EVIDENCE_STAGES.LIABILITY, EVIDENCE_STAGES.REMEDY].map(stage => (
                  <Button
                    key={stage}
                    size="small"
                    onClick={() => openEvidenceModal(stage)}
                  >
                    补充{EVIDENCE_STAGE_NAMES[stage]}
                  </Button>
                ))}
              </Space>
            }
          >
            <Steps
              direction="vertical"
              size="small"
              items={[
                {
                  title: EVIDENCE_STAGE_NAMES[EVIDENCE_STAGES.DETENTION],
                  status: getEvidenceStepStatus(EVIDENCE_STAGES.DETENTION),
                  description: getEvidenceDescription(EVIDENCE_STAGES.DETENTION)
                },
                {
                  title: EVIDENCE_STAGE_NAMES[EVIDENCE_STAGES.LIABILITY],
                  status: getEvidenceStepStatus(EVIDENCE_STAGES.LIABILITY),
                  description: getEvidenceDescription(EVIDENCE_STAGES.LIABILITY)
                },
                {
                  title: EVIDENCE_STAGE_NAMES[EVIDENCE_STAGES.REMEDY],
                  status: getEvidenceStepStatus(EVIDENCE_STAGES.REMEDY),
                  description: getEvidenceDescription(EVIDENCE_STAGES.REMEDY)
                }
              ]}
            />
          </Card>

          {order.reasons.length > 0 && (
            <Card title="异常原因认定" style={{ marginBottom: 16 }}>
              <Table
                columns={reasonsColumns}
                dataSource={order.reasons}
                rowKey="id"
                pagination={false}
                size="small"
              />
            </Card>
          )}

          <Card title="处理记录">
            <Table
              columns={processingRecordsColumns}
              dataSource={order.processing_records}
              rowKey="id"
              pagination={false}
              size="small"
              scroll={{ x: 900 }}
            />
          </Card>
        </Col>

        <Col span={8}>
          <Card
            title={
              <Space>
                <EditOutlined />
                快捷操作
              </Space>
            }
            style={{ marginBottom: 16 }}
          >
            <Space direction="vertical" style={{ width: '100%' }}>
              {getAvailableActions().map(action => (
                <Button
                  key={action.key}
                  type={action.type as any}
                  danger={action.danger}
                  icon={action.icon}
                  block
                  onClick={() => openActionModal(action.key, action.to_status)}
                >
                  {action.label}
                </Button>
              ))}
              {getAvailableActions().length === 0 && order.status === STATUS.CLOSED && (
                <Alert type="success" message="此异常单已关闭归档" showIcon />
              )}
              {getAvailableActions().length === 0 && order.status !== STATUS.CLOSED && (
                <Alert type="info" message="您当前角色无操作权限" showIcon />
              )}
            </Space>
          </Card>

          {order.audit_notes.length > 0 && (
            <Card title="审计备注" style={{ marginBottom: 16 }}>
              <List
                size="small"
                dataSource={order.audit_notes}
                renderItem={(item: any) => (
                  <List.Item key={item.id}>
                    <List.Item.Meta
                      title={
                        <Space>
                          <UserOutlined />
                          {item.author_name}
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            @ {dayjs(item.created_at).format('MM-DD HH:mm')}
                          </Text>
                        </Space>
                      }
                      description={item.content}
                    />
                  </List.Item>
                )}
              />
            </Card>
          )}

          {order.attachments.length > 0 && (
            <Card title="附件列表">
              <List
                size="small"
                dataSource={order.attachments}
                renderItem={(item: any) => (
                  <List.Item key={item.id}>
                    <List.Item.Meta
                      title={item.file_name}
                      description={
                        <Space>
                          <Text type="secondary">{item.evidence_type}</Text>
                          <Text type="secondary">上传人: {item.uploaded_by_name}</Text>
                        </Space>
                      }
                    />
                  </List.Item>
                )}
              />
            </Card>
          )}
        </Col>
      </Row>

      <Modal
        title={`执行操作: ${actionModal.action === 'dispatch' ? '派发处理' :
          actionModal.action === 'return' ? '退回补正' :
          actionModal.action === 'process' ? '办理记录' :
          actionModal.action === 'supplement' ? '补充材料' :
          actionModal.action === 'review' ? '复核通过' :
          actionModal.action === 'close' ? '归档关闭' : actionModal.action}`}
        open={actionModal.open}
        onCancel={() => setActionModal({ open: false, action: '' })}
        footer={null}
        width={600}
        destroyOnClose
      >
        <Form
          form={actionForm}
          layout="vertical"
          onFinish={handleAction}
        >
          {actionModal.action === 'return' && (
            <Alert
              type="warning"
              showIcon
              message="退回要求"
              description="请详细说明需要补充的材料和原因（至少10个字符）"
              style={{ marginBottom: 16 }}
            />
          )}

          {actionModal.action === 'close' && !isEvidenceComplete && (
            <Alert
              type="error"
              showIcon
              message="证据链不完整"
              description="请先补充完整证据链再关闭"
              style={{ marginBottom: 16 }}
            />
          )}

          <Form.Item
            name="remark"
            label="操作备注"
            rules={actionModal.action === 'return' ? [
              { required: true, message: '请输入退回原因' },
              { min: 10, message: '退回原因至少需要10个字符' }
            ] : actionModal.action === 'close' || actionModal.action === 'review' ? [
              { required: true, message: '请输入复核/关闭意见' }
            ] : []}
          >
            <TextArea rows={3} placeholder="请输入操作说明..." />
          </Form.Item>

          {(actionModal.action === 'supplement' || actionModal.action === 'process') && (
            <>
              <Divider orientation="left">补充证据（可选）</Divider>
              <Form.Item name="evidence_stage" label="证据阶段">
                <Select placeholder="选择要补充的证据阶段">
                  {Object.entries(EVIDENCE_STAGE_NAMES).map(([value, label]) => (
                    <Select.Option key={value} value={value}>{label}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item
                noStyle
                shouldUpdate={(prev, curr) => prev.evidence_stage !== curr.evidence_stage}
              >
                {({ getFieldValue }) =>
                  getFieldValue('evidence_stage') ? (
                    <>
                      <Form.Item name="evidence_type" label="证据类型">
                        <Select placeholder="选择证据类型">
                          <Select.Option value="photo">照片</Select.Option>
                          <Select.Option value="report">报告</Select.Option>
                          <Select.Option value="agreement">协议</Select.Option>
                          <Select.Option value="note">说明</Select.Option>
                          <Select.Option value="police_report">报警回执</Select.Option>
                          <Select.Option value="traffic_report">事故认定书</Select.Option>
                        </Select>
                      </Form.Item>
                      <Form.Item name="evidence_content" label="证据内容">
                        <TextArea rows={3} placeholder="请详细描述证据内容..." />
                      </Form.Item>
                    </>
                  ) : null
                }
              </Form.Item>
            </>
          )}

          <Divider />

          <Form.Item style={{ marginBottom: 0 }}>
            <Space>
              <Button type="primary" htmlType="submit" loading={submitting}>
                确认执行
              </Button>
              <Button onClick={() => setActionModal({ open: false, action: '' })}>
                取消
              </Button>
              <Text type="secondary" style={{ marginLeft: 16 }}>
                版本号: v{order.version} → v{order.version + 1}
              </Text>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`补充${EVIDENCE_STAGE_NAMES[evidenceModal.stage] || ''}证据`}
        open={evidenceModal.open}
        onCancel={() => setEvidenceModal({ open: false, stage: '' })}
        footer={null}
        destroyOnClose
      >
        <Form form={evidenceForm} layout="vertical" onFinish={handleSaveEvidence}>
          <Form.Item name="stage" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="evidence_type" label="证据类型" rules={[{ required: true }]}>
            <Select placeholder="请选择证据类型">
              <Select.Option value="photo">现场照片</Select.Option>
              <Select.Option value="report">检测报告</Select.Option>
              <Select.Option value="agreement">协议/合同</Select.Option>
              <Select.Option value="note">情况说明</Select.Option>
              <Select.Option value="police_report">报警回执</Select.Option>
              <Select.Option value="traffic_report">交通事故认定书</Select.Option>
              <Select.Option value="insurance">保险理赔单</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="evidence_content"
            label="证据内容"
            rules={[
              { required: true, message: '请输入证据内容' },
              { min: 5, message: '至少5个字符' }
            ]}
          >
            <TextArea rows={4} placeholder="请详细描述证据内容，包括关键信息、时间、地点、相关方等" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Space>
              <Button type="primary" htmlType="submit" loading={submitting}>保存证据</Button>
              <Button onClick={() => setEvidenceModal({ open: false, stage: '' })}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export const Route = createFileRoute('/orders/$id')({
  component: DetailPage
});
