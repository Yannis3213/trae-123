import { useState, useEffect, useMemo } from 'react';
import {
  Card,
  Tag,
  Row,
  Col,
  Space,
  Button,
  Timeline,
  Form,
  DatePicker,
  Input,
  Checkbox,
  InputNumber,
  Tabs,
  Table,
  Modal,
  message,
  Divider,
  Tooltip,
  Descriptions,
  Alert,
  List,
  Empty,
  Result,
  Statistic,
  Badge,
  Upload,
  Popconfirm
} from 'antd';
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SyncOutlined,
  StepForwardOutlined,
  WarningOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  AlertOutlined,
  SaveOutlined,
  RollbackOutlined,
  CheckSquareOutlined,
  UploadOutlined,
  DeleteOutlined,
  PaperClipOutlined
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import {
  getLeaseDetail,
  getLeaseTraces,
  advanceStage,
  approveLease,
  rejectLease,
  syncLease,
  uploadAttachment,
  deleteAttachment
} from '@/api/lease';
import { useAuthStore } from '@/store/authStore';
import {
  LeaseApplication,
  LeaseStatus,
  ProcessStage,
  UserRole,
  ProcessTrace,
  Attachment,
  ExceptionType
} from '@/types';
import {
  formatDate,
  formatFileSize,
  statusColorMap,
  stageColorMap,
  roleColorMap,
  maskIdCard,
  maskPhone,
  exceptionTypeTextMap,
  exceptionTypeColorMap
} from '@/utils/format';

const { TextArea } = Input;

const facilityOptions = [
  { label: '空调', value: 'AC' },
  { label: '热水器', value: 'HEATER' },
  { label: '洗衣机', value: 'WASHER' },
  { label: '冰箱', value: 'FRIDGE' },
  { label: '床', value: 'BED' },
  { label: '衣柜', value: 'WARDROBE' },
  { label: '餐桌椅', value: 'TABLE' },
  { label: '门锁', value: 'DOOR_LOCK' }
];

const stageOrder = [ProcessStage.TENANT_SIGNING, ProcessStage.ROOM_STATUS_CONFIRM, ProcessStage.CHECKIN_HANDOVER];

const nextStageMap: Record<ProcessStage, ProcessStage | null> = {
  [ProcessStage.TENANT_SIGNING]: ProcessStage.ROOM_STATUS_CONFIRM,
  [ProcessStage.ROOM_STATUS_CONFIRM]: ProcessStage.CHECKIN_HANDOVER,
  [ProcessStage.CHECKIN_HANDOVER]: null
};

const LeaseDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { userInfo } = useAuthStore();

  const [detail, setDetail] = useState<LeaseApplication | null>(null);
  const [loading, setLoading] = useState(false);
  const [traces, setTraces] = useState<ProcessTrace[]>([]);
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [rejectForm] = Form.useForm();
  const [rejectLoading, setRejectLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [signForm] = Form.useForm();
  const [roomForm] = Form.useForm();
  const [handoverForm] = Form.useForm();

  const role = userInfo?.role;
  const isRentalClerk = role === UserRole.RENTAL_CLERK;
  const isMaintenance = role === UserRole.MAINTENANCE_COORDINATOR;
  const isManager = role === UserRole.STORE_MANAGER;
  const isAdmin = role === UserRole.ADMIN;

  const fetchDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [detailRes, tracesRes] = await Promise.all([getLeaseDetail(id), getLeaseTraces(id)]);
      const d = detailRes.data;
      setDetail(d);
      const sortedTraces = [...(tracesRes.data || [])].sort(
        (a, b) => dayjs(b.createdAt).valueOf() - dayjs(a.createdAt).valueOf()
      );
      setTraces(sortedTraces);
      signForm.setFieldsValue({
        signDate: dayjs(),
        signRemark: '租客签约完成'
      });
      roomForm.setFieldsValue({
        facilitiesChecked: ['AC', 'HEATER', 'BED'],
        waterMeterReading: 120,
        electricMeterReading: 2480,
        checkRemark: '房间设施正常'
      });
      handoverForm.setFieldsValue({
        keysHanded: true,
        accessCardCount: 2,
        tenantSigned: true,
        handoverRemark: '已完成入住交接'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  const getStageFormStatus = (stage: ProcessStage) => {
    if (!detail) return 'disabled';
    const currentIdx = stageOrder.indexOf(detail.currentStage);
    const targetIdx = stageOrder.indexOf(stage);
    if (targetIdx < currentIdx) return 'completed';
    if (targetIdx === currentIdx) return 'active';
    return 'disabled';
  };

  const canAdvanceStage = useMemo(() => {
    if (!detail) return false;
    if (detail.status !== LeaseStatus.PENDING) return false;
    if (isAdmin || isManager) return true;
    if (isRentalClerk && detail.currentStage === ProcessStage.TENANT_SIGNING) return true;
    if (isMaintenance && detail.currentStage === ProcessStage.ROOM_STATUS_CONFIRM) return true;
    return false;
  }, [detail, isRentalClerk, isMaintenance, isManager, isAdmin]);

  const canApprove = useMemo(() => {
    if (!detail) return false;
    return (
      (isManager || isAdmin) &&
      detail.status === LeaseStatus.PENDING &&
      detail.currentStage === ProcessStage.CHECKIN_HANDOVER &&
      !detail.hasMissingDocs
    );
  }, [detail, isManager, isAdmin]);

  const canReject = useMemo(() => {
    if (!detail) return false;
    return (isManager || isAdmin) && detail.status === LeaseStatus.PENDING;
  }, [detail, isManager, isAdmin]);

  const canSync = useMemo(() => {
    if (!detail) return false;
    return (isManager || isAdmin) && detail.status === LeaseStatus.APPROVED;
  }, [detail, isManager, isAdmin]);

  const canUploadAttachment = useMemo(() => {
    if (!detail) return false;
    if (detail.status === LeaseStatus.SYNCED) return false;
    return isRentalClerk || isMaintenance || isManager || isAdmin;
  }, [detail, isRentalClerk, isMaintenance, isManager, isAdmin]);

  const canDeleteAttachment = useMemo(() => {
    if (!detail) return false;
    if (detail.status === LeaseStatus.SYNCED) return false;
    return isManager || isAdmin;
  }, [detail, isManager, isAdmin]);

  const uploadDisabledTip = useMemo(() => {
    if (!detail) return '';
    if (detail.status === LeaseStatus.SYNCED) return '已同步归档的租约不能上传附件';
    if (!canUploadAttachment) return '当前角色无权上传附件';
    return '';
  }, [detail, canUploadAttachment]);

  const deleteDisabledTip = useMemo(() => {
    if (!detail) return '';
    if (detail.status === LeaseStatus.SYNCED) return '已同步归档的租约不能删除附件';
    if (!canDeleteAttachment) return '当前角色无权删除附件，仅门店经理和系统管理员可删除';
    return '';
  }, [detail, canDeleteAttachment]);

  const handleAdvanceStage = async () => {
    if (!detail || !id) return;
    const nextStage = nextStageMap[detail.currentStage];
    if (!nextStage) {
      message.warning('已是最后阶段，无需推进');
      return;
    }
    try {
      let stageData: Record<string, any> = {};
      if (detail.currentStage === ProcessStage.TENANT_SIGNING) {
        stageData = await signForm.validateFields();
        stageData.signDate = stageData.signDate?.format('YYYY-MM-DD');
      } else if (detail.currentStage === ProcessStage.ROOM_STATUS_CONFIRM) {
        stageData = await roomForm.validateFields();
      } else if (detail.currentStage === ProcessStage.CHECKIN_HANDOVER) {
        stageData = await handoverForm.validateFields();
      }
      setActionLoading('advance');
      await advanceStage(id, {
        leaseId: id,
        stage: nextStage,
        data: stageData,
        remark: stageData[`${detail.currentStage}Remark`] || '',
        version: detail.version,
      });
      message.success(`已推进至【${nextStage}】阶段`);
      fetchDetail();
    } catch {
      fetchDetail();
    } finally {
      setActionLoading(null);
    }
  };

  const handleApprove = async () => {
    if (!id || !detail) return;
    try {
      setActionLoading('approve');
      await approveLease(id, { remark: '门店经理审核通过', version: detail.version });
      message.success('审核通过成功，状态变更为【审核通过】');
      fetchDetail();
    } catch {
      fetchDetail();
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    if (!id || !detail) return;
    try {
      const values = await rejectForm.validateFields();
      setRejectLoading(true);
      const missingDocList = values.missingDocList?.length > 0 ? values.missingDocList : undefined;
      await rejectLease(id, {
        rejectionReason: values.rejectionReason,
        missingDocList,
        remark: values.remark || '',
        version: detail.version,
      });
      message.success('退回补正成功，请等待租务专员补充材料');
      setRejectModalVisible(false);
      rejectForm.resetFields();
      fetchDetail();
    } catch {
      fetchDetail();
    } finally {
      setRejectLoading(false);
    }
  };

  const handleSync = async () => {
    if (!id || !detail) return;
    try {
      setActionLoading('sync');
      await syncLease(id, { remark: '已同步归档', version: detail.version });
      message.success('已同步归档');
      fetchDetail();
    } catch {
      fetchDetail();
    } finally {
      setActionLoading(null);
    }
  };

  const timelineItems = [
    {
      color: detail && stageOrder.indexOf(detail.currentStage) >= 0 ? 'green' : 'gray',
      dot:
        detail?.currentStage === ProcessStage.TENANT_SIGNING ? (
          <ClockCircleOutlined style={{ fontSize: 16, color: '#1677ff' }} />
        ) : undefined,
      children: (
        <div>
          <b>租客签约（入口数据）</b>
          <div style={{ fontSize: 12, color: '#888' }}>
            租务专员：录入租客信息、签约资料
          </div>
        </div>
      )
    },
    {
      color: detail && stageOrder.indexOf(detail.currentStage) >= 1 ? 'green' : 'gray',
      dot:
        detail?.currentStage === ProcessStage.ROOM_STATUS_CONFIRM ? (
          <ClockCircleOutlined style={{ fontSize: 16, color: '#1677ff' }} />
        ) : undefined,
      children: (
        <div>
          <b>房态确认（过程核对）</b>
          <div style={{ fontSize: 12, color: '#888' }}>
            维修协调员：检查设施、抄录水电表、确认空房
          </div>
        </div>
      )
    },
    {
      color: detail && stageOrder.indexOf(detail.currentStage) >= 2 ? 'green' : 'gray',
      dot:
        detail?.currentStage === ProcessStage.CHECKIN_HANDOVER ? (
          <ClockCircleOutlined style={{ fontSize: 16, color: '#1677ff' }} />
        ) : undefined,
      children: (
        <div>
          <b>入住交接（最终证据）</b>
          <div style={{ fontSize: 12, color: '#888' }}>
            门店经理：钥匙门禁交接、租客签字确认
          </div>
        </div>
      )
    }
  ];

  const traceColumns: ColumnsType<ProcessTrace> = [
    {
      title: '操作时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      fixed: 'left',
      render: (v) => formatDate(v)
    },
    { title: '操作人', dataIndex: 'operatorName', key: 'operatorName', width: 100 },
    {
      title: '角色',
      dataIndex: 'operatorRole',
      key: 'operatorRole',
      width: 110,
      render: (v: UserRole) => (v ? <Tag color={roleColorMap[v] || 'default'}>{v}</Tag> : '-')
    },
    { title: '动作', dataIndex: 'action', key: 'action', width: 160 },
    {
      title: '状态变更',
      key: 'statusChange',
      width: 180,
      render: (_, r) => (
        <Space>
          <Tag>{r.fromStatus}</Tag>
          <span style={{ color: '#888' }}>→</span>
          <Tag color="blue">{r.toStatus}</Tag>
        </Space>
      )
    },
    {
      title: '所属阶段',
      dataIndex: 'stage',
      key: 'stage',
      width: 110,
      render: (v: ProcessStage) => (v ? <Tag color={stageColorMap[v] || 'default'}>{v}</Tag> : '-')
    },
    { title: '备注', dataIndex: 'remark', key: 'remark', ellipsis: true },
    {
      title: '异常类型',
      dataIndex: 'exceptionType',
      key: 'exceptionType',
      width: 110,
      render: (v) =>
        v ? (
          <Tag color={exceptionTypeColorMap[v as ExceptionType] || 'red'}>
            {exceptionTypeTextMap[v as ExceptionType] || v}
          </Tag>
        ) : (
          <Tag>正常</Tag>
        )
    },
    {
      title: '失败原因',
      dataIndex: 'failureReason',
      key: 'failureReason',
      width: 240,
      render: (v) => (v ? <span style={{ color: '#cf1322' }}>{v}</span> : '-')
    }
  ];

  const [uploading, setUploading] = useState(false);

  const handleUploadAttachment = async (file: File) => {
    if (!id) return false;
    const ALLOWED_TYPES = [
      'application/pdf', 'image/jpeg', 'image/png', 'image/jpg', 'image/webp',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
    ];
    if (!ALLOWED_TYPES.includes(file.type)) {
      message.error(`不支持的文件类型: ${file.type}`);
      return Upload.LIST_IGNORE;
    }
    if (file.size > 20 * 1024 * 1024) {
      message.error(`文件大小不能超过20MB: ${file.name}`);
      return Upload.LIST_IGNORE;
    }
    if (uploadDisabledTip) {
      message.warning(uploadDisabledTip);
      return Upload.LIST_IGNORE;
    }
    try {
      setUploading(true);
      await uploadAttachment({
        leaseApplicationId: id,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
      });
      message.success('附件上传成功');
      fetchDetail();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || '附件上传失败';
      const errType = err?.response?.data?.exceptionType;
      if (errType === ExceptionType.PERMISSION) {
        message.error(`权限不足: ${errMsg}`);
      } else if (errType === ExceptionType.STATUS) {
        message.error(`状态异常: ${errMsg}`);
      } else {
        message.error(errMsg);
      }
      fetchDetail();
    } finally {
      setUploading(false);
    }
    return false;
  };

  const handleDeleteAttachment = async (attachmentId: string, fileName: string) => {
    if (deleteDisabledTip) {
      message.warning(deleteDisabledTip);
      return;
    }
    try {
      await deleteAttachment(attachmentId);
      message.success(`附件【${fileName}】已删除`);
      fetchDetail();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message || '附件删除失败';
      const errType = err?.response?.data?.exceptionType;
      if (errType === ExceptionType.PERMISSION) {
        message.error(`权限不足: ${errMsg}`);
      } else if (errType === ExceptionType.STATUS) {
        message.error(`状态异常: ${errMsg}`);
      } else {
        message.error(errMsg);
      }
      fetchDetail();
    }
  };

  const attachmentColumns: ColumnsType<Attachment> = [
    {
      title: '文件名',
      dataIndex: 'fileName',
      key: 'fileName',
      ellipsis: true,
      render: (v) => (
        <Space>
          <PaperClipOutlined />
          {v}
        </Space>
      ),
    },
    { title: '类型', dataIndex: 'fileType', key: 'fileType', width: 140 },
    {
      title: '大小',
      dataIndex: 'fileSize',
      key: 'fileSize',
      width: 100,
      render: (v) => formatFileSize(v)
    },
    { title: '上传人', dataIndex: 'uploadedBy', key: 'uploadedBy', width: 100 },
    {
      title: '上传时间',
      dataIndex: 'uploadedAt',
      key: 'uploadedAt',
      width: 170,
      render: (v) => formatDate(v)
    },
    {
      title: '操作',
      key: 'action',
      width: 80,
      render: (_, record) =>
        canDeleteAttachment ? (
          <Popconfirm
            title="确定删除此附件？"
            description="删除后将写入处理轨迹，操作可追溯"
            onConfirm={() => handleDeleteAttachment(record.id, record.fileName)}
          >
            <Button type="link" danger size="small" icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        ) : deleteDisabledTip ? (
          <Tooltip title={deleteDisabledTip}>
            <Button type="link" size="small" disabled icon={<DeleteOutlined />}>
              删除
            </Button>
          </Tooltip>
        ) : null,
    },
  ];

  const failedTraces = traces.filter((t) => t.exceptionType || t.failureReason);

  return (
    <div style={{ paddingBottom: 80 }}>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/lease-applications')}>
          返回列表
        </Button>
        <span style={{ color: '#888' }}>|</span>
        <Space>
          <Statistic
            title={null}
            valueStyle={{ fontSize: 16 }}
            prefix={<FileTextOutlined />}
            value={detail?.leaseNo || '-'}
          />
          {detail?.status && <Tag color={statusColorMap[detail.status]}>{detail.status}</Tag>}
          {detail?.currentStage && (
            <Tag color={stageColorMap[detail.currentStage]}>{detail.currentStage}</Tag>
          )}
          {detail?.isOverdue && (
            <Tag icon={<WarningOutlined />} color="red">
              超期 {detail.overdueHours}h
            </Tag>
          )}
          {detail?.hasMissingDocs && (
            <Tooltip title={`缺失材料：${detail.missingDocList}`}>
              <Tag icon={<AlertOutlined />} color="orange">
                缺材料
              </Tag>
            </Tooltip>
          )}
        </Space>
      </Space>

      {detail?.rejectionReason && (
        <Alert
          showIcon
          type="warning"
          style={{ marginBottom: 16 }}
          message={`已被退回：${detail.rejectionReason}`}
          description={
            detail.hasMissingDocs ? `需补充材料：${detail.missingDocList}` : undefined
          }
        />
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr 1fr', gap: 16 }}>
        <Space direction="vertical" style={{ width: '100%' }} size={16}>
          <Card title="基本信息" size="small" loading={loading}>
            <Descriptions size="small" column={1} bordered>
              <Descriptions.Item label="租约号">{detail?.leaseNo}</Descriptions.Item>
              <Descriptions.Item label="租客">{detail?.tenantName}</Descriptions.Item>
              <Descriptions.Item label="身份证号">
                {maskIdCard(detail?.idCardNo)}
              </Descriptions.Item>
              <Descriptions.Item label="手机号">{maskPhone(detail?.phone)}</Descriptions.Item>
              <Descriptions.Item label="房号">{detail?.roomNo}</Descriptions.Item>
              <Descriptions.Item label="户型">{detail?.roomType}</Descriptions.Item>
              <Descriptions.Item label="月租金">
                ¥{detail?.monthlyRent?.toLocaleString()}
              </Descriptions.Item>
              <Descriptions.Item label="租期">{detail?.leaseMonths} 个月</Descriptions.Item>
              <Descriptions.Item label="起租日">
                {formatDate(detail?.startDate, 'YYYY-MM-DD')}
              </Descriptions.Item>
              <Descriptions.Item label="到期日">
                {formatDate(detail?.endDate, 'YYYY-MM-DD')}
              </Descriptions.Item>
              <Descriptions.Item label="创建人">
                {detail?.createdBy?.realName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="当前处理人">
                {detail?.assignedTo?.realName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="复核人">
                {detail?.reviewedBy?.realName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="版本号">v{detail?.version || 1}</Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title="流程进度（三环节联动）" size="small">
            <Timeline mode="left" items={timelineItems} />
            <Divider style={{ margin: '12px 0' }} />
            <Row gutter={8}>
              <Col span={8}>
                <Tag color="green">状态</Tag>
              </Col>
              <Col span={16}>
                <Tag color={detail?.status ? statusColorMap[detail.status] : 'default'}>
                  {detail?.status || '-'}
                </Tag>
              </Col>
            </Row>
          </Card>
        </Space>

        <Card title="三环节处理表单（按角色和阶段激活）" size="small" loading={loading}>
          <Space direction="vertical" style={{ width: '100%' }} size={24}>
            {/* 租客签约表单 */}
            <div
              style={{
                opacity: getStageFormStatus(ProcessStage.TENANT_SIGNING) === 'disabled' ? 0.45 : 1,
                padding: 16,
                border:
                  getStageFormStatus(ProcessStage.TENANT_SIGNING) === 'active'
                    ? '2px dashed #1677ff'
                    : '1px solid #e5e7eb',
                borderRadius: 8,
                background:
                  getStageFormStatus(ProcessStage.TENANT_SIGNING) === 'completed'
                    ? '#f6ffed'
                    : '#fff'
              }}
            >
              <Space align="center" style={{ marginBottom: 12 }}>
                {getStageFormStatus(ProcessStage.TENANT_SIGNING) === 'completed' && (
                  <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18 }} />
                )}
                {getStageFormStatus(ProcessStage.TENANT_SIGNING) === 'active' && (
                  <Tag color="blue">处理中</Tag>
                )}
                <b style={{ fontSize: 15 }}>① 租客签约（入口数据 · 租务专员录入）</b>
              </Space>
              <Form
                form={signForm}
                layout="vertical"
                disabled={getStageFormStatus(ProcessStage.TENANT_SIGNING) !== 'active'}
              >
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item label="签约日期" name="signDate">
                      <DatePicker style={{ width: '100%' }} />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="签约备注" name="signRemark">
                      <Input placeholder="签约备注说明" />
                    </Form.Item>
                  </Col>
                </Row>
              </Form>
              {getStageFormStatus(ProcessStage.TENANT_SIGNING) === 'completed' && (
                <Tag color="green" icon={<CheckCircleOutlined />}>
                  已完成 · 由租务专员录入
                </Tag>
              )}
            </div>

            {/* 房态确认表单 */}
            <div
              style={{
                opacity: getStageFormStatus(ProcessStage.ROOM_STATUS_CONFIRM) === 'disabled' ? 0.45 : 1,
                padding: 16,
                border:
                  getStageFormStatus(ProcessStage.ROOM_STATUS_CONFIRM) === 'active'
                    ? '2px dashed #1677ff'
                    : '1px solid #e5e7eb',
                borderRadius: 8,
                background:
                  getStageFormStatus(ProcessStage.ROOM_STATUS_CONFIRM) === 'completed'
                    ? '#f6ffed'
                    : '#fff'
              }}
            >
              <Space align="center" style={{ marginBottom: 12 }}>
                {getStageFormStatus(ProcessStage.ROOM_STATUS_CONFIRM) === 'completed' && (
                  <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18 }} />
                )}
                {getStageFormStatus(ProcessStage.ROOM_STATUS_CONFIRM) === 'active' && (
                  <Tag color="blue">处理中</Tag>
                )}
                <b style={{ fontSize: 15 }}>② 房态确认（过程核对 · 维修协调员负责）</b>
              </Space>
              <Form
                form={roomForm}
                layout="vertical"
                disabled={getStageFormStatus(ProcessStage.ROOM_STATUS_CONFIRM) !== 'active'}
              >
                <Form.Item label="设施检查（多选）" name="facilitiesChecked">
                  <Checkbox.Group options={facilityOptions} />
                </Form.Item>
                <Row gutter={16}>
                  <Col span={8}>
                    <Form.Item label="水表读数" name="waterMeterReading">
                      <InputNumber style={{ width: '100%' }} min={0} />
                    </Form.Item>
                  </Col>
                  <Col span={8}>
                    <Form.Item label="电表读数" name="electricMeterReading">
                      <InputNumber style={{ width: '100%' }} min={0} />
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item label="检查备注" name="checkRemark">
                  <TextArea rows={2} placeholder="房态检查备注" />
                </Form.Item>
              </Form>
              {getStageFormStatus(ProcessStage.ROOM_STATUS_CONFIRM) === 'completed' && (
                <Tag color="green" icon={<CheckCircleOutlined />}>
                  已完成 · 由维修协调员确认
                </Tag>
              )}
            </div>

            {/* 入住交接表单 */}
            <div
              style={{
                opacity: getStageFormStatus(ProcessStage.CHECKIN_HANDOVER) === 'disabled' ? 0.45 : 1,
                padding: 16,
                border:
                  getStageFormStatus(ProcessStage.CHECKIN_HANDOVER) === 'active'
                    ? '2px dashed #1677ff'
                    : '1px solid #e5e7eb',
                borderRadius: 8,
                background:
                  getStageFormStatus(ProcessStage.CHECKIN_HANDOVER) === 'completed'
                    ? '#f6ffed'
                    : '#fff'
              }}
            >
              <Space align="center" style={{ marginBottom: 12 }}>
                {getStageFormStatus(ProcessStage.CHECKIN_HANDOVER) === 'completed' && (
                  <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18 }} />
                )}
                {getStageFormStatus(ProcessStage.CHECKIN_HANDOVER) === 'active' && (
                  <Tag color="blue">处理中</Tag>
                )}
                <b style={{ fontSize: 15 }}>③ 入住交接（最终证据 · 门店经理复核）</b>
              </Space>
              <Form
                form={handoverForm}
                layout="vertical"
                disabled={getStageFormStatus(ProcessStage.CHECKIN_HANDOVER) !== 'active'}
              >
                <Row gutter={16}>
                  <Col span={12}>
                    <Form.Item
                      label="钥匙交接"
                      name="keysHanded"
                      valuePropName="checked"
                      rules={[{ required: true, message: '请确认钥匙交接' }]}
                    >
                      <Checkbox>钥匙已交接</Checkbox>
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item
                      label="门禁卡数量"
                      name="accessCardCount"
                      rules={[{ required: true, message: '请填写门禁卡数量' }]}
                    >
                      <InputNumber style={{ width: '100%' }} min={0} />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item
                      label="租客签字确认"
                      name="tenantSigned"
                      valuePropName="checked"
                      rules={[{ required: true, message: '请确认租客已签字' }]}
                    >
                      <Checkbox>租客已签字确认入住交接</Checkbox>
                    </Form.Item>
                  </Col>
                </Row>
                <Form.Item label="交接备注" name="handoverRemark">
                  <TextArea rows={2} placeholder="入住交接备注" />
                </Form.Item>
              </Form>
            </div>
          </Space>
        </Card>

        <Space direction="vertical" style={{ width: '100%' }} size={16}>
          <Card title="操作面板（按权限显示）" size="small" loading={loading}>
            <Space direction="vertical" style={{ width: '100%' }}>
              {canAdvanceStage && nextStageMap[detail?.currentStage as ProcessStage] && (
                <Button
                  block
                  type="primary"
                  size="large"
                  icon={<StepForwardOutlined />}
                  loading={actionLoading === 'advance'}
                  onClick={handleAdvanceStage}
                >
                  推进至【{nextStageMap[detail?.currentStage as ProcessStage]}】阶段
                </Button>
              )}
              {canApprove && (
                <Button
                  block
                  type="primary"
                  size="large"
                  icon={<CheckSquareOutlined />}
                  loading={actionLoading === 'approve'}
                  onClick={handleApprove}
                >
                  门店经理审核通过（待审核→审核通过）
                </Button>
              )}
              {canReject && (
                <Button
                  block
                  danger
                  size="large"
                  icon={<RollbackOutlined />}
                  onClick={() => setRejectModalVisible(true)}
                >
                  退回补正（写明原因与缺失材料）
                </Button>
              )}
              {canSync && (
                <Button
                  block
                  type="primary"
                  size="large"
                  style={{ background: '#52c41a', borderColor: '#52c41a' }}
                  icon={<SyncOutlined />}
                  loading={actionLoading === 'sync'}
                  onClick={handleSync}
                >
                  同步归档（审核通过→已同步）
                </Button>
              )}
              {!canAdvanceStage && !canApprove && !canReject && !canSync && (
                <Result status="info" title="当前无可用操作" subTitle="请确认角色权限与租约状态" />
              )}
              <Divider style={{ margin: '8px 0' }} />
              <Alert
                showIcon
                type="info"
                message="操作记录全程入库可追溯"
                description="任何操作（推进/审核/退回/同步）都会写入处理轨迹，包含：操作人、角色、时间、前后状态、异常类型与失败原因。"
              />
            </Space>
          </Card>

          <Card title="统计口径" size="small">
            <Row gutter={[8, 8]}>
              <Col span={12}>
                <Statistic
                  title="创建时间"
                  value={formatDate(detail?.createdAt, 'MM-DD HH:mm')}
                  valueStyle={{ fontSize: 14 }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="版本号"
                  value={`v${detail?.version || 1}`}
                  valueStyle={{ fontSize: 14 }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="超期时长"
                  value={detail?.isOverdue ? `${detail.overdueHours}h` : '正常'}
                  valueStyle={{
                    fontSize: 14,
                    color: detail?.isOverdue ? '#ff4d4f' : '#52c41a'
                  }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="缺失材料"
                  value={detail?.hasMissingDocs ? '有' : '无'}
                  valueStyle={{
                    fontSize: 14,
                    color: detail?.hasMissingDocs ? '#fa8c16' : '#52c41a'
                  }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="附件数量"
                  value={detail?.attachments?.length || 0}
                  suffix="个"
                  valueStyle={{ fontSize: 14 }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="处理轨迹"
                  value={traces.length}
                  suffix="条"
                  valueStyle={{ fontSize: 14 }}
                />
              </Col>
            </Row>
          </Card>
        </Space>
      </div>

      <Card style={{ marginTop: 16 }}>
        <Tabs
          items={[
            {
              key: 'traces',
              label: (
                <Space>
                  <FileTextOutlined /> 处理轨迹（{traces.length}条，按时间倒序）
                </Space>
              ),
              children: (
                <Table
                  rowKey="id"
                  columns={traceColumns}
                  dataSource={traces}
                  scroll={{ x: 1400 }}
                  bordered
                  size="small"
                  pagination={{ pageSize: 10, showSizeChanger: true }}
                />
              )
            },
            {
              key: 'attachments',
              label: (
                <Space>
                  <PaperClipOutlined /> 附件列表（{detail?.attachments?.length || 0}个）
                </Space>
              ),
              children: (
                <div>
                  {canUploadAttachment ? (
                    <div style={{ marginBottom: 16 }}>
                      <Upload
                        beforeUpload={handleUploadAttachment}
                        showUploadList={false}
                        multiple
                        maxCount={5}
                      >
                        <Button icon={<UploadOutlined />} loading={uploading} type="primary" ghost>
                          上传附件（最多5个，单个不超过20MB）
                        </Button>
                      </Upload>
                      <span style={{ marginLeft: 12, color: '#888', fontSize: 12 }}>
                        支持 PDF、Word、Excel、图片、文本文件
                      </span>
                    </div>
                  ) : uploadDisabledTip ? (
                    <div style={{ marginBottom: 16 }}>
                      <Tooltip title={uploadDisabledTip}>
                        <Button icon={<UploadOutlined />} disabled type="primary" ghost>
                          上传附件
                        </Button>
                      </Tooltip>
                      <span style={{ marginLeft: 12, color: '#888', fontSize: 12 }}>
                        {uploadDisabledTip}
                      </span>
                    </div>
                  ) : null}
                  <Table
                    rowKey="id"
                    columns={attachmentColumns}
                    dataSource={detail?.attachments || []}
                    bordered
                    size="small"
                    pagination={false}
                  />
                  {detail?.status === LeaseStatus.SYNCED && (
                    <Alert
                      showIcon
                      type="info"
                      message="已同步归档的租约不能再上传或删除附件"
                      style={{ marginTop: 12 }}
                    />
                  )}
                </div>
              )
            },
            {
              key: 'exceptions',
              label: (
                <Space>
                  <AlertOutlined />
                  异常记录
                  {failedTraces.length > 0 && <Badge count={failedTraces.length} />}
                </Space>
              ),
              children:
                failedTraces.length === 0 ? (
                  <Empty description="暂无异常记录" />
                ) : (
                  <List
                    bordered
                    dataSource={failedTraces}
                    renderItem={(t) => (
                      <List.Item style={{ padding: 12 }}>
                        <Row gutter={16} style={{ width: '100%' }} align="middle">
                          <Col span={3}>
                            <Tag color="red">失败</Tag>
                          </Col>
                          <Col span={4}>{formatDate(t.createdAt, 'MM-DD HH:mm')}</Col>
                          <Col span={2}>
                            <Tag color={roleColorMap[t.operatorRole]}>{t.operatorName}</Tag>
                          </Col>
                          <Col span={3}>
                            <Tag color={t.exceptionType ? exceptionTypeColorMap[t.exceptionType as ExceptionType] || 'red' : 'default'}>
                              {t.exceptionType
                                ? exceptionTypeTextMap[t.exceptionType as ExceptionType]
                                : '处理异常'}
                            </Tag>
                          </Col>
                          <Col span={12} style={{ color: '#cf1322', fontSize: 13 }}>
                            {t.failureReason || t.action + ' 失败'}
                          </Col>
                        </Row>
                      </List.Item>
                    )}
                  />
                )
            }
          ]}
        />
      </Card>

      {/* 底部固定操作栏 */}
      <div
        style={{
          position: 'fixed',
          left: 232,
          right: 0,
          bottom: 0,
          background: '#fff',
          padding: '12px 24px',
          boxShadow: '0 -2px 8px rgba(0,0,0,0.08)',
          zIndex: 100,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <Space>
          <Tag color="geekblue">版本 v{detail?.version || 1}（乐观锁防覆盖写入）</Tag>
          <span style={{ color: '#888', fontSize: 13 }}>
            门店：{detail?.createdBy?.storeName || userInfo?.storeName || '-'}
          </span>
          {detail?.isOverdue && (
            <Tag color="red">
              <ClockCircleOutlined /> 已超期 {detail.overdueHours} 小时未处理
            </Tag>
          )}
          {detail?.hasMissingDocs && (
            <Tag color="orange">需补充材料：{detail.missingDocList}</Tag>
          )}
        </Space>
        <Space>
          {canAdvanceStage && nextStageMap[detail?.currentStage as ProcessStage] && (
            <Button
              type="primary"
              icon={<StepForwardOutlined />}
              loading={actionLoading === 'advance'}
              onClick={handleAdvanceStage}
            >
              推进阶段
            </Button>
          )}
          {canApprove && (
            <Button
              type="primary"
              icon={<CheckSquareOutlined />}
              loading={actionLoading === 'approve'}
              onClick={handleApprove}
            >
              审核通过
            </Button>
          )}
          {canSync && (
            <Button
              type="primary"
              icon={<SyncOutlined />}
              loading={actionLoading === 'sync'}
              style={{ background: '#52c41a', borderColor: '#52c41a' }}
              onClick={handleSync}
            >
              同步归档
            </Button>
          )}
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/lease-applications')}>
            返回列表
          </Button>
        </Space>
      </div>

      {/* 退回补正 Modal */}
      <Modal
        title="退回补正 - 请写明原因与缺失材料"
        open={rejectModalVisible}
        onCancel={() => setRejectModalVisible(false)}
        onOk={handleReject}
        confirmLoading={rejectLoading}
        okText="确认退回"
        cancelText="取消"
        width={560}
      >
        <Alert
          showIcon
          type="warning"
          style={{ marginBottom: 16 }}
          message="退回后租约状态仍为【待审核】，但会标记原因和缺失材料，历史追溯可见"
        />
        <Form form={rejectForm} layout="vertical">
          <Form.Item
            label="退回原因"
            name="rejectionReason"
            rules={[{ required: true, message: '请填写退回原因' }]}
          >
            <TextArea rows={3} placeholder="请详细描述退回原因" />
          </Form.Item>
          <Form.Item label="缺失材料（可多选）" name="missingDocList">
            <Checkbox.Group
              style={{ width: '100%' }}
              options={[
                { label: '身份证复印件', value: '身份证复印件' },
                { label: '收入证明', value: '收入证明' },
                { label: '工作证明', value: '工作证明' },
                { label: '征信报告', value: '征信报告' },
                { label: '押金收据', value: '押金收据' },
                { label: '照片资料', value: '照片资料' }
              ]}
            />
          </Form.Item>
          <Form.Item label="补充说明" name="remark">
            <TextArea rows={2} placeholder="其他补充说明" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default LeaseDetail;
