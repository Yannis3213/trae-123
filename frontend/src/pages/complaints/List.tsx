import React, { useEffect, useState, useMemo } from 'react';
import {
  Card,
  Table,
  Input,
  InputNumber,
  Select,
  Button,
  Space,
  Row,
  Col,
  Tabs,
  Modal,
  Form,
  Upload,
  message,
  Spin,
  Tag,
  Tooltip,
  Typography,
  Alert,
  Result,
  Descriptions,
} from 'antd';
import {
  SearchOutlined,
  ReloadOutlined,
  EyeOutlined,
  ArrowUpOutlined,
  CloseCircleOutlined,
  SwapOutlined,
  CheckCircleOutlined,
  ReloadOutlined as ResubmitIcon,
  UploadOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as complaintApi from '@/api/modules/complaints';
import {
  UpgradeComplaint,
  ComplaintStatus,
  UserRole,
  ComplaintListGrouped,
  EvidencePayload,
  BatchActionResult,
  BatchActionItem,
} from '@/types';
import { useUserStore, getRoleName } from '@/store/user';
import StatusTag, { getStatusLabel } from '@/components/StatusTag';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Search } = Input;
const { Option } = Select;

const COMPENSATION_METHOD_OPTIONS: { value: string; label: string }[] = [
  { value: '话费充值', label: '话费充值' },
  { value: '话费返还', label: '话费返还' },
  { value: '现金赔偿', label: '现金赔偿' },
  { value: '赠送业务', label: '赠送业务' },
  { value: '积分补偿', label: '积分补偿' },
  { value: '其他', label: '其他' },
];

const SOURCE_OPTIONS: { value: string; label: string }[] = [
  { value: '电话', label: '电话' },
  { value: '在线客服', label: '在线客服' },
  { value: '线下', label: '线下' },
  { value: '微信', label: '微信' },
  { value: '邮件', label: '邮件' },
];

interface RoleTabsConfig {
  role: UserRole;
  tabs: { key: ComplaintStatus; label: string }[];
  defaultTab: ComplaintStatus;
}

const ROLE_TABS_CONFIG: RoleTabsConfig[] = [
  {
    role: 'agent',
    tabs: [
      { key: '待提交', label: '待提交' },
      { key: '已退回', label: '已退回' },
      { key: '重新提交', label: '重新提交' },
    ],
    defaultTab: '待提交',
  },
  {
    role: 'supervisor',
    tabs: [
      { key: '待质检', label: '待质检' },
      { key: '重新提交', label: '重新提交' },
      { key: '主管退回', label: '主管退回' },
    ],
    defaultTab: '待质检',
  },
  {
    role: 'manager',
    tabs: [
      { key: '待复核', label: '待复核' },
    ],
    defaultTab: '待复核',
  },
];

const ALL_TABS = [
  { key: '待提交', label: '待提交' },
  { key: '已退回', label: '已退回' },
  { key: '重新提交', label: '重新提交' },
  { key: '待质检', label: '待质检' },
  { key: '待复核', label: '待复核' },
  { key: '主管退回', label: '主管退回' },
  { key: '已完成', label: '已完成' },
];

type BatchActionType = 'submit' | 'resubmit' | 'qc_reject' | 'qc_pass' | 'transfer' | 'confirm' | 'reject';

