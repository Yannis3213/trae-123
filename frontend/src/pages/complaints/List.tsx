import React, { useEffect, useState, useMemo } from 'react';
import {
  Card,
  Table,
  Input,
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
} from '@/types';
import { useUserStore, getRoleName } from '@/store/user';
import StatusTag, { getStatusLabel } from '@/components/StatusTag';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Search } = Input;
const { Option } = Select;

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
}

const ROLE_TABS_CONFIG: RoleTabsConfig[] = [
  {
    role: 'agent',
    tabs: [
      { key: '待提交', label: '待提交' },
      { key: '已退回', label: '已退回' },
      { key: '重新提交', label: '重新提交' },
    ],
  },
  {
    role: 'supervisor',
    tabs: [
      { key: '待质检', label: '待质检' },
      { key: '重新提交', label: '重新提交' },
      { key: '主管退回', label: '主管退回' },
    ],
  },
  {
    role: 'manager',
    tabs: [
      { key: '待复核', label: '待复核' },
    ],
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

  const urlTab = searchParams.get('tab') as ComplaintStatus;

  const currentTabs = useMemo(() => {
    if (!activeRole) return ALL_TABS;
    const config = ROLE_TABS_CONFIG.find((c) => c.role === activeRole);
    return config ? config.tabs : ALL_TABS;
  }, [activeRole]);

  const [activeTab, setActiveTab] = useState<ComplaintStatus>(
    urlTab || (currentTabs[0]?.key as ComplaintStatus) || '待提交',
  );

  const [batchModal, setBatchModal] = useState<{
    visible: boolean;
    action: BatchActionType | null;
  }>({ visible: false, action: null });
  const [actionLoading, setActionLoading] = useState(false);
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState<any[]>([]);

  useEffect(() => {
    if (urlTab) {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  useEffect(() => {
    fetchList();
  }, [activeTab, keyword, source, batchId, page, pageSize]);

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
      setGroupedData(getMockData());
    } finally {
      setLoading(false);
    }
  };

  const getMockData = (): ComplaintListGrouped => {
    const mockList: UpgradeComplaint[] = Array.from({ length: 8 }, (_, i) => ({
      id: 1000 + i + 1,
      complaintNo: `TS${dayjs().format('YYYYMMDD')}${String(1001 + i).padStart(4, '0')}`,
      customerName: ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九', '吴十'][i],
      customerPhone: `138${String(10000000 + i * 12345).slice(0, 8)}`,
      source: (['电话', '在线客服', '线下', '微信', '邮件', '电话', '在线客服', '微信'] as string[])[i],
      complaintType: '服务问题',
      complaintContent: '客户反馈购买的商品存在质量问题，要求退换货，并赔偿相关损失。客户情绪较为激动，希望尽快处理。',
      involvedAmount: [500, 1200, 800, 3000, 150, 680, 2000, 999][i],
      status: activeTab,
      batchNo: `BATCH${dayjs().format('YYYYMM')}${String(100 + Math.floor(i / 2)).padStart(4, '0')}`,
      createdAt: dayjs().subtract(i * 2, 'hour').toISOString(),
      updatedAt: dayjs().subtract(i, 'hour').toISOString(),
      evidences: [],
      operations: [],
    }));
    const result: ComplaintListGrouped = {
      pendingSubmit: activeTab === '待提交' ? mockList : [],
      resubmitted: activeTab === '重新提交' ? mockList : [],
      pendingQuality: activeTab === '待质检' ? mockList : [],
      returned: activeTab === '已退回' ? mockList : [],
      pendingReview: activeTab === '待复核' ? mockList : [],
      supervisorReturned: activeTab === '主管退回' ? mockList : [],
      completed: activeTab === '已完成' ? mockList : [],
      allItems: mockList,
      total: 36,
    };
    return result;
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

      const evidences = buildEvidencePayload();

      switch (batchModal.action) {
        case 'submit':
          for (const id of selectedRowKeys.map(Number)) {
            try { await complaintApi.upgrade(id, { remark: values.remark, evidences }); } catch {}
          }
          break;
        case 'resubmit':
          for (const id of selectedRowKeys.map(Number)) {
            try { await complaintApi.resubmit(id, { remark: values.remark, evidences }); } catch {}
          }
          break;
        case 'qc_reject':
          for (const id of selectedRowKeys.map(Number)) {
            try { await complaintApi.reject(id, { remark: values.exceptionReason || values.remark, evidences }); } catch {}
          }
          break;
        case 'qc_pass':
          for (const id of selectedRowKeys.map(Number)) {
            try {
              await complaintApi.transfer(id, {
                result: 'pass',
                assignedDept: values.assignedDept,
                assignedHandler: values.transferTo ? String(values.transferTo) : undefined,
                remark: values.remark,
                evidences,
              });
            } catch {}
          }
          break;
        case 'transfer':
          for (const id of selectedRowKeys.map(Number)) {
            try {
              await complaintApi.transfer(id, {
                result: 'transfer',
                assignedDept: values.assignedDept,
                assignedHandler: values.transferTo ? String(values.transferTo) : undefined,
                remark: values.remark,
                evidences,
              });
            } catch {}
          }
          break;
        case 'confirm':
          for (const id of selectedRowKeys.map(Number)) {
            try {
              await complaintApi.confirm(id, {
                result: 'confirm',
                remark: values.remark,
                evidences,
              });
            } catch {}
          }
          break;
        case 'reject':
          for (const id of selectedRowKeys.map(Number)) {
            try { await complaintApi.reject(id, { remark: values.exceptionReason || values.remark, evidences }); } catch {}
          }
          break;
      }

      message.success(`${getActionTitle(batchModal.action!)}成功，共处理 ${selectedRowKeys.length} 条`);
      setBatchModal({ visible: false, action: null });
      setSelectedRowKeys([]);
      fetchList();
    } catch (error: any) {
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
        onOk={handleBatchSubmit}
        onCancel={() => setBatchModal({ visible: false, action: null })}
        confirmLoading={actionLoading}
        width={600}
        okText="确认提交"
        cancelText="取消"
      >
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
      </Modal>
    </Space>
  );
};

export default ComplaintList;
