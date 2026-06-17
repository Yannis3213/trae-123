import React, { useEffect, useState } from 'react';
import {
  Card,
  Row,
  Col,
  Descriptions,
  Steps,
  Tabs,
  Button,
  Space,
  Typography,
  Tag,
  Modal,
  Form,
  Upload,
  Input,
  Select,
  message,
  Spin,
  Alert,
  Table,
  Divider,
  Tooltip,
} from 'antd';
import {
  ArrowLeftOutlined,
  ArrowUpOutlined,
  CloseCircleOutlined,
  SwapOutlined,
  CheckCircleOutlined,
  ReloadOutlined,
  UploadOutlined,
  PaperClipOutlined,
  EyeOutlined,
  DownloadOutlined,
  FileTextOutlined,
  UserOutlined,
  PhoneOutlined,
  EnvironmentOutlined,
  DiffOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import * as complaintApi from '@/api/modules/complaints';
import {
  UpgradeComplaint,
  OperationLog,
  Evidence,
  ComplaintStatus,
  UserRole,
  EvidencePayload,
} from '@/types';
import { useUserStore, getRoleName } from '@/store/user';
import StatusTag from '@/components/StatusTag';
import OperationTimeline from '@/components/OperationTimeline';
import dayjs from 'dayjs';

const { Title, Text, Paragraph } = Typography;
const { Step } = Steps;
const { TabPane } = Tabs;
const { Option } = Select;

const STATUS_FLOW = [
  { status: '待提交', title: '坐席提交', role: 'agent' as UserRole },
  { status: '待质检', title: '质检处理', role: 'supervisor' as UserRole },
  { status: '待复核', title: '经理确认', role: 'manager' as UserRole },
  { status: '已完成', title: '完成', role: null },
];

type ActionType = 'submit' | 'resubmit' | 'qc_reject' | 'qc_pass' | 'transfer' | 'confirm' | 'reject';

const ComplaintDetail: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<UpgradeComplaint | null>(null);
  const [operations, setOperations] = useState<OperationLog[]>([]);
  const [evidences, setEvidences] = useState<Evidence[]>([]);
  const [actionModal, setActionModal] = useState<{ visible: boolean; action: ActionType | null }>({
    visible: false,
    action: null,
  });
  const [actionLoading, setActionLoading] = useState(false);
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState<any[]>([]);
  const activeRole = useUserStore((state) => state.activeRole);
  const refreshVersion = useUserStore((state) => state.refreshVersion);

  const fetchDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const detailData = await complaintApi.getDetail(Number(id));
      setDetail(detailData);
      setOperations(detailData.operations || []);
      setEvidences(detailData.evidences || []);
      if (!(detailData.operations && detailData.operations.length > 0)) {
        try {
          const opsData = await complaintApi.listOperations(Number(id));
          setOperations(opsData || []);
        } catch {}
      }
    } catch (error) {
      console.error('获取详情失败:', error);
      setDetail(getMockDetail());
      setOperations(getMockOperations());
      setEvidences(getMockEvidences());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id, refreshVersion]);

  const getMockDetail = (): UpgradeComplaint => {
    const statusMap: Record<UserRole, ComplaintStatus> = {
      agent: '待提交',
      supervisor: '待质检',
      manager: '待复核',
    };
    const currentStatus: ComplaintStatus = activeRole ? statusMap[activeRole] : '待提交';
    return {
      id: Number(id) || 1001,
      complaintNo: `TS${dayjs().format('YYYYMMDD')}0001`,
      customerName: '张三',
      customerPhone: '13812345678',
      source: '电话',
      complaintType: '退款问题',
      complaintContent:
        '客户于2024年1月15日在我司官网购买了一台价值¥2,999元的手机，收到货后发现屏幕有划痕，外观有磕碰痕迹。客户要求全额退款并赔偿精神损失费¥500元。客户表示如果72小时内无法得到满意答复，将向12315投诉并曝光至社交媒体。',
      involvedAmount: 3499,
      status: currentStatus,
      batchNo: `BATCH${dayjs().format('YYYYMM')}0101`,
      isDuplicate: false,
      hasDifference: true,
      createdAt: dayjs().subtract(2, 'day').toISOString(),
      updatedAt: dayjs().subtract(1, 'hour').toISOString(),
      evidences: [],
      operations: [],
    };
  };

  const getMockOperations = (): OperationLog[] => {
    return [
      {
        id: 1,
        complaintId: Number(id) || 1001,
        operatorId: 1,
        operatorRole: 'agent',
        action: '创建投诉单',
        fromStatus: '待提交',
        toStatus: '待提交',
        remark: '系统自动创建，来源：线下台账导入',
        createdAt: dayjs().subtract(2, 'day').toISOString(),
        operatorName: '系统',
      },
    ];
  };

  const getMockEvidences = (): Evidence[] => {
    return [
      {
        id: 1,
        complaintId: Number(id) || 1001,
        uploadBy: 1,
        evidenceType: 'image',
        fileName: '客户聊天记录截图.png',
        fileUrl: '#',
        description: '客户反馈截图',
        createdAt: dayjs().subtract(1, 'day').toISOString(),
      },
    ];
  };

  const getCurrentStepIndex = (status: ComplaintStatus): number => {
    if (status === '已完成') return STATUS_FLOW.length - 1;
    const idx = STATUS_FLOW.findIndex((s) => s.status === status);
    if (idx === -1) {
      if (status === '已退回' || status === '重新提交' || status === '主管退回') return 0;
      return 0;
    }
    return idx;
  };

  const getStepStatus = (index: number, currentIdx: number): 'wait' | 'process' | 'finish' | 'error' => {
    if ((detail?.status === '已退回' || detail?.status === '主管退回') && index === 0) return 'error';
    if (detail?.status === '重新提交' && index === 0) return 'process';
    if (index < currentIdx) return 'finish';
    if (index === currentIdx) return 'process';
    return 'wait';
  };

  const canAgentOperate = (status: ComplaintStatus): ActionType[] => {
    if (status === '待提交') return ['submit'];
    if (status === '已退回' || status === '重新提交') return ['resubmit'];
    return [];
  };

  const canSupervisorOperate = (status: ComplaintStatus): ActionType[] => {
    if (status === '待质检' || status === '重新提交') return ['qc_pass', 'qc_reject', 'transfer'];
    if (status === '主管退回') return ['qc_pass', 'qc_reject', 'transfer'];
    return [];
  };

  const canManagerOperate = (status: ComplaintStatus): ActionType[] => {
    if (status === '待复核') return ['confirm', 'reject'];
    return [];
  };

  const getAvailableActions = (): { key: ActionType; label: string; icon: React.ReactNode; danger?: boolean; type?: 'primary' | 'default' | 'dashed'; disabled?: boolean; disabledReason?: string }[] => {
    if (!detail || !activeRole) return [];
    const actions: any[] = [];
    const status = detail.status;

    let allowedActions: ActionType[] = [];
    if (activeRole === 'agent') {
      allowedActions = canAgentOperate(status);
    } else if (activeRole === 'supervisor') {
      allowedActions = canSupervisorOperate(status);
    } else if (activeRole === 'manager') {
      allowedActions = canManagerOperate(status);
    }

    if (activeRole === 'agent') {
      actions.push({
        key: 'submit',
        label: '提交升级',
        icon: <ArrowUpOutlined />,
        type: 'primary' as const,
        disabled: !allowedActions.includes('submit'),
        disabledReason: allowedActions.includes('submit') ? undefined : `当前状态「${status}」下坐席不可提交升级`,
      });
      actions.push({
        key: 'resubmit',
        label: '重新提交',
        icon: <ReloadOutlined />,
        type: 'primary' as const,
        disabled: !allowedActions.includes('resubmit'),
        disabledReason: allowedActions.includes('resubmit') ? undefined : `当前状态「${status}」下坐席不可重新提交`,
      });
    }

    if (activeRole === 'supervisor') {
      actions.push({
        key: 'qc_pass',
        label: '质检通过',
        icon: <CheckCircleOutlined />,
        type: 'primary' as const,
        disabled: !allowedActions.includes('qc_pass'),
        disabledReason: allowedActions.includes('qc_pass') ? undefined : `当前状态「${status}」下主管不可质检通过`,
      });
      actions.push({
        key: 'qc_reject',
        label: '质检退回',
        icon: <CloseCircleOutlined />,
        danger: true,
        disabled: !allowedActions.includes('qc_reject'),
        disabledReason: allowedActions.includes('qc_reject') ? undefined : `当前状态「${status}」下主管不可质检退回`,
      });
      actions.push({
        key: 'transfer',
        label: '责任转派',
        icon: <SwapOutlined />,
        disabled: !allowedActions.includes('transfer'),
        disabledReason: allowedActions.includes('transfer') ? undefined : `当前状态「${status}」下主管不可转派`,
      });
    }

    if (activeRole === 'manager') {
      actions.push({
        key: 'confirm',
        label: '确认结案',
        icon: <CheckCircleOutlined />,
        type: 'primary' as const,
        disabled: !allowedActions.includes('confirm'),
        disabledReason: allowedActions.includes('confirm') ? undefined : `当前状态「${status}」下经理不可确认结案`,
      });
      actions.push({
        key: 'reject',
        label: '退回处理',
        icon: <CloseCircleOutlined />,
        danger: true,
        disabled: !allowedActions.includes('reject'),
        disabledReason: allowedActions.includes('reject') ? undefined : `当前状态「${status}」下经理不可退回`,
      });
    }

    return actions.filter((a) => a.disabled || true);
  };

  const openActionModal = (action: ActionType) => {
    const actionConfig = getAvailableActions().find((a) => a.key === action);
    if (actionConfig?.disabled) {
      message.warning(actionConfig.disabledReason || '当前状态下不可执行此操作');
      return;
    }
    setActionModal({ visible: true, action });
    form.resetFields();
    setFileList([]);
  };

  const getActionTitle = (action: ActionType): string => {
    const titles: Record<ActionType, string> = {
      submit: '提交升级',
      resubmit: '重新提交升级',
      qc_reject: '质检退回',
      qc_pass: '质检通过',
      transfer: '责任转派',
      confirm: '确认结案',
      reject: '退回处理',
    };
    return titles[action];
  };

  const buildEvidencePayload = (): EvidencePayload[] => {
    return fileList.map((f) => ({
      evidenceType: f.type || 'other',
      fileName: f.name,
      fileUrl: f.url || `/uploads/${f.name}`,
      description: f.name,
    }));
  };

  const handleActionSubmit = async () => {
    try {
      const values = await form.validateFields();
      setActionLoading(true);

      const evidencesPayload = buildEvidencePayload();
      const cid = Number(id);

      switch (actionModal.action) {
        case 'submit':
          await complaintApi.upgrade(cid, { remark: values.remark, evidences: evidencesPayload });
          break;
        case 'resubmit':
          await complaintApi.resubmit(cid, { remark: values.remark, evidences: evidencesPayload });
          break;
        case 'qc_reject':
          await complaintApi.reject(cid, { remark: values.exceptionReason || values.remark, evidences: evidencesPayload });
          break;
        case 'qc_pass':
          await complaintApi.transfer(cid, {
            result: 'pass',
            assignedDept: values.assignedDept,
            assignedHandler: values.transferTo ? String(values.transferTo) : undefined,
            remark: values.remark,
            evidences: evidencesPayload,
          });
          break;
        case 'transfer':
          await complaintApi.transfer(cid, {
            result: 'transfer',
            assignedDept: values.assignedDept,
            assignedHandler: values.transferTo ? String(values.transferTo) : undefined,
            remark: values.remark,
            evidences: evidencesPayload,
          });
          break;
        case 'confirm':
          await complaintApi.confirm(cid, {
            result: 'confirm',
            compensationAmount: values.compensationAmount,
            compensationMethod: values.compensationMethod,
            remark: values.remark,
            evidences: evidencesPayload,
          });
          break;
        case 'reject':
          await complaintApi.reject(cid, { remark: values.exceptionReason || values.remark, evidences: evidencesPayload });
          break;
      }

      message.success(`${getActionTitle(actionModal.action!)}成功`);
      setActionModal({ visible: false, action: null });
      fetchDetail();
    } catch (error: any) {
      message.error(error.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  };

  const needExceptionReason =
    actionModal.action === 'qc_reject' || actionModal.action === 'reject';
  const needTransferTo = actionModal.action === 'qc_pass' || actionModal.action === 'transfer';
  const needCompensation = actionModal.action === 'confirm';

  const evidenceColumns = [
    {
      title: '文件名',
      dataIndex: 'fileName',
      key: 'fileName',
      render: (text: string, record: Evidence) => (
        <Space>
          <PaperClipOutlined />
          <a href={record.fileUrl} target="_blank" rel="noopener noreferrer">
            {text}
          </a>
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'evidenceType',
      key: 'evidenceType',
      width: 100,
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      render: (text: string) => text || '-',
    },
    {
      title: '上传时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (text: string) => dayjs(text).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, record: Evidence) => (
        <Space>
          <Tooltip title="预览">
            <Button type="link" size="small" icon={<EyeOutlined />} />
          </Tooltip>
          <Tooltip title="下载">
            <Button
              type="link"
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => message.info('下载功能演示')}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  const renderLedgerComparison = () => {
    if (!detail?.hasDifference) {
      return <Alert type="info" message="无差异数据" />;
    }
    return (
      <Alert
        type="warning"
        showIcon
        message={detail.differenceDetail || '该投诉单导入数据与原文存在差异，请仔细核对'}
      />
    );
  };

  const visibleActions = getAvailableActions();

  return (
    <Spin spinning={loading}>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div>
          <Space size="middle">
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
              返回列表
            </Button>
            <Title level={3} style={{ margin: 0 }}>
              投诉单详情
              {detail && (
                <Tag color="blue" style={{ fontSize: 14, marginLeft: 12 }}>
                  {detail.complaintNo}
                </Tag>
              )}
            </Title>
            {detail && <StatusTag status={detail.status} />}
          </Space>
        </div>

        <Row gutter={[24, 24]}>
          <Col xs={24} lg={12}>
            <Card title={<Space><UserOutlined /><span>客户基础信息</span></Space>} style={{ borderRadius: 12 }}>
              {detail && (
                <Descriptions column={1} bordered size="small">
                  <Descriptions.Item label="客户姓名">
                    <Space>
                      <UserOutlined />
                      {detail.customerName}
                    </Space>
                  </Descriptions.Item>
                  <Descriptions.Item label="手机号">
                    <Space>
                      <PhoneOutlined />
                      <Text copyable>{detail.customerPhone}</Text>
                    </Space>
                  </Descriptions.Item>
                  {detail.idCard && (
                    <Descriptions.Item label="身份证号">{detail.idCard}</Descriptions.Item>
                  )}
                  {detail.address && (
                    <Descriptions.Item label="地址">
                      <Space>
                        <EnvironmentOutlined />
                        {detail.address}
                      </Space>
                    </Descriptions.Item>
                  )}
                  <Descriptions.Item label="来源">
                    <Tag color="blue">{detail.source}</Tag>
                    {detail.batchNo && (
                      <Tag color="purple" style={{ marginTop: 4 }}>
                        <FileTextOutlined /> {detail.batchNo}
                      </Tag>
                    )}
                  </Descriptions.Item>
                  {detail.complaintType && (
                    <Descriptions.Item label="投诉类型">{detail.complaintType}</Descriptions.Item>
                  )}
                  <Descriptions.Item label="涉及金额">
                    <Text strong style={{ color: detail.involvedAmount > 1000 ? '#ff4d4f' : '#1677ff', fontSize: 18 }}>
                      ¥{(detail.involvedAmount || 0).toLocaleString()}
                    </Text>
                  </Descriptions.Item>
                  {detail.originalDept && (
                    <Descriptions.Item label="原归属部门">{detail.originalDept}</Descriptions.Item>
                  )}
                  {detail.originalHandler && (
                    <Descriptions.Item label="原处理人">{detail.originalHandler}</Descriptions.Item>
                  )}
                  <Descriptions.Item label="创建时间">
                    {dayjs(detail.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                  </Descriptions.Item>
                </Descriptions>
              )}
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card title={<Space><EnvironmentOutlined /><span>处理进度</span></Space>} style={{ borderRadius: 12 }}>
              {detail && (
                <>
                  <Steps
                    direction="vertical"
                    size="small"
                    current={getCurrentStepIndex(detail.status)}
                    style={{ padding: '16px 0' }}
                  >
                    {STATUS_FLOW.map((step, index) => (
                      <Step
                        key={step.status}
                        title={
                          <Space>
                            <span>{step.title}</span>
                            {step.role && (
                              <Tag color={step.role === 'agent' ? 'blue' : step.role === 'supervisor' ? 'orange' : 'purple'}>
                                {getRoleName(step.role)}
                              </Tag>
                            )}
                          </Space>
                        }
                        description={
                          index <= getCurrentStepIndex(detail.status)
                            ? dayjs(detail.updatedAt).format('YYYY-MM-DD HH:mm')
                            : '待处理'
                        }
                        status={getStepStatus(index, getCurrentStepIndex(detail.status))}
                      />
                    ))}
                  </Steps>
                  {(detail.status === '已退回' || detail.status === '主管退回') && (
                    <Alert
                      type="error"
                      showIcon
                      message="该投诉单已被退回，请补充材料后重新提交"
                      style={{ marginTop: 16 }}
                    />
                  )}
                  {detail.hasDifference && (
                    <Alert
                      type="warning"
                      showIcon
                      message="该投诉单导入数据与原文存在差异，请仔细核对"
                      style={{ marginTop: 8 }}
                    />
                  )}
                  {detail.isDuplicate && (
                    <Alert
                      type="warning"
                      showIcon
                      message="该投诉单为重复投诉，请仔细核对"
                      style={{ marginTop: 8 }}
                    />
                  )}
                </>
              )}
            </Card>
          </Col>
        </Row>

        <Card title={<Space><FileTextOutlined /><span>投诉内容</span></Space>} style={{ borderRadius: 12 }}>
          {detail && (
            <Paragraph style={{ fontSize: 15, lineHeight: 1.8, margin: 0 }}>
              {detail.complaintContent}
            </Paragraph>
          )}
        </Card>

        <Card
          style={{ borderRadius: 12 }}
          bodyStyle={{ padding: 0 }}
          tabBarExtraContent={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={fetchDetail}>
                刷新
              </Button>
            </Space>
          }
        >
          <Tabs defaultActiveKey="logs">
            <TabPane tab="处理记录" key="logs">
              <div style={{ padding: 24 }}>
                <OperationTimeline logs={operations} />
              </div>
            </TabPane>
            <TabPane tab={`证据列表 (${evidences.length})`} key="evidences">
              <div style={{ padding: 24 }}>
                <Space direction="vertical" style={{ width: '100%' }} size="large">
                  <div>
                    <Upload
                      multiple
                      fileList={fileList}
                      beforeUpload={(file) => {
                        setFileList((prev) => [...prev, file]);
                        return false;
                      }}
                      onRemove={(file) => {
                        setFileList((prev) => prev.filter((f) => f.uid !== file.uid));
                      }}
                    >
                      <Button icon={<UploadOutlined />}>补充上传证据</Button>
                    </Upload>
                    {fileList.length > 0 && (
                      <Button
                        type="primary"
                        style={{ marginLeft: 12 }}
                        onClick={async () => {
                          message.success('上传成功');
                          const userState = useUserStore.getState();
                          const newEvi: Evidence[] = fileList.map((f) => ({
                            id: Date.now() + Math.random(),
                            complaintId: Number(id),
                            uploadBy: userState.userInfo?.id || 1,
                            evidenceType: f.type || 'other',
                            fileName: f.name,
                            fileUrl: '#',
                            description: f.name,
                            createdAt: new Date().toISOString(),
                          }));
                          setEvidences((prev) => [...prev, ...newEvi]);
                          setFileList([]);
                        }}
                      >
                        确认上传
                      </Button>
                    )}
                  </div>
                  <Table
                    columns={evidenceColumns}
                    dataSource={evidences}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                  />
                </Space>
              </div>
            </TabPane>
            <TabPane tab={<Space><DiffOutlined /><span>线下台账对比</span></Space>} key="ledger">
              <div style={{ padding: 24 }}>
                {renderLedgerComparison()}
              </div>
            </TabPane>
          </Tabs>
        </Card>

        {visibleActions.length > 0 && (
          <Card
          style={{ borderRadius: 12, position: 'sticky', bottom: 0, zIndex: 10 }}
          bodyStyle={{ padding: '16px 24px' }}
        >
          <Space size="middle" style={{ justifyContent: 'space-between', width: '100%' }}>
            <Text type="secondary">
              以 <Tag color="blue">{activeRole ? getRoleName(activeRole) : '未选择'}</Tag> 身份执行以下操作：
            </Text>
            <Space wrap>
              {visibleActions.map((action) => (
                <Tooltip key={action.key} title={action.disabled ? action.disabledReason : ''}>
                  <Button
                    type={action.type || 'default'}
                    danger={action.danger}
                    icon={action.icon}
                    size="large"
                    disabled={action.disabled}
                    onClick={() => openActionModal(action.key)}
                  >
                    {action.label}
                  </Button>
                </Tooltip>
              ))}
            </Space>
          </Space>
        </Card>
        )}
      </Space>

      <Modal
        title={actionModal.action ? getActionTitle(actionModal.action) : ''}
        open={actionModal.visible}
        onOk={handleActionSubmit}
        onCancel={() => setActionModal({ visible: false, action: null })}
        confirmLoading={actionLoading}
        width={600}
        okText="确认提交"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          {needExceptionReason && (
            <Form.Item
              label="异常/退回原因"
              name="exceptionReason"
              rules={[{ required: true, message: '请填写原因' }]}
            >
              <Input.TextArea
                rows={3}
                placeholder="请填写原因，便于后续处理人了解情况"
                maxLength={500}
                showCount
              />
            </Form.Item>
          )}
          {needTransferTo && (
            <>
              <Form.Item label="转派部门（可选）" name="assignedDept">
                <Select
                  placeholder="选择转派部门"
                  allowClear
                  options={[
                    { value: '产品部', label: '产品部' },
                    { value: '技术部', label: '技术部' },
                    { value: '运营部', label: '运营部' },
                    { value: '客服部', label: '客服部' },
                  ]}
                />
              </Form.Item>
              <Form.Item label="转派给（可选）" name="transferTo">
                <Select
                  placeholder="选择转派对象，不选则按默认流程流转"
                  allowClear
                  options={[
                    { value: 4, label: '产品部 - 赵六' },
                    { value: 5, label: '技术部 - 孙七' },
                    { value: 6, label: '运营部 - 周八' },
                  ]}
                />
              </Form.Item>
            </>
          )}
          {needCompensation && (
            <>
              <Form.Item label="赔付金额（可选）" name="compensationAmount">
                <Input type="number" placeholder="请输入赔付金额" prefix="¥" />
              </Form.Item>
              <Form.Item label="赔付方式（可选）" name="compensationMethod">
                <Select
                  placeholder="选择赔付方式"
                  allowClear
                  options={[
                    { value: '现金', label: '现金赔付' },
                    { value: '优惠券', label: '优惠券' },
                    { value: '换货', label: '换货' },
                    { value: '退款', label: '退款' },
                  ]}
                />
              </Form.Item>
            </>
          )}
          <Form.Item label="证据上传（可选）">
            <Upload
              multiple
              beforeUpload={(file) => {
                setFileList((prev) => [...prev, file]);
                return false;
              }}
              onRemove={(file) => {
                setFileList((prev) => prev.filter((f) => f.uid !== file.uid));
              }}
              fileList={fileList}
            >
              <Button icon={<UploadOutlined />}>上传文件</Button>
            </Upload>
          </Form.Item>
          <Form.Item label="备注（可选）" name="remark">
            <Input.TextArea
              rows={2}
              placeholder="填写备注信息"
              maxLength={200}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>
    </Spin>
  );
};

export default ComplaintDetail;