const ComplaintList: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [groupedData, setGroupedData] = useState<ComplaintListGrouped | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [keyword, setKeyword] = useState<string | undefined>('');
  const [source, setSource] = useState<string | undefined>();
  const [batchId, setBatchId] = useState<number | undefined>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const activeRole = useUserStore((state) => state.activeRole);
  const refreshVersion = useUserStore((state) => state.refreshVersion);

  const urlTab = searchParams.get('tab') as ComplaintStatus;

  const currentTabs = useMemo(() => {
    if (!activeRole) return ALL_TABS;
    const config = ROLE_TABS_CONFIG.find((c) => c.role === activeRole);
    return config ? config.tabs : ALL_TABS;
  }, [activeRole]);

  const getDefaultTabForRole = (role: UserRole | null): ComplaintStatus => {
    if (!role) return '待提交';
    const config = ROLE_TABS_CONFIG.find((c) => c.role === role);
    return config ? config.defaultTab : '待提交';
  };

  const [activeTab, setActiveTab] = useState<ComplaintStatus>(
    urlTab || getDefaultTabForRole(activeRole),
  );

  const [batchModal, setBatchModal] = useState<{
    visible: boolean;
    action: BatchActionType | null;
  }>({ visible: false, action: null });
  const [actionLoading, setActionLoading] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchActionResult | null>(null);
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState<any[]>([]);

  useEffect(() => {
    if (urlTab) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  useEffect(() => {
    const defaultTab = getDefaultTabForRole(activeRole);
    setActiveTab(defaultTab);
    setSearchParams({ tab: defaultTab });
    setPage(1);
    setSelectedRowKeys([]);
  }, [activeRole, refreshVersion]);

  useEffect(() => {
    fetchList();
  }, [activeTab, keyword, source, batchId, page, pageSize, refreshVersion]);

  useEffect(() => {
    setSelectedRowKeys([]);
    setPage(1);
  }, [activeTab, keyword, source, batchId]);

  const getListDataByTab = (): UpgradeComplaint[] => {
    if (!groupedData) return [];
    switch (activeTab) {
      case '待提交': return groupedData.pendingSubmit || [];
      case '重新提交': return groupedData.resubmitted || [];
      case '待质检': return groupedData.pendingQuality || [];
      case '已退回': return groupedData.returned || [];
      case '待复核': return groupedData.pendingReview || [];
      case '主管退回': return groupedData.supervisorReturned || [];
      case '已完成': return groupedData.completed || [];
      default: return groupedData.allItems || [];
    }
  };

  const totalCount = groupedData?.total || 0;
  const listData = getListDataByTab();
  const pagedData = listData.slice((page - 1) * pageSize, page * pageSize);

  const fetchList = async () => {
    setLoading(true);
    try {
      const result = await complaintApi.list({
        keyword,
        source,
        batchId,
      });
      setGroupedData(result);
    } catch (error) {
      console.error('获取投诉单列表失败:', error);
      message.error('获取投诉单列表失败，请检查网络连接');
      setGroupedData(null);
    } finally {
      setLoading(false);
    }
  };

  const getBatchActions = (): { key: BatchActionType; label: string; icon: React.ReactNode; danger?: boolean; type?: 'primary' | 'default' | 'dashed' }[] => {
    const actions: any[] = [];
    if (activeRole === 'agent') {
      if (activeTab === '待提交') {
        actions.push({ key: 'submit', label: '批量升级', icon: <ArrowUpOutlined />, type: 'primary' as const });
      }
      if (activeTab === '已退回' || activeTab === '重新提交') {
        actions.push({ key: 'resubmit', label: '重新提交', icon: <ResubmitIcon />, type: 'primary' as const });
      }
    }
    if (activeRole === 'supervisor') {
      if (activeTab === '待质检' || activeTab === '重新提交') {
        actions.push({ key: 'qc_pass', label: '批量通过/转派', icon: <CheckCircleOutlined />, type: 'primary' as const });
        actions.push({ key: 'qc_reject', label: '批量退回', icon: <CloseCircleOutlined />, danger: true });
      }
    }
    if (activeRole === 'manager') {
      if (activeTab === '待复核') {
        actions.push({ key: 'confirm', label: '批量确认结案', icon: <CheckCircleOutlined />, type: 'primary' as const });
        actions.push({ key: 'reject', label: '批量退回', icon: <CloseCircleOutlined />, danger: true });
      }
    }
    return actions;
  };

  const openBatchModal = (action: BatchActionType) => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择要操作的投诉单');
      return;
    }
    setBatchModal({ visible: true, action });
    setBatchResult(null);
    form.resetFields();
    setFileList([]);
  };

  const getActionTitle = (action: BatchActionType): string => {
    const titles: Record<BatchActionType, string> = {
      submit: '批量提交升级',
      resubmit: '批量重新提交',
      qc_reject: '批量质检退回',
      qc_pass: '批量质检通过/转派',
      transfer: '批量责任转派',
      confirm: '批量确认结案',
      reject: '批量经理退回',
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

  const handleBatchSubmit = async () => {
    try {
      const values = await form.validateFields();
      setActionLoading(true);
      setBatchResult(null);

      const evidences = buildEvidencePayload();
      const ids = selectedRowKeys.map(Number);
      const payload: any = { ...values, evidences };
      if (values.transferTo) {
        payload.assignedHandler = String(values.transferTo);
      }
      if (values.exceptionReason) {
        payload.remark = values.exceptionReason;
      }

      let result: BatchActionResult;

      switch (batchModal.action) {
        case 'submit':
          result = await complaintApi.batchUpgrade({ ids, payload });
          break;
        case 'resubmit':
          result = await complaintApi.batchResubmit({ ids, payload });
          break;
        case 'qc_reject':
        case 'reject':
          result = await complaintApi.batchReject({ ids, payload });
          break;
        case 'qc_pass':
        case 'transfer':
          if (batchModal.action === 'qc_pass') {
            payload.result = 'pass';
          }
          result = await complaintApi.batchTransfer({ ids, payload });
          break;
        case 'confirm':
          payload.result = 'confirm';
          result = await complaintApi.batchConfirm({ ids, payload });
          break;
        default:
          result = { successCount: 0, failCount: ids.length, items: ids.map((id) => ({ id, success: false, reason: '未知操作' })) };
      }

      if (!result || typeof result.successCount !== 'number') {
        result = {
          successCount: ids.length,
          failCount: 0,
          items: ids.map((id) => ({ id, success: true })),
        };
      }

      setBatchResult(result);
      message.success(`${getActionTitle(batchModal.action!)}完成：成功 ${result.successCount} 条，失败 ${result.failCount} 条`);
      fetchList();
    } catch (error: any) {
      console.error('批量操作失败:', error);
      message.error(error.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  };

  const columns = [
    {
      title: '投诉单号',
      dataIndex: 'complaintNo',
      key: 'complaintNo',
      width: 160,
      render: (text: string, record: UpgradeComplaint) => (
        <Button
          type="link"
          size="small"
          onClick={() => navigate(`/complaints/${record.id}`)}
          style={{ padding: 0 }}
        >
          {text}
        </Button>
      ),
    },
    {
      title: '客户姓名',
      dataIndex: 'customerName',
      key: 'customerName',
      width: 100,
    },
    {
      title: '手机号',
      dataIndex: 'customerPhone',
      key: 'customerPhone',
      width: 130,
      render: (text: string) => (
        <Text copyable={{ text }}>
          {text?.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') || '-'}
        </Text>
      ),
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      width: 90,
      render: (text: string) => <Tag color="blue">{text || '-'}</Tag>,
    },
    {
      title: '投诉类型',
      dataIndex: 'complaintType',
      key: 'complaintType',
      width: 100,
      render: (text: string) => text || '-',
    },
    {
      title: '涉及金额',
      dataIndex: 'involvedAmount',
      key: 'involvedAmount',
      width: 110,
      render: (amount: number) => (
        <Text strong style={{ color: amount > 1000 ? '#ff4d4f' : '#1677ff' }}>
          ¥{(amount || 0).toLocaleString()}
        </Text>
      ),
    },
    {
      title: '当前状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (status: ComplaintStatus) => <StatusTag status={status} />,
    },
    {
      title: '当前处理人',
      key: 'handler',
      width: 140,
      render: (_: any, record: UpgradeComplaint) => {
        const handlerName = record.agentSubmitBy ? '坐席' :
          record.supervisorHandleBy ? '质检主管' :
          record.managerConfirmBy ? '客服经理' : '-';
        return handlerName;
      },
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (text: string) => dayjs(text).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      fixed: 'right' as const,
      render: (_: any, record: UpgradeComplaint) => (
        <Tooltip title="查看详情">
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/complaints/${record.id}`)}
          >
            详情
          </Button>
        </Tooltip>
      ),
    },
  ];

  const needExceptionReason = batchModal.action === 'qc_reject' || batchModal.action === 'reject';
  const needTransferTo = batchModal.action === 'qc_pass' || batchModal.action === 'transfer';
  const needCompensation = batchModal.action === 'confirm';

  const renderBatchResult = () => {
    if (!batchResult) return null;
    const successItems = batchResult.items.filter((i) => i.success);
    const failItems = batchResult.items.filter((i) => !i.success);
    const isAllSuccess = batchResult.failCount === 0;
    const isAllFail = batchResult.successCount === 0;

    return (
      <div style={{ marginTop: 16 }}>
        <Result
          status={isAllSuccess ? 'success' : isAllFail ? 'error' : 'warning'}
          title={`${getActionTitle(batchModal.action!)}完成`}
          subTitle={`成功 ${batchResult.successCount} 条，失败 ${batchResult.failCount} 条`}
        />
        {failItems.length > 0 && (
          <Card title="失败详情" size="small" style={{ marginTop: 16 }}>
            <Descriptions column={1} bordered size="small">
              {failItems.map((item: BatchActionItem, idx: number) => (
                <Descriptions.Item
                  key={idx}
                  label={`#${idx + 1} - ID: ${item.id}${item.complaintNo ? ` (${item.complaintNo})` : ''}`}
                >
                  <Text type="danger">{item.reason || '未知错误'}</Text>
                </Descriptions.Item>
              ))}
            </Descriptions>
          </Card>
        )}
      </div>
    );
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 20 }}>
        <Row gutter={[16, 16]} align="middle">
          <Col xs={24} md={8}>
            <Search
              placeholder="搜索投诉单号/客户姓名/手机号"
              allowClear
              enterButton={<SearchOutlined />}
              size="large"
              onSearch={(value) => setKeyword(value.trim() || undefined)}
              onChange={(e) => !e.target.value && setKeyword(undefined)}
            />
          </Col>
          <Col xs={24} md={6}>
            <Select
              placeholder="选择来源"
              allowClear
              style={{ width: '100%' }}
              size="large"
              value={source}
              onChange={setSource}
            >
              {SOURCE_OPTIONS.map((opt) => (
                <Option key={opt.value} value={opt.value}>
                  {opt.label}
                </Option>
              ))}
            </Select>
          </Col>
          <Col xs={24} md={6}>
            <Input
              placeholder="批次号"
              allowClear
              size="large"
              prefix={<FileTextOutlined />}
              onChange={(e) => {
                const v = e.target.value;
                setBatchId(v ? parseInt(v) : undefined);
              }}
            />
          </Col>
          <Col xs={24} md={4}>
            <Button
              size="large"
              icon={<ReloadOutlined />}
              onClick={() => {
                setKeyword('');
                setSource(undefined);
                setBatchId(undefined);
                fetchList();
              }}
              block
            >
              重置
            </Button>
          </Col>
        </Row>
      </Card>

      <Card
        style={{ borderRadius: 12 }}
        bodyStyle={{ padding: 0 }}
        title={
          <Tabs
            activeKey={activeTab}
            onChange={(key) => {
              setActiveTab(key as ComplaintStatus);
              setSearchParams({ tab: key });
            }}
            style={{ marginBottom: 0 }}
            items={currentTabs.map((tab) => ({
              key: tab.key,
              label: tab.label,
            }))}
          />
        }
        extra={
          selectedRowKeys.length > 0 && (
            <Space size="middle" style={{ paddingRight: 16 }}>
              <Text type="secondary">
                已选择 <Text strong style={{ color: '#1677ff' }}>{selectedRowKeys.length}</Text> 项
              </Text>
              <Space wrap>
                {getBatchActions().map((action) => (
                  <Button
                    key={action.key}
                    type={action.type || 'default'}
                    danger={action.danger}
                    icon={action.icon}
                    onClick={() => openBatchModal(action.key)}
                  >
                    {action.label}
                  </Button>
                ))}
              </Space>
            </Space>
          )
        }
      >
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={pagedData}
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
          }}
          pagination={{
            current: page,
            pageSize,
            total: listData.length,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`,
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            },
          }}
          scroll={{ x: 1400 }}
        />
      </Card>

      <Modal
        title={batchModal.action ? getActionTitle(batchModal.action) : ''}
        open={batchModal.visible}
        onOk={batchResult ? () => { setBatchModal({ visible: false, action: null }); setSelectedRowKeys([]); } : handleBatchSubmit}
        onCancel={() => !actionLoading && setBatchModal({ visible: false, action: null })}
        confirmLoading={actionLoading}
        width={680}
        okText={batchResult ? '关闭' : '确认提交'}
        cancelText="取消"
      >
        {!batchResult ? (
          <>
            <Alert
              type="info"
              showIcon
              message={`将对选中的 ${selectedRowKeys.length} 条投诉单执行操作`}
              style={{ marginBottom: 16 }}
            />
            <Form form={form} layout="vertical">
              {needExceptionReason && (
                <Form.Item
                  label="异常原因"
                  name="exceptionReason"
                  rules={[{ required: true, message: '请填写异常原因' }]}
                >
                  <Input.TextArea
                    rows={3}
                    placeholder="请填写退回/异常原因，便于坐席补充材料"
                    maxLength={500}
                    showCount
                  />
                </Form.Item>
              )}
              {needTransferTo && (
                <Form.Item
                  label="转派给（可选）"
                  name="transferTo"
                >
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
              )}
              {needCompensation && (
                <>
                  <Form.Item
                    label="赔付金额"
                    name="compensationAmount"
                    rules={[{ required: true, message: '请输入赔付金额' }]}
                  >
                    <Input.Number
                      placeholder="请输入赔付金额"
                      min={0}
                      precision={2}
                      style={{ width: '100%' }}
                      addonBefore="¥"
                    />
                  </Form.Item>
                  <Form.Item
                    label="赔付方式"
                    name="compensationMethod"
                    rules={[{ required: true, message: '请选择赔付方式' }]}
                  >
                    <Select
                      placeholder="请选择赔付方式"
                      options={COMPENSATION_METHOD_OPTIONS}
                    />
                  </Form.Item>
                  <Form.Item
                    label="结案结果"
                    name="result"
                    initialValue="赔付通过"
                  >
                    <Select
                      placeholder="请选择结案结果"
                      options={[
                        { value: '赔付通过', label: '赔付通过' },
                        { value: '部分赔付', label: '部分赔付' },
                        { value: '不予赔付', label: '不予赔付' },
                      ]}
                    />
                  </Form.Item>
                </>
              )}
              <Form.Item
                label="证据上传（可选）"
                name="evidences"
              >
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
                  <Button icon={<UploadOutlined />}>上传文件</Button>
                </Upload>
              </Form.Item>
              <Form.Item
                label="备注（可选）"
                name="remark"
              >
                <Input.TextArea
                  rows={2}
                  placeholder="填写备注信息"
                  maxLength={200}
                  showCount
                />
              </Form.Item>
            </Form>
          </>
        ) : (
          renderBatchResult()
        )}
      </Modal>
    </Space>
  );
};

export default ComplaintList;
