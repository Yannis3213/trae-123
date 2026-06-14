import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, useSearch } from '@tanstack/react-router';
import {
  Form,
  Input,
  Select,
  Button,
  Card,
  Table,
  Space,
  Tag,
  message,
  Typography,
  Divider,
  Row,
  Col,
  Alert,
  Result,
  Steps,
  Modal
} from 'antd';
import {
  ArrowLeftOutlined,
  SendOutlined,
  RollbackOutlined,
  CheckCircleOutlined,
  FileTextOutlined,
  WarningOutlined,
  CloseCircleOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons';
import { useAuth } from '../utils/auth';
import { exceptionOrdersApi, batchApi } from '../utils/api';
import {
  STATUS_NAMES,
  STATUS_COLORS,
  STATUS,
  EXCEPTION_TYPE_NAMES,
  EXCEPTION_LEVEL_NAMES,
  EXCEPTION_LEVEL_COLORS,
  DUE_STATUS_NAMES,
  DUE_STATUS_COLORS,
  DUE_STATUS,
  EVIDENCE_STAGE_NAMES,
  ROLES
} from '../utils/constants';

const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

const BatchPage: React.FC = () => {
  const search = useSearch({ from: '/batch' });
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedOrders, setSelectedOrders] = useState<any[]>([]);
  const [batchResult, setBatchResult] = useState<any>(null);
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: '/login' });
      return;
    }

    const idsParam = (search as any).ids;
    if (idsParam) {
      fetchSelectedOrders(idsParam);
    }
  }, [isAuthenticated, search]);

  const fetchSelectedOrders = async (idsStr: string) => {
    const ids = idsStr.split(',').map(Number).filter(Boolean);
    if (ids.length === 0) return;

    setLoading(true);
    try {
      const orders = await Promise.all(
        ids.map(id => exceptionOrdersApi.get(id).then(r => r.data).catch(() => null))
      );
      const validOrders = orders.filter(Boolean);
      setSelectedOrders(validOrders);

      if (validOrders.length > 0) {
        const autoAction = detectAutoAction(validOrders[0]);
        if (autoAction) {
          form.setFieldsValue({ action: autoAction });
        }
      }
    } catch (error) {
      message.error('加载单据信息失败');
    } finally {
      setLoading(false);
    }
  };

  const detectAutoAction = (order: any) => {
    const role = user?.role;
    if (role === ROLES.AUDIT_SUPERVISOR) {
      if (order.status === STATUS.PENDING_DISPATCH) return 'dispatch';
      if (order.status === STATUS.PROCESSING) return 'return';
    }
    if (role === ROLES.REVIEW_MANAGER && order.status === STATUS.PROCESSING) {
      return 'close';
    }
    return '';
  };

  const getAvailableActions = () => {
    const role = user?.role;
    const actions: any[] = [];

    if (role === ROLES.AUDIT_SUPERVISOR) {
      actions.push({
        value: 'dispatch',
        label: '批量派发',
        to_status: STATUS.PROCESSING,
        icon: <SendOutlined />,
        description: '将选中的待派发单据批量派发给审核主管处理'
      });
      actions.push({
        value: 'return',
        label: '批量退回补正',
        to_status: STATUS.RETURNED,
        danger: true,
        icon: <RollbackOutlined />,
        description: '将选中单据批量退回给登记员补正材料'
      });
    }

    if (role === ROLES.EXCEPTION_REGISTRAR) {
      actions.push({
        value: 'supplement',
        label: '批量补正',
        to_status: STATUS.PROCESSING,
        icon: <FileTextOutlined />,
        description: '批量补充材料后重新提交'
      });
    }

    if (role === ROLES.REVIEW_MANAGER) {
      actions.push({
        value: 'review',
        label: '批量复核通过',
        to_status: STATUS.PROCESSING,
        icon: <SafetyCertificateOutlined />,
        description: '批量复核通过（需证据链完整）'
      });
      actions.push({
        value: 'close',
        label: '批量归档关闭',
        to_status: STATUS.CLOSED,
        icon: <CheckCircleOutlined />,
        description: '批量归档关闭（需证据链完整）'
      });
    }

    return actions;
  };

  const validateOrdersForAction = (action: string) => {
    const errors: string[] = [];
    const role = user?.role;

    selectedOrders.forEach((order, index) => {
      if (order.status === STATUS.CLOSED) {
        errors.push(`第 ${index + 1} 条 [${order.order_no}]: 已关闭的单据无法操作`);
        return;
      }

      if (role === ROLES.AUDIT_SUPERVISOR) {
        if (action === 'dispatch' && order.status !== STATUS.PENDING_DISPATCH) {
          errors.push(`第 ${index + 1} 条 [${order.order_no}]: 当前状态 [${order.status_name}] 不支持派发`);
        }
        if (action === 'return' && !['pending_dispatch', 'processing'].includes(order.status)) {
          errors.push(`第 ${index + 1} 条 [${order.order_no}]: 当前状态 [${order.status_name}] 不支持退回`);
        }
      }

      if (role === ROLES.EXCEPTION_REGISTRAR) {
        if (action === 'supplement' && !['returned', 'pending_dispatch'].includes(order.status)) {
          errors.push(`第 ${index + 1} 条 [${order.order_no}]: 当前状态 [${order.status_name}] 不支持补正`);
        }
        if (action === 'supplement' && order.creator_id !== user?.id) {
          errors.push(`第 ${index + 1} 条 [${order.order_no}]: 只能补正自己创建的单据`);
        }
      }

      if (role === ROLES.REVIEW_MANAGER) {
        if (['review', 'close'].includes(action) && order.status !== STATUS.PROCESSING) {
          errors.push(`第 ${index + 1} 条 [${order.order_no}]: 当前状态 [${order.status_name}] 不支持复核/关闭`);
        }
        if (['review', 'close'].includes(action)) {
          const evidenceComplete = order.evidence_chain?.length === 3 &&
            order.evidence_chain.every((e: any) => e.is_complete);
          if (!evidenceComplete) {
            errors.push(`第 ${index + 1} 条 [${order.order_no}]: 证据链不完整，无法复核/关闭`);
          }
        }
      }

      if (order.due_status === DUE_STATUS.OVERDUE && ['dispatch', 'process', 'supplement'].includes(action)) {
        errors.push(`第 ${index + 1} 条 [${order.order_no}]: 已逾期，需单独处理`);
      }
    });

    return errors;
  };

  const handleNext = async () => {
    try {
      const values = await form.validateFields();
      const validationErrors = validateOrdersForAction(values.action);

      if (validationErrors.length > 0) {
        Modal.error({
          title: '预校验不通过',
          content: (
            <div>
              <Paragraph type="danger">以下单据存在问题，请调整后再批量处理：</Paragraph>
              <ul>
                {validationErrors.map((err, i) => (
                  <li key={i} style={{ marginBottom: 4 }}>{err}</li>
                ))}
              </ul>
            </div>
          ),
          okText: '知道了'
        });
        return;
      }

      setCurrentStep(1);
    } catch (error) {
      // Validation failed, let antd handle it
    }
  };

  const handleSubmit = async () => {
    const values = form.getFieldsValue();
    const selectedAction = getAvailableActions().find(a => a.value === values.action);

    setSubmitting(true);
    try {
      const items = selectedOrders.map(order => ({
        id: order.id,
        version: order.version
      }));

      const requestData: any = {
        items,
        action: values.action,
        to_status: selectedAction?.to_status,
        remark: values.remark
      };

      if (values.evidence_stage && values.evidence_content) {
        requestData.evidence = {
          stage: values.evidence_stage,
          type: values.evidence_type || 'note',
          content: values.evidence_content
        };
      }

      const response = await batchApi.process(requestData);
      setBatchResult(response.data);
      setCurrentStep(2);
    } catch (error: any) {
      message.error(error.response?.data?.error || '批量处理失败');
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = () => {
    navigate({ to: '/' });
  };

  const resetAndBack = () => {
    setSelectedOrders([]);
    setBatchResult(null);
    setCurrentStep(0);
    navigate({ to: '/' });
  };

  const columns = [
    {
      title: '异常单号',
      dataIndex: 'order_no',
      width: 160,
      render: (text: string, record: any) => (
        <a onClick={() => window.open(`/orders/${record.id}`, '_blank')} style={{ fontFamily: 'monospace' }}>
          {text}
        </a>
      )
    },
    {
      title: '客户名称',
      dataIndex: 'customer_name',
      width: 150,
      ellipsis: true
    },
    {
      title: '异常类型',
      dataIndex: 'exception_type_name',
      width: 90,
      render: (t: string) => <Tag color="blue">{t}</Tag>
    },
    {
      title: '紧急程度',
      dataIndex: 'exception_level_name',
      width: 80,
      render: (t: string, r: any) => <Tag color={EXCEPTION_LEVEL_COLORS[r.exception_level]}>{t}</Tag>
    },
    {
      title: '当前状态',
      dataIndex: 'status_name',
      width: 90,
      render: (t: string, r: any) => <Tag color={STATUS_COLORS[r.status]}>{t}</Tag>
    },
    {
      title: '到期状态',
      dataIndex: 'due_status_name',
      width: 80,
      render: (t: string, r: any) => <Tag color={DUE_STATUS_COLORS[r.due_status]}>{t}</Tag>
    },
    {
      title: '版本',
      dataIndex: 'version',
      width: 70,
      render: (v: number) => `v${v}`
    },
    {
      title: '证据链',
      width: 120,
      render: (_: any, record: any) => {
        const complete = record.evidence_chain?.filter((e: any) => e.is_complete).length || 0;
        const total = 3;
        return (
          <Space>
            {complete === total ? (
              <Tag color="green">完整 ({complete}/{total})</Tag>
            ) : (
              <Tag color="orange">不完整 ({complete}/{total})</Tag>
            )}
          </Space>
        );
      }
    },
    {
      title: '异常描述',
      dataIndex: 'description',
      ellipsis: true
    }
  ];

  const resultColumns = [
    {
      title: '异常单号',
      dataIndex: 'order_no',
      width: 160,
      render: (text: string) => <Text code>{text}</Text>
    },
    {
      title: '处理结果',
      dataIndex: 'success',
      width: 100,
      render: (success: boolean) => success ? (
        <Tag icon={<CheckCircleOutlined />} color="success">成功</Tag>
      ) : (
        <Tag icon={<CloseCircleOutlined />} color="error">失败</Tag>
      )
    },
    {
      title: '结果说明',
      dataIndex: 'message',
      width: 200
    },
    {
      title: '错误详情',
      dataIndex: 'errors',
      render: (errors: string[]) => errors?.length > 0 ? (
        <ul style={{ margin: 0, paddingLeft: 16 }}>
          {errors.map((err, i) => (
            <li key={i} style={{ color: '#ff4d4f' }}>{err}</li>
          ))}
        </ul>
      ) : '-'
    }
  ];

  const selectedAction = Form.useWatch('action', form);
  const actionConfig = getAvailableActions().find(a => a.value === selectedAction);

  if (!isAuthenticated) return null;

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={goBack}>
            返回列表
          </Button>
          <Title level={3} style={{ margin: 0 }}>
            <FileTextOutlined /> 批量处理
          </Title>
        </Space>
      </div>

      <Steps current={currentStep} style={{ marginBottom: 24 }}>
        <Steps.Step title="选择单据" description={`已选择 ${selectedOrders.length} 条`} />
        <Steps.Step title="确认操作" description="填写处理信息" />
        <Steps.Step title="处理结果" description="查看每条结果" />
      </Steps>

      {currentStep === 0 && (
        <>
          <Alert
            type="info"
            showIcon
            message="批量处理说明"
            description={
              <div>
                <Paragraph style={{ marginBottom: 4 }}>
                  系统将对每条单据进行独立校验，校验不通过的单据将被跳过并返回具体原因。
                </Paragraph>
                <Paragraph style={{ margin: 0 }}>
                  <Text type="warning">
                    <WarningOutlined /> 已逾期单据需单独处理，不支持批量推进。
                  </Text>
                </Paragraph>
              </div>
            }
            style={{ marginBottom: 16 }}
          />

          <Card title={`待处理单据列表 (${selectedOrders.length} 条)`}>
            <Table
              columns={columns}
              dataSource={selectedOrders}
              rowKey="id"
              loading={loading}
              pagination={false}
              scroll={{ x: 1100 }}
            />
          </Card>

          <Card title="选择批量操作" style={{ marginTop: 16 }}>
            <Form form={form} layout="vertical">
              <Row gutter={24}>
                <Col span={12}>
                  <Form.Item
                    name="action"
                    label="批量操作类型"
                    rules={[{ required: true, message: '请选择操作类型' }]}
                  >
                    <Select
                      placeholder="请选择要执行的批量操作"
                      size="large"
                      options={getAvailableActions().map(a => ({
                        value: a.value,
                        label: (
                          <Space>
                            {a.icon}
                            <span>{a.label}</span>
                          </Space>
                        )
                      }))}
                    />
                  </Form.Item>
                </Col>
              </Row>

              {actionConfig && (
                <Alert
                  type={actionConfig.danger ? 'error' : 'info'}
                  showIcon
                  message={actionConfig.label}
                  description={actionConfig.description}
                  style={{ marginBottom: 16 }}
                />
              )}

              {selectedAction === 'return' && (
                <Form.Item
                  name="remark"
                  label="退回原因"
                  rules={[
                    { required: true, message: '请输入退回原因' },
                    { min: 10, message: '退回原因至少需要10个字符' }
                  ]}
                >
                  <TextArea rows={3} placeholder="请详细说明需要补充的材料和原因..." />
                </Form.Item>
              )}

              {(selectedAction === 'close' || selectedAction === 'review') && (
                <Form.Item
                  name="remark"
                  label="复核/关闭意见"
                  rules={[{ required: true, message: '请输入处理意见' }]}
                >
                  <TextArea rows={3} placeholder="请输入复核/关闭意见..." />
                </Form.Item>
              )}

              {(selectedAction === 'supplement' || selectedAction === 'dispatch') && (
                <>
                  <Divider orientation="left">补充证据（可选，将应用到所有单据）</Divider>
                  <Row gutter={24}>
                    <Col span={12}>
                      <Form.Item name="evidence_stage" label="证据阶段">
                        <Select placeholder="选择要补充的证据阶段">
                          {Object.entries(EVIDENCE_STAGE_NAMES).map(([value, label]) => (
                            <Select.Option key={value} value={value}>{label}</Select.Option>
                          ))}
                        </Select>
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        noStyle
                        shouldUpdate={(prev, curr) => prev.evidence_stage !== curr.evidence_stage}
                      >
                        {({ getFieldValue }) =>
                          getFieldValue('evidence_stage') ? (
                            <Form.Item name="evidence_type" label="证据类型">
                              <Select placeholder="选择证据类型">
                                <Select.Option value="photo">照片</Select.Option>
                                <Select.Option value="report">报告</Select.Option>
                                <Select.Option value="note">说明</Select.Option>
                              </Select>
                            </Form.Item>
                          ) : null
                        }
                      </Form.Item>
                    </Col>
                  </Row>
                  <Form.Item
                    noStyle
                    shouldUpdate={(prev, curr) => prev.evidence_stage !== curr.evidence_stage}
                  >
                    {({ getFieldValue }) =>
                      getFieldValue('evidence_stage') ? (
                        <Form.Item name="evidence_content" label="证据内容">
                          <TextArea rows={3} placeholder="请输入证据内容..." />
                        </Form.Item>
                      ) : null
                    }
                  </Form.Item>
                </>
              )}

              {(selectedAction === 'supplement' || selectedAction === 'process') && (
                <Form.Item name="remark" label="备注说明（可选）">
                  <TextArea rows={2} placeholder="请输入补充说明..." />
                </Form.Item>
              )}

              <Divider />

              <Form.Item>
                <Space>
                  <Button type="primary" size="large" onClick={handleNext}>
                    下一步：确认处理
                  </Button>
                  <Button size="large" onClick={goBack}>
                    取消
                  </Button>
                </Space>
              </Form.Item>
            </Form>
          </Card>
        </>
      )}

      {currentStep === 1 && (
        <Card>
          <Title level={4}>确认批量处理</Title>
          <Paragraph>
            即将对 <Text strong>{selectedOrders.length}</Text> 条单据执行
            <Tag color={actionConfig?.danger ? 'red' : 'blue'} style={{ margin: '0 4px' }}>
              {actionConfig?.label}
            </Tag>
            操作。
          </Paragraph>

          <Alert
            type="warning"
            showIcon
            message="重要提示"
            description="每条单据将独立校验版本、状态、权限和证据链。即使部分单据失败，其他符合条件的单据仍会被处理。"
            style={{ margin: '16px 0' }}
          />

          <Table
            columns={columns}
            dataSource={selectedOrders}
            rowKey="id"
            pagination={false}
            size="small"
            scroll={{ x: 1100 }}
          />

          <Divider />

          <Space>
            <Button type="primary" size="large" loading={submitting} onClick={handleSubmit}>
              确认执行批量处理
            </Button>
            <Button size="large" onClick={() => setCurrentStep(0)}>
              返回修改
            </Button>
          </Space>
        </Card>
      )}

      {currentStep === 2 && batchResult && (
        <Card>
          <Result
            status={batchResult.summary.failed === 0 ? 'success' : 'warning'}
            title={batchResult.summary.failed === 0 ? '批量处理成功' : '批量处理完成（部分失败）'}
            subTitle={`成功 ${batchResult.summary.success} 条，失败 ${batchResult.summary.failed} 条，共 ${batchResult.summary.total} 条`}
            extra={
              <Space>
                <Button type="primary" onClick={resetAndBack}>
                  返回列表
                </Button>
                <Button onClick={() => setCurrentStep(0)}>
                  继续批量处理
                </Button>
              </Space>
            }
          />

          <Divider orientation="left">详细结果</Divider>

          <Table
            columns={resultColumns}
            dataSource={batchResult.results}
            rowKey="id"
            pagination={false}
            scroll={{ x: 900 }}
          />
        </Card>
      )}
    </div>
  );
};

export const Route = createFileRoute('/batch')({
  component: BatchPage
});
