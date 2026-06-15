'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  Card,
  Descriptions,
  Tag,
  Button,
  Space,
  Timeline,
  List,
  Form,
  Input,
  Select,
  Modal,
  message,
  Divider,
  Typography,
  Row,
  Col,
  Steps,
  Table,
  Alert,
  Checkbox,
} from 'antd';
const { Option } = Select;
import {
  ArrowLeftOutlined,
  UserOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/lib/auth';
import {
  ContractReview,
  STATUS_LABELS,
  STAGE_LABELS,
  STATUS_COLORS,
  WARNING_STATUS_COLORS,
  Stage,
  Role,
  ProcessRequest,
  UserSimple,
} from '@/lib/types';
import { contractApi, evidenceApi, authApi } from '@/lib/api';
import dayjs from 'dayjs';

const { Title, Text, Paragraph } = Typography;
const { Step } = Steps;

export default function ContractDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { user, roleVersion } = useAuth();
  const [loading, setLoading] = useState(false);
  const [contract, setContract] = useState<ContractReview | null>(null);
  const [actionModal, setActionModal] = useState(false);
  const [actionType, setActionType] = useState('');
  const [form] = Form.useForm();
  const [evidenceForm] = Form.useForm();
  const [evidenceModal, setEvidenceModal] = useState(false);
  const [users, setUsers] = useState<UserSimple[]>([]);

  const contractId = Number(params.id);

  useEffect(() => {
    if (!user) {
      router.push('/login');
      return;
    }
    loadContract();
    authApi.listUsers().then((res) => setUsers(res.data));
  }, [user, roleVersion, contractId]);

  const loadContract = async () => {
    setLoading(true);
    try {
      const response = await contractApi.get(contractId);
      setContract(response.data);
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = (action: string) => {
    setActionType(action);
    form.resetFields();
    setActionModal(true);
  };

  const handleSubmitAction = async (values: any) => {
    if (!contract) return;
    setLoading(true);
    try {
      const requestData: ProcessRequest = {
        action: actionType,
        version: contract.version,
        ...values,
      };

      if (actionType === 'assign') {
        await contractApi.assign(contractId, {
          ...requestData,
          assignee_id: values.assignee_id,
        });
      } else {
        await contractApi.process(contractId, requestData);
      }

      message.success('操作成功');
      setActionModal(false);
      loadContract();
    } catch (error: any) {
      const detail = error.response?.data?.detail || '操作失败';
      const errorCode = error.response?.data?.error_code;
      message.error(`${detail}${errorCode ? ` (错误码: ${errorCode})` : ''}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadEvidence = async (values: any) => {
    if (!contract) return;
    setLoading(true);
    try {
      await evidenceApi.upload(contractId, {
        ...values,
        version: contract.version,
      });
      message.success('证据上传成功');
      setEvidenceModal(false);
      loadContract();
    } catch (error: any) {
      const detail = error.response?.data?.detail || '上传失败';
      const errorCode = error.response?.data?.error_code;
      const contractNo = error.response?.data?.contract_no;
      message.error(`${contractNo ? `[${contractNo}] ` : ''}${detail}${errorCode ? ` (错误码: ${errorCode})` : ''}`);
    } finally {
      setLoading(false);
    }
  };

  const getActionInfo = (action: string) => {
    if (!contract) return { label: '', targetStatus: '', targetStage: '' };
    
    const statusMap: Record<string, { label: string; targetStatus?: string; targetStage?: string }> = {
      assign: { label: '分派', targetStatus: 'ASSIGNED', targetStage: 'OPINION_CORRECTION' },
      review: { label: '审核通过', targetStatus: 'REVIEWED', targetStage: 'FINAL_ARCHIVE' },
      process: { label: '办理', targetStatus: 'REVIEWED', targetStage: 'FINAL_ARCHIVE' },
      return: { 
        label: '退回', 
        targetStatus: contract.status === 'ASSIGNED' ? 'PENDING_ASSIGN' : 'ASSIGNED',
        targetStage: contract.current_stage === 'OPINION_CORRECTION' ? 'CONTRACT_REVIEW' : 'OPINION_CORRECTION'
      },
      archive: { label: '归档', targetStatus: 'REVIEWED', targetStage: 'FINAL_ARCHIVE' },
      final_review: { label: '最终复核', targetStatus: 'REVIEWED', targetStage: 'FINAL_ARCHIVE' },
      correct: { label: '补正', targetStatus: contract.status, targetStage: contract.current_stage },
    };
    
    return statusMap[action] || { label: action, targetStatus: '', targetStage: '' };
  };

  const getAvailableActions = () => {
    if (!contract || !user) return [];

    const actions: any[] = [];
    const role = user.role;
    const isHandler = contract.current_handler?.id === user.id;

    if (contract.status === 'PENDING_ASSIGN') {
      if (
        [Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR].includes(
          role as Role
        )
      ) {
        actions.push({ key: 'assign', label: '分派', type: 'primary' });
      }
    }

    if (contract.status === 'ASSIGNED') {
      if (
        [Role.REVIEW_SUPERVISOR, Role.LAWYER].includes(role as Role) &&
        (isHandler || role === Role.REVIEW_SUPERVISOR)
      ) {
        actions.push({
          key: 'review',
          label: '审核通过',
          type: 'primary',
        });
        actions.push({ key: 'correct', label: '补正', type: 'default' });
        actions.push({ key: 'return', label: '退回', type: 'default' });
      }
    }

    if (contract.status === 'REVIEWED') {
      if (
        [Role.REVIEW_LEADER, Role.DIRECTOR].includes(
          role as Role
        )
      ) {
        actions.push({ key: 'archive', label: '归档', type: 'primary' });
        actions.push({ key: 'return', label: '退回补正', type: 'default' });
      }
    }

    const canUploadEvidence = () => {
      if (!contract || !user) return false;
      const role = user.role as Role;
      
      const uploadRoles: Record<string, Role[]> = {
        [Stage.CONTRACT_REVIEW]: [Role.CASE_ASSISTANT, Role.CONTRACT_REGISTRAR],
        [Stage.OPINION_CORRECTION]: [Role.LAWYER, Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR],
        [Stage.FINAL_ARCHIVE]: [Role.REVIEW_LEADER, Role.DIRECTOR, Role.REVIEW_SUPERVISOR],
      };
      
      const allowedRoles = uploadRoles[contract.current_stage] || [];
      return allowedRoles.includes(role) || role === Role.REVIEW_SUPERVISOR;
    };

    if (canUploadEvidence()) {
      actions.push({
        key: 'upload_evidence',
        label: '上传证据',
        type: 'default',
      });
    }

    return actions;
  };

  const getEvidenceTypeOptions = () => {
    if (!contract) return [];
    
    const stageOptions: Record<string, { value: string; label: string }[]> = {
      [Stage.CONTRACT_REVIEW]: [
        { value: 'CONTRACT_DOCUMENT', label: '合同文本' },
        { value: 'REVIEW_OPINION', label: '审查意见' },
      ],
      [Stage.OPINION_CORRECTION]: [
        { value: 'REVIEW_OPINION', label: '审查意见' },
        { value: 'CORRECTION_NOTE', label: '补正说明' },
      ],
      [Stage.FINAL_ARCHIVE]: [
        { value: 'FINAL_VERSION', label: '定稿版本' },
        { value: 'ARCHIVE_PROOF', label: '归档凭证' },
      ],
    };
    
    return stageOptions[contract.current_stage] || [];
  };

  if (!contract) {
    return (
      <AppLayout>
        <Card loading={loading}>
          <div style={{ textAlign: 'center', padding: 40 }}>加载中...</div>
        </Card>
      </AppLayout>
    );
  }

  const actions = getAvailableActions();
  const actionInfo = getActionInfo(actionType);

  const stageOrder = [Stage.CONTRACT_REVIEW, Stage.OPINION_CORRECTION, Stage.FINAL_ARCHIVE];
  const currentStageIndex = stageOrder.indexOf(contract.current_stage);

  const evidenceByStage: Record<string, any[]> = {};
  contract.attachments.forEach((att) => {
    if (!evidenceByStage[att.stage]) {
      evidenceByStage[att.stage] = [];
    }
    evidenceByStage[att.stage].push(att);
  });

  const exceptionColumns = [
    {
      title: '异常类型',
      dataIndex: 'exception_type',
      key: 'exception_type',
      width: 100,
    },
    {
      title: '错误码',
      dataIndex: 'error_code',
      key: 'error_code',
      width: 80,
    },
    {
      title: '异常信息',
      dataIndex: 'message',
      key: 'message',
      ellipsis: true,
    },
    {
      title: '操作人',
      dataIndex: 'operator_role_name',
      key: 'operator',
      width: 100,
      render: (_: any, record: any) =>
        record.operator?.username || '-',
    },
    {
      title: '时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 140,
      render: (t: string) => dayjs(t).format('YYYY-MM-DD HH:mm'),
    },
  ];

  return (
    <AppLayout>
      <Card
        title={
          <Space>
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => router.push('/dashboard')}
            >
              返回列表
            </Button>
            <Title level={4} style={{ margin: 0 }}>
              {contract.contract_name}
            </Title>
            <Tag color={STATUS_COLORS[contract.status]}>
              {contract.status_name}
            </Tag>
            <Tag color={WARNING_STATUS_COLORS[contract.warning_status]}>
              {contract.warning_status_name}
            </Tag>
          </Space>
        }
        extra={
          <Space>
            {actions.map((action) =>
              action.key === 'upload_evidence' ? (
                <Button
                  key={action.key}
                  icon={<UploadOutlined />}
                  onClick={() => setEvidenceModal(true)}
                >
                  {action.label}
                </Button>
              ) : (
                <Button
                  key={action.key}
                  type={action.type as any}
                  onClick={() => handleAction(action.key)}
                >
                  {action.label}
                </Button>
              )
            })}
          </Space>
        }
      >
        {!contract.has_required_evidence && (
          <Alert
            message="证据不完整"
            description="合同审查、意见补正、定稿归档证据未对齐，无法推进到下一阶段"
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <Row gutter={24}>
          <Col span={16}>
            <Card title="基本信息" size="small" style={{ marginBottom: 16 }}>
              <Descriptions column={2} size="small">
                <Descriptions.Item label="合同编号">
                  {contract.contract_no}
                </Descriptions.Item>
                <Descriptions.Item label="版本">
                  v{contract.version}
                </Descriptions.Item>
                <Descriptions.Item label="合同类型">
                  {contract.contract_type}
                </Descriptions.Item>
                <Descriptions.Item label="合同金额">
                  ¥{contract.amount.toLocaleString()}
                </Descriptions.Item>
                <Descriptions.Item label="甲方">
                  {contract.party_a}
                </Descriptions.Item>
                <Descriptions.Item label="乙方">
                  {contract.party_b}
                </Descriptions.Item>
                <Descriptions.Item label="创建人">
                  {contract.created_by?.username || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="当前处理人">
                  {contract.current_handler?.username || '未指定'}
                </Descriptions.Item>
                <Descriptions.Item label="被指派人">
                  {contract.assigned_to?.username || '未指定'}
                </Descriptions.Item>
                <Descriptions.Item label="截止时间">
                  {contract.deadline
                    ? dayjs(contract.deadline).format('YYYY-MM-DD HH:mm')
                    : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="创建时间" span={2}>
                  {dayjs(contract.created_at).format('YYYY-MM-DD HH:mm')}
                </Descriptions.Item>
              </Descriptions>
            </Card>

            <Card title="阶段进度" size="small" style={{ marginBottom: 16 }}>
              <Steps current={currentStageIndex} size="small">
                <Step
                  title="合同审查"
                  status={
                    contract.review_entry_complete ? 'finish' : 'process'
                  }
                  description={
                    contract.review_entry_complete ? (
                      <Text type="success">证据完整</Text>
                    ) : (
                      <Text type="warning">证据不完整</Text>
                    )
                  }
                />
                <Step
                  title="意见补正"
                  status={
                    contract.current_stage === Stage.CONTRACT_REVIEW
                      ? 'wait'
                      : contract.correction_complete
                      ? 'finish'
                      : 'process'
                  }
                  description={
                    contract.current_stage === Stage.CONTRACT_REVIEW ? (
                      <Text type="secondary">未开始</Text>
                    ) : contract.correction_complete ? (
                      <Text type="success">证据完整</Text>
                    ) : (
                      <Text type="warning">证据不完整</Text>
                    )
                  }
                />
                <Step
                  title="定稿归档"
                  status={
                    contract.current_stage !== Stage.FINAL_ARCHIVE
                      ? 'wait'
                      : contract.archive_evidence_complete
                      ? 'finish'
                      : 'process'
                  }
                  description={
                    contract.current_stage !== Stage.FINAL_ARCHIVE ? (
                      <Text type="secondary">未开始</Text>
                    ) : contract.archive_evidence_complete ? (
                      <Text type="success">证据完整</Text>
                    ) : (
                      <Text type="warning">证据不完整</Text>
                    )
                  }
                />
              </Steps>
            </Card>

            <Card title="处理记录" size="small">
              <Timeline className="record-timeline">
                {contract.records.map((record) => (
                  <Timeline.Item
                    key={record.id}
                    color={
                      record.action.includes('退回')
                        ? 'red'
                        : record.action.includes('创建')
                        ? 'blue'
                        : 'green'
                    }
                  >
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <Space>
                        <Text strong>{record.action}</Text>
                        <Tag>{record.operator_role_name}</Tag>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {dayjs(record.created_at).format(
                            'YYYY-MM-DD HH:mm'
                          )}
                        </Text>
                      </Space>
                      {record.from_status_name && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          状态：{record.from_status_name} →{' '}
                          <b>{record.to_status_name}</b>
                        </Text>
                      )}
                      {record.from_stage_name && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          阶段：{record.from_stage_name} →{' '}
                          <b>{record.to_stage_name}</b>
                        </Text>
                      )}
                      {record.remarks && (
                        <Paragraph style={{ margin: 0, fontSize: 13 }}>
                          {record.remarks}
                        </Paragraph>
                      )}
                      {record.correction_content && (
                        <Alert
                          type="info"
                          showIcon
                          message="补正内容"
                          description={
                            <pre
                              style={{
                                margin: 0,
                                whiteSpace: 'pre-wrap',
                                background: 'transparent',
                                border: 'none',
                                padding: 0,
                              }}
                            >
                              {record.correction_content}
                            </pre>
                          }
                        />
                      )}
                    </Space>
                  </Timeline.Item>
                ))}
              </Timeline>
            </Card>
          </Col>

          <Col span={8}>
            <Card title="证据附件" size="small" style={{ marginBottom: 16 }}>
              {Object.entries(STAGE_LABELS).map(([stage, label]) => {
                const stageIndex = stageOrder.indexOf(stage as Stage);
                const isBeforeOrCurrent = currentStageIndex >= stageIndex;
                const isCurrent = contract.current_stage === stage;
                
                let completeFlag = false;
                if (stage === Stage.CONTRACT_REVIEW) {
                  completeFlag = contract.review_entry_complete;
                } else if (stage === Stage.OPINION_CORRECTION) {
                  completeFlag = contract.correction_complete;
                } else {
                  completeFlag = contract.archive_evidence_complete;
                }
                
                let statusTag;
                if (isBeforeOrCurrent) {
                  if (completeFlag) {
                    statusTag = (
                      <Tag color="success" icon={<CheckCircleOutlined />}>
                        证据完整
                      </Tag>
                    );
                  } else if (isCurrent) {
                    statusTag = (
                      <Tag color="processing">进行中</Tag>
                    );
                  } else {
                    statusTag = (
                      <Tag color="warning" icon={<ExclamationCircleOutlined />}>
                        证据缺失
                      </Tag>
                    );
                  }
                } else {
                  statusTag = <Tag>未开始</Tag>;
                }
                
                return (
                  <div
                    key={stage}
                    className={`stage-card ${isCurrent ? 'active' : ''}`}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 8,
                      }}
                    >
                      <Text strong>{label}</Text>
                      {statusTag}
                    </div>
                    <List
                      size="small"
                      dataSource={evidenceByStage[stage] || []}
                      renderItem={(item) => (
                        <List.Item>
                          <List.Item.Meta
                            avatar={<FileTextOutlined />}
                            title={
                              <Space>
                                <Text>{item.file_name}</Text>
                                <Tag color="blue">{item.evidence_type_name}</Tag>
                              </Space>
                            }
                            description={
                              <div>
                                <div style={{ fontSize: 11, color: '#888' }}>
                                  {item.uploaded_by?.username || ' '}
                                  {' '}上传于{' '}
                                  {dayjs(item.uploaded_at).format('MM-DD HH:mm')}
                                </div>
                                {item.description && (
                                  <div style={{ fontSize: 11, color: '#666' }}>
                                    {item.description}
                                  </div>
                                )}
                              </div>
                            }
                          />
                        </List.Item>
                      )}
                    />
                  </div>
                );
              })}
            </Card>

            {contract.exceptions.length > 0 && (
              <Card
                title={`异常记录 (${contract.exceptions.length})`}
                size="small"
              >
                <Table
                  columns={exceptionColumns}
                  dataSource={contract.exceptions}
                  rowKey="id"
                  pagination={false}
                  size="small"
                />
              </Card>
            )}

            {contract.remarks && (
              <Card title="备注" size="small" style={{ marginTop: 16 }}>
                <Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                  {contract.remarks}
                </Paragraph>
              </Card>
            )}
          </Col>
        </Row>
      </Card>

      <Modal
        title={
          actionType === 'assign'
            ? '分派单据'
            : actionType === 'return'
            ? '退回补正'
            : actionType === 'correct'
            ? '补正处理'
            : actionType === 'review'
            ? '审核通过'
            : actionType === 'archive'
            ? '归档处理'
            : '处理单据'
        }
        open={actionModal}
        onCancel={() => setActionModal(false)}
        footer={null}
        width={560}
      >
        {actionInfo.targetStatus && contract && (
          <Alert
            type="info"
            showIcon
            message="操作预览"
            description={
              <Space split={<Text type="secondary">|</Text>}>
                <span>
                  状态：{contract.status_name} →{' '}
                  <b>{STATUS_LABELS[actionInfo.targetStatus as keyof typeof STATUS_LABELS] || actionInfo.targetStatus}</b>
                </span>
                <span>
                  阶段：{contract.current_stage_name} →{' '}
                  <b>{STAGE_LABELS[actionInfo.targetStage as keyof typeof STAGE_LABELS] || actionInfo.targetStage}</b>
                </span>
              </Space>
            }
            style={{ marginBottom: 16 }}
          />
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmitAction}
        >
          {actionType === 'assign' && (
            <Form.Item
              name="assignee_id"
              label="分派给"
              rules={[{ required: true, message: '请选择处理人' }]}
            >
              <Select
                placeholder="请选择处理人"
                options={users.map((u) => ({
                  value: u.id,
                  label: `${u.username} - ${u.role_name}`,
                }))}
              />
            </Form.Item>
          )}

          {(actionType === 'correct' || actionType === 'return') && (
            <Form.Item
              name="correction_content"
              label="补正内容"
              rules={[
                { required: true, message: '请输入补正内容' },
              ]}
            >
              <Input.TextArea
                rows={4}
                placeholder="请详细说明需要补正的内容"
              />
            </Form.Item>
          )}

          {(actionType === 'archive' || actionType === 'review') && (
            <Form.Item
              name="evidence_complete"
              label="证据完整性确认"
              valuePropName="checked"
            >
              <Checkbox>确认三阶段证据已对齐、完整</Checkbox>
            </Form.Item>
          )}

          <Form.Item name="remarks" label="备注">
            <Input.TextArea rows={3} placeholder="请输入处理备注（可选）" />
          </Form.Item>

          <Form.Item>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => setActionModal(false)}>
                取消
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={loading}
              >
                提交
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="上传证据"
        open={evidenceModal}
        onCancel={() => setEvidenceModal(false)}
        footer={null}
        width={500}
      >
        {contract && (
          <Alert
            type="info"
            showIcon
            message={`将上传到当前阶段：${contract.current_stage_name}`}
            style={{ marginBottom: 16 }}
          />
        )}
        <Form
          form={evidenceForm}
          layout="vertical"
          onFinish={handleUploadEvidence}
        >
          <Form.Item
            name="evidence_type"
            label="证据类型"
            rules={[{ required: true, message: '请选择证据类型' }]}
          >
            <Select placeholder="请选择证据类型" options={getEvidenceTypeOptions()} />
          </Form.Item>
          <Form.Item
            name="file_name"
            label="文件名"
            rules={[{ required: true, message: '请输入文件名' }]}
          >
            <Input placeholder="例如：HT-2026-001_合同文本.pdf" />
          </Form.Item>
          <Form.Item name="description" label="说明">
            <Input.TextArea rows={2} placeholder="可选，说明文件内容" />
          </Form.Item>
          <Form.Item>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => setEvidenceModal(false)}>取消</Button>
              <Button type="primary" htmlType="submit" loading={loading}>
                上传
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </AppLayout>
  );
}
