import { useState, useEffect, useMemo } from 'react';
import {
  Table,
  Card,
  Form,
  Input,
  Select,
  Button,
  Space,
  DatePicker,
  Checkbox,
  Tag,
  Row,
  Col,
  Modal,
  message,
  Divider,
  Tooltip,
  Result,
  Empty,
  List,
  Alert
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  EyeOutlined,
  SendOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  WarningOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  getLeaseList,
  batchProcessLease
} from '@/api/lease';
import { useAuthStore } from '@/store/authStore';
import {
  LeaseApplication,
  LeaseStatus,
  ProcessStage,
  UserRole,
  LeaseFilter,
  BatchProcessResult,
  ExceptionType
} from '@/types';
import {
  formatDate,
  statusColorMap,
  stageColorMap,
  maskIdCard,
  maskPhone,
  exceptionTypeTextMap,
  exceptionTypeColorMap
} from '@/utils/format';

const { RangePicker } = DatePicker;
const { Option } = Select;

const LeaseList = () => {
  const navigate = useNavigate();
  const { userInfo } = useAuthStore();
  const role = userInfo?.role;

  const [form] = Form.useForm();
  const [list, setList] = useState<LeaseApplication[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [selectedRows, setSelectedRows] = useState<LeaseApplication[]>([]);

  const [batchModalVisible, setBatchModalVisible] = useState(false);
  const [batchTargetStatus, setBatchTargetStatus] = useState<string>('');
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchProcessResult | null>(null);

  const isRentalClerk = role === UserRole.RENTAL_CLERK;
  const isManager = role === UserRole.STORE_MANAGER;
  const isAdmin = role === UserRole.ADMIN;
  const canCreate = isRentalClerk || isAdmin;
  const canBatch = isManager || isAdmin;

  const fetchData = async (params?: Partial<LeaseFilter>) => {
    setLoading(true);
    try {
      const values = form.getFieldsValue();
      const filter: LeaseFilter = {
        keyword: values.keyword || undefined,
        status: values.status || undefined,
        currentStage: values.currentStage || undefined,
        isOverdue: values.isOverdue || undefined,
        page: pagination.current,
        pageSize: pagination.pageSize,
        ...params
      };
      if (values.dateRange && values.dateRange.length === 2) {
        filter.startDateFrom = values.dateRange[0].format('YYYY-MM-DD');
        filter.startDateTo = values.dateRange[1].format('YYYY-MM-DD');
      }
      const res = await getLeaseList(filter);
      setList(res.data?.list || []);
      setTotal(res.data?.total || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [pagination.current, pagination.pageSize]);

  const handleSearch = () => {
    setPagination((p) => ({ ...p, current: 1 }));
    setTimeout(() => fetchData(), 0);
  };

  const handleReset = () => {
    form.resetFields();
    setPagination({ current: 1, pageSize: 10 });
    setTimeout(() => fetchData(), 0);
  };

  const handleTableChange = (pag: any) => {
    setPagination({ current: pag.current, pageSize: pag.pageSize });
  };

  const handleBatchProcess = async () => {
    if (!batchTargetStatus) {
      message.warning('请选择目标状态');
      return;
    }
    if (selectedRowKeys.length === 0) {
      message.warning('请选择至少一条租约申请');
      return;
    }
    setBatchLoading(true);
    try {
      const res = await batchProcessLease({
        leaseIds: selectedRowKeys as string[],
        targetStatus: batchTargetStatus,
        remark: '批量处理'
      });
      setBatchResult(res.data);
      message.success(`批量处理完成：成功${res.data.success.length}条，失败${res.data.failed.length}条`);
      setSelectedRowKeys([]);
      setSelectedRows([]);
      fetchData();
    } finally {
      setBatchLoading(false);
    }
  };

  const columns: ColumnsType<LeaseApplication> = [
    {
      title: '租约号',
      dataIndex: 'leaseNo',
      key: 'leaseNo',
      width: 140,
      fixed: 'left',
      render: (v) => <a onClick={() => navigate(`/lease-applications/${list.find((l) => l.leaseNo === v)?.id}`)}>{v}</a>
    },
    { title: '租客姓名', dataIndex: 'tenantName', key: 'tenantName', width: 100 },
    {
      title: '身份证号',
      dataIndex: 'idCardNo',
      key: 'idCardNo',
      width: 160,
      render: (v) => maskIdCard(v)
    },
    {
      title: '手机号',
      dataIndex: 'phone',
      key: 'phone',
      width: 120,
      render: (v) => maskPhone(v)
    },
    { title: '房号', dataIndex: 'roomNo', key: 'roomNo', width: 80 },
    { title: '户型', dataIndex: 'roomType', key: 'roomType', width: 80 },
    {
      title: '月租金(元)',
      dataIndex: 'monthlyRent',
      key: 'monthlyRent',
      width: 110,
      render: (v) => `¥${v?.toLocaleString() || 0}`
    },
    { title: '租期(月)', dataIndex: 'leaseMonths', key: 'leaseMonths', width: 90 },
    {
      title: '起租日',
      dataIndex: 'startDate',
      key: 'startDate',
      width: 110,
      render: (v) => formatDate(v, 'YYYY-MM-DD')
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (v) => (v ? <Tag color={statusColorMap[v as LeaseStatus]}>{v}</Tag> : '-')
    },
    {
      title: '当前阶段',
      dataIndex: 'currentStage',
      key: 'currentStage',
      width: 110,
      render: (v) => (v ? <Tag color={stageColorMap[v as ProcessStage]}>{v}</Tag> : '-')
    },
    {
      title: '超期',
      dataIndex: 'isOverdue',
      key: 'isOverdue',
      width: 90,
      render: (v, r) =>
        v ? (
          <Tooltip title={`超期${r.overdueHours}小时`}>
            <Tag icon={<WarningOutlined />} color="red">
              超期{r.overdueHours}h
            </Tag>
          </Tooltip>
        ) : (
          <Tag color="green">正常</Tag>
        )
    },
    {
      title: '创建人',
      dataIndex: 'createdBy',
      key: 'createdBy',
      width: 100,
      render: (_, r) => r.createdBy?.realName || r.createdBy?.username || '-'
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (v) => formatDate(v)
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      fixed: 'right',
      render: (_, r) => (
        <Space>
          <Button size="small" type="link" icon={<EyeOutlined />} onClick={() => navigate(`/lease-applications/${r.id}`)}>
            详情
          </Button>
        </Space>
      )
    }
  ];

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Form form={form} layout="inline">
          <Form.Item name="keyword" label="关键词">
            <Input placeholder="租约号/租客/房号" allowClear style={{ width: 200 }} prefix={<SearchOutlined />} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select placeholder="全部" allowClear style={{ width: 140 }}>
              <Option value={LeaseStatus.PENDING}>待审核</Option>
              <Option value={LeaseStatus.APPROVED}>审核通过</Option>
              <Option value={LeaseStatus.SYNCED}>已同步</Option>
            </Select>
          </Form.Item>
          <Form.Item name="currentStage" label="阶段">
            <Select placeholder="全部" allowClear style={{ width: 140 }}>
              <Option value={ProcessStage.TENANT_SIGNING}>租客签约</Option>
              <Option value={ProcessStage.ROOM_STATUS_CONFIRM}>房态确认</Option>
              <Option value={ProcessStage.CHECKIN_HANDOVER}>入住交接</Option>
            </Select>
          </Form.Item>
          <Form.Item name="isOverdue" label="超期" valuePropName="checked">
            <Checkbox>只看超期</Checkbox>
          </Form.Item>
          <Form.Item name="dateRange" label="起租日">
            <RangePicker />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                查询
              </Button>
              <Button icon={<ReloadOutlined />} onClick={handleReset}>
                重置
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card
        title={`租约申请列表（共${total}条）`}
        extra={
          <Space>
            {canCreate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/lease-applications/create')}>
                新建申请
              </Button>
            )}
            {canBatch && (
              <Tooltip title={selectedRowKeys.length === 0 ? '请先选择租约申请' : ''}>
                <Button
                  icon={<SendOutlined />}
                  disabled={selectedRowKeys.length === 0}
                  onClick={() => {
                    setBatchResult(null);
                    setBatchTargetStatus('');
                    setBatchModalVisible(true);
                  }}
                >
                  批量推进（{selectedRowKeys.length}）
                </Button>
              </Tooltip>
            )}
          </Space>
        }
      >
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list}
          loading={loading}
          scroll={{ x: 1700 }}
          bordered
          size="middle"
          rowSelection={
            canBatch
              ? {
                  selectedRowKeys,
                  onChange: (keys, rows) => {
                    setSelectedRowKeys(keys);
                    setSelectedRows(rows);
                  }
                }
              : undefined
          }
          pagination={{
            ...pagination,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (t) => `共 ${t} 条`
          }}
          onChange={handleTableChange}
        />
      </Card>

      <Modal
        title="批量推进租约申请"
        open={batchModalVisible}
        onCancel={() => setBatchModalVisible(false)}
        width={720}
        footer={[
          <Button key="cancel" onClick={() => setBatchModalVisible(false)}>
            关闭
          </Button>,
          !batchResult && (
            <Button key="submit" type="primary" loading={batchLoading} onClick={handleBatchProcess}>
              确认批量处理
            </Button>
          )
        ]}
      >
        {!batchResult ? (
          <>
            <p style={{ marginBottom: 12 }}>
              已选择 <strong style={{ color: '#1677ff' }}>{selectedRowKeys.length}</strong> 条租约申请：
            </p>
            <div style={{ maxHeight: 160, overflow: 'auto', marginBottom: 16, padding: 12, background: '#fafafa', borderRadius: 6 }}>
              {selectedRows.map((r) => (
                <Tag key={r.id} color={statusColorMap[r.status]} style={{ margin: 4 }}>
                  {r.leaseNo} - {r.status}
                </Tag>
              ))}
            </div>
            <Form layout="vertical">
              <Form.Item label="目标状态" required>
                <Select
                  placeholder="选择目标状态（审核通过 / 已同步）"
                  value={batchTargetStatus}
                  onChange={(v) => setBatchTargetStatus(v)}
                  style={{ width: '100%' }}
                >
                  <Option value={LeaseStatus.APPROVED}>审核通过（从待审核→审核通过）</Option>
                  <Option value={LeaseStatus.SYNCED}>已同步（从审核通过→已同步）</Option>
                </Select>
              </Form.Item>
              <Alert
                showIcon
                type="warning"
                message="批量执行前将自动校验：资料缺失、状态冲突、越权推进、超期未处理"
                description="任何异常项会被跳过并在结果中列出异常类型（材料/权限/时限/状态）及原因。"
              />
            </Form>
          </>
        ) : (
          <div>
            <Result
              status="success"
              title={`批量处理完成`}
              subTitle={
                <Space>
                  <Tag color="green" icon={<CheckCircleOutlined />}>
                    成功 {batchResult.success.length} 条
                  </Tag>
                  <Tag color="red" icon={<ExclamationCircleOutlined />}>
                    失败 {batchResult.failed.length} 条
                  </Tag>
                </Space>
              }
            />
            {batchResult.success.length > 0 && (
              <>
                <Divider orientation="left">成功项</Divider>
                <Row gutter={[8, 8]}>
                  {batchResult.success.map((s) => (
                    <Col key={s.leaseId}>
                      <Tag color="green">
                        {s.leaseNo} → {s.status}
                      </Tag>
                    </Col>
                  ))}
                </Row>
              </>
            )}
            {batchResult.failed.length > 0 && (
              <>
                <Divider orientation="left">
                  <span style={{ color: '#ff4d4f' }}>失败项（含异常类型与原因）</span>
                </Divider>
                <List
                  size="small"
                  bordered
                  dataSource={batchResult.failed}
                  renderItem={(item) => (
                    <List.Item
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 16
                      }}
                    >
                      <Space>
                        <Tag color="red">{item.leaseNo}</Tag>
                        <Tag color={item.exceptionType ? exceptionTypeColorMap[item.exceptionType] : 'default'}>
                          {item.exceptionType ? exceptionTypeTextMap[item.exceptionType] : '未知错误'}
                        </Tag>
                      </Space>
                      <span style={{ color: '#cf1322', textAlign: 'right' }}>{item.reason}</span>
                    </List.Item>
                  )}
                />
              </>
            )}
            {batchResult.failed.length === 0 && batchResult.success.length === 0 && <Empty description="无处理结果" />}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default LeaseList;
