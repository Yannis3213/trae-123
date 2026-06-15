import React, { useState, useEffect, useRef } from 'react';
import {
  Card,
  Button,
  Space,
  Tag,
  Row,
  Col,
  Descriptions,
  Timeline,
  Modal,
  Form,
  Input,
  Select,
  Upload,
  List,
  message,
  Steps,
  Popconfirm,
  Tabs,
  Badge,
  Alert,
  Empty,
  Tooltip,
  Divider,
  Table,
  Avatar,
  Typography,
} from 'antd';
import {
  ArrowLeftOutlined,
  CheckOutlined,
  RollbackOutlined,
  ExclamationCircleOutlined,
  UploadOutlined,
  DownloadOutlined,
  DeleteOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  WarningOutlined,
  UserOutlined,
  SendOutlined,
  AuditOutlined,
  FileProtectOutlined,
  EditOutlined,
  SaveOutlined,
  StopOutlined,
  ClockCircleFilled,
  QuestionCircleOutlined,
  EyeOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import type { UploadFile, UploadProps } from 'antd/es/upload/interface';
import {
  getInvitationDetailApi,
  updateInvitationApi,
  submitInvitationApi,
  processInvitationApi,
  reviewInvitationApi,
  supplementEvidenceApi,
  getAuditTrailApi,
  uploadAttachmentApi,
  getAttachmentsApi,
  deleteAttachmentApi,
} from '../api';
import { useAuthStore, UserRole, ROLE_NAMES } from '../store/auth';
import {
  InvitationStage,
  InvitationStatus,
  STAGE_NAMES,
  STATUS_NAMES,
  STATUS_COLORS,
  ATTACHMENT_TYPE_NAMES,
  ACTION_NAMES,
} from '../constants/status';

const { Option } = Select;
const { Step } = Steps;
const { TextArea } = Input;
const { Title, Text } = Typography;

const InvitationDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [auditTrail, setAuditTrail] = useState<any>({
    processingRecords: [],
    auditLogs: [],
  });

  const [editMode, setEditMode] = useState(false);
  const [editForm] = Form.useForm();
  const [processModal, setProcessModal] = useState<{
    open: boolean;
    action?: string;
    title?: string;
    api?: 'process' | 'review';
  }>({ open: false });
  const [processForm] = Form.useForm();

  const [evidenceModal, setEvidenceModal] = useState(false);
  const [evidenceForm] = Form.useForm();
  const [auditData, setAuditData] = useState<any[]>([]);

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [d, att, audit] = await Promise.all([
        getInvitationDetailApi(id),
        getAttachmentsApi(id),
        getAuditTrailApi(id),
      ]);
      setDetail(d);
      setAttachments(att);
      setAuditTrail(audit);

      const combined = [
        ...(audit.processingRecords || []).map((r: any) => ({
          time: r.createdAt,
          type: 'process',
          user: r.operator?.displayName || '系统',
          action: ACTION_NAMES[r.action] || r.action,
          detail: r.remark || '',
          from: r.fromStatus
            ? `${STAGE_NAMES[r.fromStage!] || ''} / ${STATUS_NAMES[r.fromStatus] || ''}`
            : '-',
          to: r.toStatus
            ? `${STAGE_NAMES[r.toStage!] || ''} / ${STATUS_NAMES[r.toStatus] || ''}`
            : '-',
        })),
        ...(audit.auditLogs || []).map((l: any) => ({
          time: l.createdAt,
          type: 'audit',
          user: l.user?.displayName || '系统',
          action: l.action,
          detail: l.detail || '',
          from: l.oldValue ? '原值变更' : '-',
          to: l.newValue ? '新值变更' : '-',
        })),
      ].sort(
        (a, b) =>
          new Date(b.time).getTime() - new Date(a.time).getTime()
      );
      setAuditData(combined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  if (!detail) {
    return (
      <div className="page-container">
        <Card loading={loading}>
          <Empty />
        </Card>
      </div>
    );
  }

  const isRegistrar = user?.role === 'invitation_registrar';
  const isSupervisor = user?.role === 'invitation_supervisor';
  const isReviewer = user?.role === 'review_leader';
  const isAccountManager = user?.role === 'account_manager';
  const isOwner =
    detail.createdById === user?.id ||
    detail.registrarId === user?.id ||
    detail.supervisorId === user?.id ||
    detail.reviewerId === user?.id;

  const finalStatuses = [InvitationStatus.ARCHIVED, InvitationStatus.REJECTED];
  const isFinal = finalStatuses.includes(detail.currentStatus);

  const canEditEvidence = !isFinal && (isRegistrar || isSupervisor || isReviewer);
  const canUploadAttachment = canEditEvidence;
  const canDeleteAttachment = !isFinal && (isRegistrar || isSupervisor);

  const getCurrentStep = () => {
    if (detail.currentStage === InvitationStage.MEDIA_INVITATION) return 0;
    if (detail.currentStage === InvitationStage.GUEST_CONFIRMATION) return 1;
    return 2;
  };

  const handleEditSubmit = async () => {
    try {
      const values = await editForm.validateFields();
      await updateInvitationApi(detail.id, values);
      message.success('修改成功');
      setEditMode(false);
      loadDetail();
    } catch (e) {}
  };

  const handleSubmit = async () => {
    try {
      const values = await processForm.validateFields();
      await submitInvitationApi(detail.id, values.remark);
      message.success('提交成功');
      setProcessModal({ open: false });
      processForm.resetFields();
      loadDetail();
    } catch (e) {}
  };

  const handleProcess = async (action: string) => {
    try {
      const values = await processForm.validateFields();
      await processInvitationApi(detail.id, action, values.remark);
      message.success('操作成功');
      setProcessModal({ open: false });
      processForm.resetFields();
      loadDetail();
    } catch (e) {}
  };

  const handleReview = async (action: 'archive' | 'reject' | 'return') => {
    try {
      const values = await processForm.validateFields();
      await reviewInvitationApi(detail.id, action, values.remark);
      message.success('操作成功');
      setProcessModal({ open: false });
      processForm.resetFields();
      loadDetail();
    } catch (e) {}
  };

  const handleEvidenceSubmit = async () => {
    try {
      const values = await evidenceForm.validateFields();
      await supplementEvidenceApi(
        detail.id,
        values.evidenceNote || '',
        values.exceptionNote
      );
      message.success('证据和异常说明已更新');
      setEvidenceModal(false);
      evidenceForm.resetFields();
      loadDetail();
    } catch (e) {}
  };

  const uploadProps: UploadProps = {
    beforeUpload: async (file) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('attachmentType', 'evidence');
      formData.append('description', file.name);
      try {
        await uploadAttachmentApi(detail.id, formData);
        message.success(`附件 ${file.name} 上传成功`);
        loadDetail();
      } catch (e) {}
      return false;
    },
    multiple: true,
  };

  const handleDeleteAttachment = async (attId: string) => {
    try {
      await deleteAttachmentApi(attId);
      message.success('删除成功');
      loadDetail();
    } catch (e) {}
  };

  const renderActionButtons = () => {
    const status = detail.currentStatus;
    const stage = detail.currentStage;

    if (detail.currentStatus === InvitationStatus.ARCHIVED) {
      return (
        <Alert
          type="success"
          showIcon
          icon={<CheckOutlined />}
          message="该邀约单已完成复核归档（终态，不可修改）"
          description={`复核人: ${detail.reviewerNote ? '已填写复核意见' : '完成归档'}`}
        />
      );
    }

    if (detail.currentStatus === InvitationStatus.REJECTED) {
      return (
        <Alert
          type="error"
          showIcon
          icon={<StopOutlined />}
          message="该邀约单已被驳回（终态，不可修改）"
          description={detail.reviewerNote || ''}
        />
      );
    }

    const btns: React.ReactNode[] = [];

    if (isAccountManager) {
      if (
        status === InvitationStatus.DRAFT &&
        detail.createdById === user?.id
      ) {
        btns.push(
          <Button
            key="am_edit"
            icon={<EditOutlined />}
            onClick={() => {
              editForm.setFieldsValue(detail);
              setEditMode(true);
            }}
          >
            修改媒体基础信息
          </Button>,
        );
      }
      if (btns.length === 0) {
        return (
          <Alert
            type="warning"
            showIcon
            icon={<EyeOutlined />}
            message="客户经理视角：仅可查看自己发起/来源标注的邀约单"
            description="如需修改或推进流程，请联系媒体邀约登记员操作。"
          />
        );
      }
    }

    if (isRegistrar) {
      const registrarEditable = [
        InvitationStatus.DRAFT,
        InvitationStatus.PENDING_SUBMIT,
        InvitationStatus.RETURNED_FOR_CORRECTION,
        InvitationStatus.MATERIALS_MISSING,
      ];
      if (registrarEditable.includes(status)) {
        btns.push(
          <Button
            key="edit"
            icon={<EditOutlined />}
            onClick={() => {
              editForm.setFieldsValue(detail);
              setEditMode(true);
            }}
          >
            修改信息
          </Button>,
        );
      }
      const submitable = [
        InvitationStatus.DRAFT,
        InvitationStatus.PENDING_SUBMIT,
        InvitationStatus.RETURNED_FOR_CORRECTION,
        InvitationStatus.MATERIALS_MISSING,
      ];
      if (submitable.includes(status)) {
        btns.push(
          <Button
            key="submit"
            type="primary"
            icon={<SendOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'submit',
                title: '提交主管审核',
              });
            }}
          >
            提交审核
          </Button>,
        );
      }
    }

    if (isSupervisor) {
      const supervisorEditable = [
        InvitationStatus.PENDING_REVIEW,
        InvitationStatus.IN_PROGRESS,
        InvitationStatus.MATERIALS_MISSING,
        InvitationStatus.TIMEOUT,
        InvitationStatus.STATUS_CONFLICT,
        InvitationStatus.RETURNED_FOR_CORRECTION,
        InvitationStatus.PENDING_FINAL_REVIEW,
      ];
      if (supervisorEditable.includes(status)) {
        btns.push(
          <Button
            key="s_edit"
            icon={<EditOutlined />}
            onClick={() => {
              editForm.setFieldsValue(detail);
              setEditMode(true);
            }}
          >
            修改办理信息
          </Button>,
        );
      }

      if (status === InvitationStatus.PENDING_REVIEW) {
        btns.push(
          <Button
            key="approve"
            type="primary"
            icon={<CheckOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'approve',
                title:
                  stage === InvitationStage.INVITATION_REGISTRATION
                    ? '办理通过并提交复核'
                    : '审批通过 - 推进到下一阶段',
              });
            }}
          >
            审批通过
          </Button>,
        );
        btns.push(
          <Button
            key="return"
            danger
            icon={<RollbackOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'return',
                title: '主管退回登记员补正',
                api: 'process',
              });
            }}
          >
            退回补正
          </Button>,
        );
      }

      if (
        [
          InvitationStatus.PENDING_REVIEW,
          InvitationStatus.IN_PROGRESS,
          InvitationStatus.MATERIALS_MISSING,
          InvitationStatus.TIMEOUT,
          InvitationStatus.STATUS_CONFLICT,
          InvitationStatus.RETURNED_FOR_CORRECTION,
        ].includes(status)
      ) {
        btns.push(
          <Button
            key="mark_missing"
            icon={<WarningOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'mark_missing',
                title: '标记材料缺失',
              });
            }}
          >
            标记缺料
          </Button>,
        );
        btns.push(
          <Button
            key="mark_timeout"
            icon={<ClockCircleFilled />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'mark_timeout',
                title: '标记超时未处理',
              });
            }}
          >
            标记超时
          </Button>,
        );
        btns.push(
          <Button
            key="mark_conflict"
            icon={<QuestionCircleOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'mark_conflict',
                title: '标记状态数据冲突',
              });
            }}
          >
            标记冲突
          </Button>,
        );
        btns.push(
          <Button
            key="progress"
            icon={<FileTextOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'progress',
                title: '办理中',
              });
            }}
          >
            办理中
          </Button>,
        );
        btns.push(
          <Button
            key="finalize"
            type="primary"
            icon={<AuditOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'finalize',
                title: '提交复核归档',
              });
            }}
          >
            提交复核
          </Button>,
        );
      }
    }

    if (isReviewer) {
      if (status === InvitationStatus.PENDING_FINAL_REVIEW) {
        btns.push(
          <Button
            key="r_edit"
            icon={<EditOutlined />}
            onClick={() => {
              editForm.setFieldsValue(detail);
              setEditMode(true);
            }}
          >
            修改登记信息
          </Button>,
        );
        btns.push(
          <Button
            key="archive"
            type="primary"
            icon={<FileProtectOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'archive',
                title: '复核通过并归档（终态，不可撤回）',
                api: 'review',
              });
            }}
          >
            复核归档
          </Button>,
        );
        btns.push(
          <Button
            key="return"
            icon={<RollbackOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'return',
                title: '复核退回主管补正',
                api: 'review',
              });
            }}
          >
            退回主管
          </Button>,
        );
        btns.push(
          <Button
            key="reject"
            danger
            icon={<StopOutlined />}
            onClick={() => {
              processForm.resetFields();
              setProcessModal({
                open: true,
                action: 'reject',
                title: '终审驳回（终态，不可撤回）',
                api: 'review',
              });
            }}
          >
            终审驳回
          </Button>,
        );
      }
    }

    if (canEditEvidence) {
      btns.push(
        <Button
          key="evidence"
          icon={<EditOutlined />}
          onClick={() => {
            evidenceForm.setFieldsValue({
              evidenceNote: detail.evidenceNote,
              exceptionNote: detail.exceptionNote,
            });
            setEvidenceModal(true);
          }}
        >
          证据/异常说明
        </Button>,
      );
    }

    if (btns.length === 0) {
      return (
        <Alert
          type="info"
          showIcon
          message="当前状态下无可执行操作"
          description="如权限不符，请切换角色；如需操作请等待前序状态流转完成。"
        />
      );
    }

    return (
      <Space wrap>
        {btns.map((b, i) => (
          <React.Fragment key={i}>{b}</React.Fragment>
        ))}
      </Space>
    );
  };

  const auditColumns = [
    {
      title: '时间',
      dataIndex: 'time',
      key: 'time',
      width: 170,
      render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '操作人',
      dataIndex: 'user',
      key: 'user',
      width: 140,
      render: (v: string) => (
        <span>
          <Avatar size="small" icon={<UserOutlined />} style={{ marginRight: 6 }} />
          {v}
        </span>
      ),
    },
    {
      title: '操作',
      dataIndex: 'action',
      key: 'action',
      width: 140,
      render: (v: string, r: any) => (
        <Tag color={r.type === 'process' ? 'blue' : 'purple'}>
          {v}
        </Tag>
      ),
    },
    {
      title: '变更前',
      dataIndex: 'from',
      key: 'from',
      width: 180,
    },
    {
      title: '变更后',
      dataIndex: 'to',
      key: 'to',
      width: 180,
    },
    {
      title: '详细说明',
      dataIndex: 'detail',
      key: 'detail',
    },
  ];

  const stageProgress = (
    <Steps current={getCurrentStep()} size="small" style={{ marginBottom: 16 }}>
      <Step
        title={STAGE_NAMES[InvitationStage.MEDIA_INVITATION]}
        description="媒体邀约登记"
        status={
          getCurrentStep() >= 0
            ? getCurrentStep() === 0
              ? 'process'
              : 'finish'
            : 'wait'
        }
      />
      <Step
        title={STAGE_NAMES[InvitationStage.GUEST_CONFIRMATION]}
        description="嘉宾出席确认"
        status={
          getCurrentStep() >= 1
            ? getCurrentStep() === 1
              ? 'process'
              : 'finish'
            : 'wait'
        }
      />
      <Step
        title={STAGE_NAMES[InvitationStage.INVITATION_REGISTRATION]}
        description="登记与复核归档"
        status={
          getCurrentStep() >= 2
            ? detail.currentStatus === InvitationStatus.ARCHIVED
              ? 'finish'
              : 'process'
            : 'wait'
        }
      />
    </Steps>
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
            返回列表
          </Button>
          <Title level={4} style={{ margin: 0 }}>
            <FileTextOutlined style={{ marginRight: 8 }} />
            邀约单详情: {detail.invitationNo}
          </Title>
          <Tag color={STATUS_COLORS[detail.currentStatus] || 'default'}>
            {STAGE_NAMES[detail.currentStage]} ·{' '}
            {STATUS_NAMES[detail.currentStatus]}
          </Tag>
          {detail.isDuplicate && (
            <Badge
              color="magenta"
              text={`重复记录 - 与 ${detail.duplicateOfId || '某记录'} 重复`}
            />
          )}
        </Space>
        <Space>
          {canUploadAttachment && (
            <Upload {...uploadProps}>
              <Button icon={<UploadOutlined />}>上传附件</Button>
            </Upload>
          )}
          <Button icon={<ReloadOutlined />} onClick={loadDetail}>
            刷新
          </Button>
        </Space>
      </div>

      <Card className="card-section">
        {stageProgress}
        {renderActionButtons()}
      </Card>

      {detail.currentStatus === InvitationStatus.TIMEOUT && (
        <Alert
          type="warning"
          showIcon
          icon={<ClockCircleOutlined />}
          message="处理已超时"
          description={
            detail.deadline
              ? `截止日期: ${dayjs(detail.deadline).format('YYYY-MM-DD')}，当前已逾期。请尽快补正或向上级说明。`
              : '已超过预约处理时间'
          }
          style={{ marginBottom: 16 }}
        />
      )}
      {detail.currentStatus === InvitationStatus.STATUS_CONFLICT && (
        <Alert
          type="error"
          showIcon
          icon={<ExclamationCircleOutlined />}
          message="数据状态冲突"
          description="线下台账与系统登记数据不一致，请三方核实后提供真实凭证"
          style={{ marginBottom: 16 }}
        />
      )}
      {detail.currentStatus === InvitationStatus.MATERIALS_MISSING && (
        <Alert
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          message="材料缺失待补正"
          description="登记员请根据主管反馈意见尽快补齐所需材料"
          style={{ marginBottom: 16 }}
        />
      )}
      {detail.currentStatus === InvitationStatus.RETURNED_FOR_CORRECTION && (
        <Alert
          type="warning"
          showIcon
          icon={<RollbackOutlined />}
          message="已退回补正"
          description={
            detail.supervisorNote ||
            '请根据退回意见补正相关信息后重新提交审核'
          }
          style={{ marginBottom: 16 }}
        />
      )}
      {detail.currentStatus === InvitationStatus.REJECTED && (
        <Alert
          type="error"
          showIcon
          icon={<StopOutlined />}
          message="已驳回（终态）"
          description={
            detail.reviewerNote || '该邀约单已被复核负责人驳回，不可再操作'
          }
          style={{ marginBottom: 16 }}
        />
      )}
      {detail.differenceNote && (
        <Alert
          type="info"
          showIcon
          message="导入差异说明"
          description={detail.differenceNote}
          style={{ marginBottom: 16 }}
        />
      )}

      <Tabs
        items={[
          {
            key: 'basic',
            label: '基础信息',
            children: (
              <Card className="card-section">
                <div className="card-section">
                  <div className="section-title">基础信息</div>
                  <Descriptions bordered column={2} size="small">
                    <Descriptions.Item label="邀约单号">
                      <Text strong copyable>
                        {detail.invitationNo}
                      </Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="当前状态">
                      <Tag color={STATUS_COLORS[detail.currentStatus]}>
                        {STAGE_NAMES[detail.currentStage]} ·{' '}
                        {STATUS_NAMES[detail.currentStatus]}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="媒体名称">
                      {detail.mediaName}
                    </Descriptions.Item>
                    <Descriptions.Item label="媒体类别">
                      {detail.mediaCategory || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="记者姓名">
                      {detail.reporterName || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="记者电话">
                      {detail.reporterPhone || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="记者邮箱">
                      {detail.reporterEmail || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="采访日期">
                      {detail.interviewDate
                        ? dayjs(detail.interviewDate).format('YYYY-MM-DD')
                        : '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="采访地点" span={2}>
                      {detail.interviewLocation || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="采访主题" span={2}>
                      {detail.interviewTopic || '-'}
                    </Descriptions.Item>
                  </Descriptions>
                </div>

                <Divider />

                <div className="card-section">
                  <div className="section-title">
                    {STAGE_NAMES[InvitationStage.GUEST_CONFIRMATION]}
                  </div>
                  <Descriptions bordered column={2} size="small">
                    <Descriptions.Item label="嘉宾姓名">
                      {detail.guestName || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="嘉宾职务">
                      {detail.guestTitle || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="嘉宾是否确认">
                      {detail.guestConfirmed ? (
                        <Tag color="success" icon={<CheckOutlined />}>
                          已确认
                        </Tag>
                      ) : (
                        <Tag color="warning" icon={<ClockCircleOutlined />}>
                          待确认
                        </Tag>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="确认日期">
                      {detail.guestConfirmDate
                        ? dayjs(detail.guestConfirmDate).format('YYYY-MM-DD')
                        : '-'}
                    </Descriptions.Item>
                  </Descriptions>
                </div>

                <Divider />

                <div className="card-section">
                  <div className="section-title">
                    {STAGE_NAMES[InvitationStage.INVITATION_REGISTRATION]}
                  </div>
                  <Descriptions bordered column={2} size="small">
                    <Descriptions.Item label="登记日期">
                      {detail.registrationDate
                        ? dayjs(detail.registrationDate).format('YYYY-MM-DD')
                        : '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="处理截止日期">
                      {detail.deadline
                        ? dayjs(detail.deadline).format('YYYY-MM-DD')
                        : '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="登记备注" span={2}>
                      {detail.registrationRemark || '-'}
                    </Descriptions.Item>
                  </Descriptions>
                </div>

                <Divider />

                <div className="card-section">
                  <div className="section-title">台账信息</div>
                  <Descriptions bordered column={2} size="small">
                    <Descriptions.Item label="批次号">
                      {detail.batchNo || (
                        <Text type="secondary">手动创建</Text>
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="来源">
                      {detail.source || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="创建人">
                      {detail.createdBy?.displayName || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="创建时间">
                      {dayjs(detail.createdAt).format('YYYY-MM-DD HH:mm')}
                    </Descriptions.Item>
                  </Descriptions>
                </div>

                <Divider />

                <Row gutter={16}>
                  <Col span={8}>
                    <div className="card-section">
                      <div className="section-title">
                        登记员意见
                        {detail.registrarId && (
                          <Tag
                            color="green"
                            style={{ marginLeft: 8 }}
                          >
                            {ROLE_NAMES.invitation_registrar}
                          </Tag>
                        )}
                      </div>
                      <p
                        style={{
                          padding: 12,
                          background: '#f6ffed',
                          borderRadius: 6,
                          minHeight: 60,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {detail.registrarNote || '暂无意见'}
                      </p>
                    </div>
                  </Col>
                  <Col span={8}>
                    <div className="card-section">
                      <div className="section-title">
                        审核主管意见
                        {detail.supervisorId && (
                          <Tag
                            color="orange"
                            style={{ marginLeft: 8 }}
                          >
                            {ROLE_NAMES.invitation_supervisor}
                          </Tag>
                        )}
                      </div>
                      <p
                        style={{
                          padding: 12,
                          background: '#fff7e6',
                          borderRadius: 6,
                          minHeight: 60,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {detail.supervisorNote || '暂无意见'}
                      </p>
                    </div>
                  </Col>
                  <Col span={8}>
                    <div className="card-section">
                      <div className="section-title">
                        复核负责人意见
                        {detail.reviewerId && (
                          <Tag
                            color="purple"
                            style={{ marginLeft: 8 }}
                          >
                            {ROLE_NAMES.review_leader}
                          </Tag>
                        )}
                      </div>
                      <p
                        style={{
                          padding: 12,
                          background: '#f9f0ff',
                          borderRadius: 6,
                          minHeight: 60,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {detail.reviewerNote || '暂无意见'}
                      </p>
                    </div>
                  </Col>
                </Row>

                <Divider />

                <div className="card-section">
                  <div className="section-title">证据与异常说明</div>
                  <Row gutter={16}>
                    <Col span={12}>
                      <div>
                        <Text strong>证据补齐情况：</Text>
                      </div>
                      <div
                        style={{
                          marginTop: 8,
                          padding: 12,
                          background: '#f0f5ff',
                          borderRadius: 6,
                          minHeight: 80,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {detail.evidenceNote || '暂无证据记录'}
                      </div>
                    </Col>
                    <Col span={12}>
                      <div>
                        <Text strong>异常说明：</Text>
                      </div>
                      <div
                        style={{
                          marginTop: 8,
                          padding: 12,
                          background: '#fff1f0',
                          borderRadius: 6,
                          minHeight: 80,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {detail.exceptionNote || '暂无异常'}
                      </div>
                    </Col>
                  </Row>
                </div>
              </Card>
            ),
          },
          {
            key: 'attachments',
            label: `附件 (${attachments.length})`,
            children: (
              <Card>
                {canUploadAttachment && (
                  <Upload {...uploadProps}>
                    <Button
                      type="primary"
                      icon={<UploadOutlined />}
                      style={{ marginBottom: 16 }}
                    >
                      上传附件
                    </Button>
                  </Upload>
                )}
                {attachments.length === 0 ? (
                  <Empty description="暂无附件" />
                ) : (
                  <List
                    dataSource={attachments}
                    renderItem={(item: any) => (
                      <List.Item
                        key={item.id}
                        actions={[
                          <Tooltip title="下载">
                            <a
                              href={`/api/attachments/${item.id}/download`}
                              target="_blank"
                            >
                              <DownloadOutlined />
                            </a>
                          </Tooltip>,
                          canDeleteAttachment && (
                            <Popconfirm
                              title="删除附件？（终态归档/驳回后不可删除）"
                              onConfirm={() => handleDeleteAttachment(item.id)}
                            >
                              <a>
                                <DeleteOutlined />
                              </a>
                            </Popconfirm>
                          ),
                        ]}
                      >
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              icon={<FileTextOutlined />}
                              style={{ backgroundColor: '#1677ff' }}
                            />
                          }
                          title={
                            <span>
                              {item.originalName}
                              <Tag
                                style={{ marginLeft: 8 }}
                                color={
                                  item.attachmentType === 'evidence'
                                    ? 'red'
                                    : 'blue'
                                }
                              >
                                {ATTACHMENT_TYPE_NAMES[item.attachmentType] ||
                                  '其他'}
                              </Tag>
                              <Tag color="cyan" style={{ marginLeft: 4 }}>
                                {(item.fileSize / 1024).toFixed(1)} KB
                              </Tag>
                            </span>
                          }
                          description={
                            <span>
                              {item.description} ·{' '}
                              {dayjs(item.createdAt).format(
                                'YYYY-MM-DD HH:mm'
                              )}
                            </span>
                          }
                        />
                      </List.Item>
                    )}
                  />
                )}
              </Card>
            ),
          },
          {
            key: 'exceptions',
            label: `异常记录 (${(detail.exceptionReasons || []).length})`,
            children: (
              <Card>
                {(detail.exceptionReasons || []).length === 0 ? (
                  <Empty description="暂无异常记录" />
                ) : (
                  <List
                    dataSource={detail.exceptionReasons || []}
                    renderItem={(item: any) => (
                      <List.Item key={item.id}>
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              icon={
                                item.resolved ? (
                                  <CheckOutlined />
                                ) : (
                                  <ExclamationCircleOutlined />
                                )
                              }
                              style={{
                                backgroundColor: item.resolved
                                  ? '#52c41a'
                                  : '#ff4d4f',
                              }}
                            />
                          }
                          title={
                            <span>
                              <Tag color={item.resolved ? 'green' : 'red'}>
                                {item.resolved ? '已解决' : '未解决'}
                              </Tag>
                              <Tag color="purple">{item.category}</Tag>
                              <Text strong style={{ marginLeft: 8 }}>
                                {item.title}
                              </Text>
                            </span>
                          }
                          description={
                            <div>
                              <p style={{ margin: '4px 0' }}>
                                <Text type="secondary">描述：</Text>
                                {item.description}
                              </p>
                              {item.resolution && (
                                <p style={{ margin: '4px 0' }}>
                                  <Text type="secondary">解决方案：</Text>
                                  {item.resolution}
                                </p>
                              )}
                              <Text type="secondary">
                                创建于 {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm')}
                              </Text>
                            </div>
                          }
                        />
                      </List.Item>
                    )}
                  />
                )}
              </Card>
            ),
          },
          {
            key: 'audit',
            label: '审计轨迹',
            children: (
              <Card>
                <Table
                  size="small"
                  dataSource={auditData}
                  columns={auditColumns}
                  rowKey={(r, i) => `${r.time}-${i}`}
                  pagination={{ pageSize: 10 }}
                />
              </Card>
            ),
          },
          {
            key: 'original',
            label: '线下台账原文',
            children: (
              <Card>
                <Alert
                  type="info"
                  showIcon
                  message="原始导入数据"
                  description="以下为该邀约单从线下台账导入的原始数据，用于追溯差异比对"
                  style={{ marginBottom: 16 }}
                />
                <pre
                  style={{
                    background: '#f5f5f5',
                    padding: 16,
                    borderRadius: 6,
                    maxHeight: 400,
                    overflow: 'auto',
                  }}
                >
                  {detail.originalData || '该单据为手动创建，无原始导入数据'}
                </pre>
              </Card>
            ),
          },
        ]}
      />

      <Modal
        title="编辑邀约单"
        open={editMode}
        onCancel={() => setEditMode(false)}
        footer={null}
        width={720}
        destroyOnClose
      >
        <Form
          form={editForm}
          layout="vertical"
          onFinish={handleEditSubmit}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item label="媒体名称" name="mediaName">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="媒体类别" name="mediaCategory">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="记者姓名" name="reporterName">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="记者电话" name="reporterPhone">
                <Input />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="记者邮箱" name="reporterEmail">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="采访日期" name="interviewDate">
                <Input placeholder="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="采访地点" name="interviewLocation">
                <Input />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="采访主题" name="interviewTopic">
                <TextArea rows={3} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="嘉宾姓名" name="guestName">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="嘉宾职务" name="guestTitle">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="嘉宾确认日期" name="guestConfirmDate">
                <Input placeholder="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="嘉宾是否确认" name="guestConfirmed" valuePropName="checked">
                <Select>
                  <Option value={true}>已确认</Option>
                  <Option value={false}>待确认</Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="登记员备注" name="registrarNote">
                <TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setEditMode(false)}>取消</Button>
              <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
                保存修改
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={processModal.title}
        open={processModal.open}
        onCancel={() => {
          setProcessModal({ open: false });
          processForm.resetFields();
        }}
        onOk={() => {
          const action = processModal.action;
          if (action === 'submit') {
            handleSubmit();
          } else if (processModal.api === 'review') {
            handleReview(action as 'archive' | 'reject' | 'return');
          } else {
            handleProcess(action || '');
          }
        }}
        okText="确认"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={processForm} layout="vertical">
          <Form.Item label="备注说明" name="remark">
            <TextArea
              rows={4}
              placeholder="请填写办理说明（选填）"
              maxLength={500}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="更新证据与异常说明"
        open={evidenceModal}
        onCancel={() => {
          setEvidenceModal(false);
          evidenceForm.resetFields();
        }}
        onOk={handleEvidenceSubmit}
        okText="保存"
        width={640}
        destroyOnClose
      >
        <Form form={evidenceForm} layout="vertical">
          <Form.Item
            label="证据补齐说明"
            name="evidenceNote"
            extra="请详细描述已收集的证据材料，如：采访录音、照片、签署文件等"
          >
            <TextArea rows={4} placeholder="请输入证据说明" />
          </Form.Item>
          <Form.Item
            label="异常说明"
            name="exceptionNote"
            extra="若存在异常情况，请在此说明异常原因及处理建议"
          >
            <TextArea rows={4} placeholder="请输入异常说明（选填）" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default InvitationDetail;
