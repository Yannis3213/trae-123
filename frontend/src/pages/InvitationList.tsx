import React, { useState, useEffect } from 'react';
import {
  Table,
  Card,
  Button,
  Space,
  Input,
  Tag,
  Modal,
  Form,
  Select,
  DatePicker,
  message,
  Popconfirm,
  Row,
  Col,
  Typography,
  Statistic,
  Tooltip,
  Alert,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  EyeOutlined,
  ExclamationCircleOutlined,
  UploadOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  StopOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  getInvitationsApi,
  createInvitationApi,
  submitInvitationApi,
} from '../api';
import { useAuthStore, UserRole } from '../store/auth';
import {
  InvitationStage,
  InvitationStatus,
  STAGE_NAMES,
  STATUS_NAMES,
  STATUS_COLORS,
} from '../constants/status';

const { Option } = Select;
const { Text } = Typography;

const InvitationList: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10 });
  const [filters, setFilters] = useState<any>({});
  const [createModal, setCreateModal] = useState(false);
  const [createForm] = Form.useForm();
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    processing: 0,
    exception: 0,
    archived: 0,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await getInvitationsApi({
        ...filters,
        page: pagination.page,
        pageSize: pagination.pageSize,
      });
      setData(res.items || []);
      setTotal(res.total || 0);

      const allData = res.items || [];

      let myPending = 0;
      let myProcessing = 0;
      allData.forEach((i: any) => {
        if (user?.role === 'invitation_registrar') {
          if (
            ['pending_submit', 'returned_for_correction', 'materials_missing'].includes(
              i.currentStatus
            )
          ) {
            myPending++;
          }
        } else if (user?.role === 'invitation_supervisor') {
          if (
            ['pending_review', 'in_progress', 'timeout', 'status_conflict'].includes(
              i.currentStatus
            )
          ) {
            myProcessing++;
          }
        } else if (user?.role === 'review_leader') {
          if (i.currentStatus === 'pending_final_review') {
            myPending++;
          }
        }
      });

      setStats({
        total: res.total || 0,
        pending:
          user?.role === 'invitation_registrar' ||
          user?.role === 'review_leader'
            ? myPending
            : allData.filter((i: any) =>
                ['pending_review', 'pending_submit', 'pending_final_review'].includes(
                  i.currentStatus
                )
              ).length,
        processing:
          user?.role === 'invitation_supervisor'
            ? myProcessing
            : allData.filter((i: any) =>
                ['in_progress', 'returned_for_correction', 'materials_missing'].includes(
                  i.currentStatus
                )
              ).length,
        exception: allData.filter((i: any) =>
          ['timeout', 'status_conflict', 'rejected'].includes(i.currentStatus)
        ).length,
        archived: allData.filter(
          (i: any) => i.currentStatus === 'archived'
        ).length,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pagination, filters]);

  const handleCreate = async (values: any) => {
    try {
      await createInvitationApi({
        ...values,
        interviewDate: values.interviewDate
          ? values.interviewDate.format('YYYY-MM-DD')
          : undefined,
      });
      message.success('邀约单创建成功');
      setCreateModal(false);
      createForm.resetFields();
      loadData();
    } catch (e) {}
  };

  const handleSubmit = async (id: string) => {
    try {
      await submitInvitationApi(id);
      message.success('提交审核成功');
      loadData();
    } catch (e) {}
  };

  const canCreate =
    user?.role === 'invitation_registrar' ||
    user?.role === 'account_manager';
  const canBatchImport = user?.role === 'invitation_registrar';
  const canSubmit = user?.role === 'invitation_registrar';
  const canSupervise = user?.role === 'invitation_supervisor';
  const canReview = user?.role === 'review_leader';
  const isAccountManager = user?.role === 'account_manager';

  const submitableStatuses = [
    'draft',
    'pending_submit',
    'returned_for_correction',
    'materials_missing',
  ];
  const superviseStatuses = [
    'pending_review',
    'in_progress',
    'materials_missing',
    'timeout',
    'status_conflict',
    'returned_for_correction',
  ];
  const reviewStatuses = ['pending_final_review'];
  const finalStatuses = ['archived', 'rejected'];

  const roleDescription: Record<string, string> = {
    ['account_manager']: '客户经理：查看自己发起/来源标注的邀约单',
    ['invitation_registrar']: '登记员：新建/批量导入/提交审核/补正异常',
    ['invitation_supervisor']: '审核主管：三阶段推进/标记异常/退回',
    ['review_leader']: '复核负责人：终审归档/驳回/退回补正',
  };

  const columns = [
    {
      title: '邀约单号',
      dataIndex: 'invitationNo',
      key: 'invitationNo',
      width: 160,
      fixed: 'left' as const,
      render: (val: string, rec: any) => (
        <a onClick={() => navigate(`/invitations/${rec.id}`)}>
          <FileTextOutlined style={{ marginRight: 4 }} />
          {val}
        </a>
      ),
    },
    {
      title: '媒体名称',
      dataIndex: 'mediaName',
      key: 'mediaName',
      width: 140,
      render: (val: string) => <Text strong>{val}</Text>,
    },
    {
      title: '记者',
      dataIndex: 'reporterName',
      key: 'reporterName',
      width: 100,
    },
    {
      title: '采访日期',
      dataIndex: 'interviewDate',
      key: 'interviewDate',
      width: 110,
      render: (val: string) => (val ? dayjs(val).format('YYYY-MM-DD') : '-'),
    },
    {
      title: '当前阶段',
      dataIndex: 'currentStage',
      key: 'currentStage',
      width: 120,
      render: (val: InvitationStage) => (
        <Tag color="blue">{STAGE_NAMES[val] || val}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'currentStatus',
      key: 'currentStatus',
      width: 130,
      render: (val: InvitationStatus, rec: any) => (
        <div>
          <Tag color={STATUS_COLORS[val] || 'default'}>
            {STATUS_NAMES[val] || val}
          </Tag>
          {rec.isDuplicate && (
            <Tooltip title="重复记录">
              <Tag color="magenta" icon={<StopOutlined />}>
                重复
              </Tag>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: '嘉宾',
      dataIndex: 'guestName',
      key: 'guestName',
      width: 120,
      render: (val: string, rec: any) => (
        <span>
          {val || '-'}
          {rec.guestConfirmed && (
            <CheckCircleOutlined
              style={{ color: '#52c41a', marginLeft: 6 }}
            />
          )}
        </span>
      ),
    },
    {
      title: '批次号',
      dataIndex: 'batchNo',
      key: 'batchNo',
      width: 140,
      render: (val: string) => val || <Text type="secondary">手动创建</Text>,
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      width: 100,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right' as const,
      width: 260,
      render: (_: any, rec: any) => {
        const isFinal = finalStatuses.includes(rec.currentStatus);
        return (
          <Space size="small">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => navigate(`/invitations/${rec.id}`)}
            >
              详情
            </Button>
            {canSubmit &&
              !isFinal &&
              submitableStatuses.includes(rec.currentStatus) &&
              (rec.registrarId === user?.id ||
                rec.createdById === user?.id) && (
                <Popconfirm
                  title="确认提交审核？提交前请确保媒体名称、记者姓名、采访日期已填写。"
                  onConfirm={() => handleSubmit(rec.id)}
                  okText="提交"
                  cancelText="取消"
                >
                  <Button size="small" type="primary">
                    提交审核
                  </Button>
                </Popconfirm>
              )}
            {canSupervise && superviseStatuses.includes(rec.currentStatus) && (
              <Button
                size="small"
                type="primary"
                onClick={() => navigate(`/invitations/${rec.id}`)}
              >
                办理
              </Button>
            )}
            {canReview && reviewStatuses.includes(rec.currentStatus) && (
              <Button
                size="small"
                type="primary"
                danger
                onClick={() => navigate(`/invitations/${rec.id}`)}
              >
                复核
              </Button>
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="page-container">
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="总数"
              value={stats.total}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="待处理"
              value={stats.pending}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="办理中"
              value={stats.processing}
              prefix={<ReloadOutlined />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="异常"
              value={stats.exception}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="已归档"
              value={stats.archived}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      <Card>
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 6,
            marginBottom: 16,
            background:
              user?.role === 'account_manager'
                ? '#fffbe6'
                : user?.role === 'invitation_registrar'
                ? '#e6f4ff'
                : user?.role === 'invitation_supervisor'
                ? '#f6ffed'
                : '#fff1f0',
            border: `1px solid ${
              user?.role === 'account_manager'
                ? '#ffe58f'
                : user?.role === 'invitation_registrar'
                ? '#91caff'
                : user?.role === 'invitation_supervisor'
                ? '#b7eb8f'
                : '#ffa39e'
            }`,
          }}
        >
          <Text>
            <strong>当前角色：</strong>
            {roleDescription[user?.role || ''] || '未知角色'}
          </Text>
        </div>

        {user?.role === 'invitation_registrar' && stats.pending > 0 && (
          <Alert
            message={`您有 ${stats.pending} 条待处理邀约单需提交或补正`}
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        {user?.role === 'invitation_supervisor' && stats.exception > 0 && (
          <Alert
            message={`当前有 ${stats.exception} 条异常单需处理`}
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        {user?.role === 'invitation_supervisor' && stats.processing > 0 && (
          <Alert
            message={`您有 ${stats.processing} 条待办理邀约单`}
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        {user?.role === 'review_leader' && stats.pending > 0 && (
          <Alert
            message={`您有 ${stats.pending} 条待复核归档邀约单`}
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}
        {user?.role === 'account_manager' && (
          <Alert
            message="客户经理仅可查看自己发起或来源标注的邀约单，如需修改请联系登记员"
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <div className="page-header">
          <h2 className="page-title">媒体邀约单列表</h2>
          <Space>
            <Button icon={<ReloadOutlined />} onClick={loadData}>
              刷新
            </Button>
            {canBatchImport && (
              <Button
                icon={<UploadOutlined />}
                onClick={() => navigate('/import')}
              >
                批量导入
              </Button>
            )}
            {canCreate && (
              <Tooltip
                title={
                  isAccountManager
                    ? '客户经理可创建草稿，填写媒体基础信息后由登记员继续登记'
                    : '创建媒体邀约单'
                }
              >
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => setCreateModal(true)}
                >
                  新建邀约单
                </Button>
              </Tooltip>
            )}
          </Space>
        </div>

        <div style={{ marginBottom: 16, padding: 12, background: '#fafafa', borderRadius: 6 }}>
          <Row gutter={12} align="middle">
            <Col span={6}>
              <Input
                placeholder="搜索邀约单号 / 媒体名称 / 记者"
                prefix={<SearchOutlined />}
                allowClear
                onBlur={(e) =>
                  setFilters({ ...filters, keyword: e.target.value })
                }
                onPressEnter={(e: any) =>
                  setFilters({ ...filters, keyword: e.target.value })
                }
              />
            </Col>
            <Col span={4}>
              <Select
                placeholder="阶段筛选"
                allowClear
                style={{ width: '100%' }}
                onChange={(v) => setFilters({ ...filters, stage: v })}
                onClear={() => {
                  const { stage, ...rest } = filters;
                  setFilters(rest);
                }}
              >
                {Object.entries(STAGE_NAMES).map(([k, v]) => (
                  <Option key={k} value={k}>
                    {v}
                  </Option>
                ))}
              </Select>
            </Col>
            <Col span={4}>
              <Select
                placeholder="状态筛选"
                allowClear
                style={{ width: '100%' }}
                onChange={(v) => setFilters({ ...filters, status: v })}
                onClear={() => {
                  const { status, ...rest } = filters;
                  setFilters(rest);
                }}
              >
                {Object.entries(STATUS_NAMES).map(([k, v]) => (
                  <Option key={k} value={k}>
                    {v}
                  </Option>
                ))}
              </Select>
            </Col>
            <Col span={4}>
              <Input
                placeholder="批次号"
                allowClear
                onBlur={(e) =>
                  setFilters({ ...filters, batchNo: e.target.value })
                }
                onPressEnter={(e: any) =>
                  setFilters({ ...filters, batchNo: e.target.value })
                }
              />
            </Col>
            <Col span={4}>
              <Input
                placeholder="来源"
                allowClear
                onBlur={(e) =>
                  setFilters({ ...filters, source: e.target.value })
                }
                onPressEnter={(e: any) =>
                  setFilters({ ...filters, source: e.target.value })
                }
              />
            </Col>
            <Col span={2}>
              <Button
                type="primary"
                onClick={() => {
                  setPagination({ ...pagination, page: 1 });
                  loadData();
                }}
              >
                查询
              </Button>
            </Col>
          </Row>
        </div>

        <Table
          loading={loading}
          dataSource={data}
          columns={columns}
          rowKey="id"
          scroll={{ x: 1500 }}
          pagination={{
            current: pagination.page,
            pageSize: pagination.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 条记录`,
            onChange: (page, pageSize) =>
              setPagination({ page, pageSize }),
          }}
        />
      </Card>

      <Modal
        title="新建媒体邀约单"
        open={createModal}
        onCancel={() => {
          setCreateModal(false);
          createForm.resetFields();
        }}
        footer={null}
        width={640}
        destroyOnClose
      >
        <Form
          form={createForm}
          layout="vertical"
          onFinish={handleCreate}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                label="媒体名称"
                name="mediaName"
                rules={[{ required: true, message: '请输入媒体名称' }]}
              >
                <Input placeholder="如：新华社、人民日报" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="媒体类别" name="mediaCategory">
                <Input placeholder="如：国家级通讯社、财经报纸" />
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
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="采访地点" name="interviewLocation">
                <Input />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="采访主题" name="interviewTopic">
                <Input.TextArea rows={3} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="批次号" name="batchNo">
                <Input placeholder="选填，关联导入批次" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="来源" name="source">
                <Input placeholder="如：客户经理提交、线下台账" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button
                onClick={() => {
                  setCreateModal(false);
                  createForm.resetFields();
                }}
              >
                取消
              </Button>
              <Button type="primary" htmlType="submit">
                创建
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default InvitationList;
