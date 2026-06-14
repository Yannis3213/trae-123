import { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Input,
  Tabs,
  Tag,
  Card,
  Space,
  Modal,
  Form,
  message,
  Descriptions,
  Collapse,
  List,
} from 'antd';
import { SearchOutlined, EyeOutlined, CheckCircleOutlined, CloseCircleOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type {
  HarvestRecord,
  HarvestStatus,
  BatchOperationResult,
} from '@/types';
import {
  HarvestStatusMap,
  HarvestStatusColor,
} from '@/types';
import {
  getHarvestList,
  batchReview,
  batchReviewReject,
} from '@/api/harvest';
import ExceptionReasonSelector, {
  type ExceptionReasonFormValues,
} from '@/components/ExceptionReasonSelector';
import dayjs from 'dayjs';

const { Search } = Input;
const { TabPane } = Tabs;
const { TextArea } = Input;

const renderCurrentHandlerCell = (record: HarvestRecord) => {
  const status = record.status;
  const handler = record.currentHandler;

  if (status === 'PENDING') {
    if (!handler) {
      return <span style={{ color: '#999' }}>待分配</span>;
    }
    return <span>{handler}</span>;
  }
  if (status === 'ACCEPTED') {
    return <span>农技员: {handler}</span>;
  }
  if (status === 'LACK_OF_MATERIAL' || status === 'OVERDUE') {
    return <span style={{ color: '#fa8c16' }}>农技员: {handler}(异常中)</span>;
  }
  if (status === 'PASSED') {
    return <span style={{ color: '#1890ff' }}>待主任复核</span>;
  }
  if (status === 'RETURNED') {
    return <span style={{ color: '#ff4d4f' }}>退回: {handler}</span>;
  }
  if (status === 'REVIEWED' || status === 'ARCHIVED') {
    return <span style={{ color: '#52c41a' }}>已完成</span>;
  }
  return <span>{handler || '-'}</span>;
};

const ReviewList = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('pending');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<HarvestRecord[]>([]);
  const [keyword, setKeyword] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [batchPassModalVisible, setBatchPassModalVisible] = useState(false);
  const [batchReturnModalVisible, setBatchReturnModalVisible] = useState(false);
  const [resultModalVisible, setResultModalVisible] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchOperationResult | null>(null);
  const [batchPassForm] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [lastBatchResult, setLastBatchResult] = useState<BatchOperationResult | null>(null);
  const [batchResultExpanded, setBatchResultExpanded] = useState(true);

  useEffect(() => {
    loadData();
  }, [activeTab, keyword, pagination.current, pagination.pageSize]);

  const loadData = async () => {
    setLoading(true);
    try {
      let status: HarvestStatus | undefined;
      if (activeTab === 'pending') {
        status = 'PASSED';
      }
      const result = await getHarvestList({
        status,
        keyword,
        page: pagination.current,
        pageSize: pagination.pageSize,
      });
      let list = result.list;
      if (activeTab === 'reviewed') {
        list = list.filter((item) => item.status === 'REVIEWED' || item.status === 'ARCHIVED');
      }
      setData(list);
      setPagination((prev) => ({ ...prev, total: result.total }));
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const isAbnormalStatus = (status: HarvestStatus): boolean => {
    return ['LACK_OF_MATERIAL', 'OVERDUE', 'RETURNED'].includes(status);
  };

  const getStatusTagColor = (status: HarvestStatus): string => {
    if (isAbnormalStatus(status)) {
      return status === 'OVERDUE' ? 'orange' : 'red';
    }
    return HarvestStatusColor[status];
  };

  const columns: ColumnsType<HarvestRecord> = [
    {
      title: '记录编号',
      dataIndex: 'recordNo',
      key: 'recordNo',
      width: 140,
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      width: 150,
    },
    {
      title: '作物类型',
      dataIndex: 'cropType',
      key: 'cropType',
      width: 100,
    },
    {
      title: '采收日期',
      dataIndex: 'harvestDate',
      key: 'harvestDate',
      width: 120,
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
      width: 120,
      render: (val: number, record) => `${val} ${record.unit}`,
    },
    {
      title: '田块位置',
      dataIndex: 'fieldLocation',
      key: 'fieldLocation',
      width: 100,
    },
    {
      title: '当前处理人',
      dataIndex: 'currentHandler',
      key: 'currentHandler',
      width: 140,
      render: (_, record) => renderCurrentHandlerCell(record),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (val: HarvestStatus) => (
        <Tag
          color={getStatusTagColor(val)}
          style={{
            fontWeight: isAbnormalStatus(val) ? 'bold' : 'normal',
          }}
        >
          {isAbnormalStatus(val) && '⚠️ '}
          {HarvestStatusMap[val]}
        </Tag>
      ),
    },
    {
      title: '版本',
      dataIndex: 'version',
      key: 'version',
      width: 70,
      render: (val: number) => <Tag color="purple">V{val}</Tag>,
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/review/${record.id}`)}
          >
            详情
          </Button>
        </Space>
      ),
    },
  ];

  const handleBatchPass = () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    batchPassForm.resetFields();
    setBatchPassModalVisible(true);
  };

  const handleBatchPassConfirm = async () => {
    try {
      const values = await batchPassForm.validateFields();
      const ids = selectedRowKeys.map(Number);
      setSubmitting(true);
      const result = await batchReview({
        recordIds: ids,
        remark: values.remark,
      });
      setBatchResult(result);
      setLastBatchResult(result);
      setBatchResultExpanded(true);
      setBatchPassModalVisible(false);
      setResultModalVisible(true);
      setSelectedRowKeys([]);
      loadData();
    } catch (error) {
      if ((error as any)?.errorFields) {
        return;
      }
      console.error('批量复核通过失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchReturn = () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    setBatchReturnModalVisible(true);
  };

  const handleBatchReturnConfirm = async (values: ExceptionReasonFormValues) => {
    try {
      const ids = selectedRowKeys.map(Number);
      setSubmitting(true);
      const result = await batchReviewReject({
        recordIds: ids,
        exceptionType: values.exceptionType,
        reason: values.reason,
        remark: values.remark,
      });
      setBatchResult(result);
      setLastBatchResult(result);
      setBatchResultExpanded(true);
      setBatchReturnModalVisible(false);
      setResultModalVisible(true);
      setSelectedRowKeys([]);
      loadData();
    } catch (error) {
      console.error('批量退回失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys) => setSelectedRowKeys(keys),
    getCheckboxProps: (record: HarvestRecord) => ({
      disabled: record.status !== 'PASSED',
    }),
  };

  const renderResultDetail = () => {
    if (!batchResult) return null;

    return (
      <div>
        <Descriptions bordered column={2} size="small" style={{ marginBottom: 16 }}>
          <Descriptions.Item label="总记录数">{batchResult.total}</Descriptions.Item>
          <Descriptions.Item label="成功数量">
            <span style={{ color: '#52c41a', fontWeight: 'bold' }}>
              {batchResult.successCount}
            </span>
          </Descriptions.Item>
          <Descriptions.Item label="失败数量">
            <span style={{ color: '#ff4d4f', fontWeight: 'bold' }}>
              {batchResult.failCount}
            </span>
          </Descriptions.Item>
          <Descriptions.Item label="成功率">
            {batchResult.total > 0
              ? ((batchResult.successCount / batchResult.total) * 100).toFixed(1) + '%'
              : '-'}
          </Descriptions.Item>
        </Descriptions>

        <div style={{ maxHeight: 400, overflowY: 'auto' }}>
          {batchResult.results.map((item, index) => (
            <Card
              key={index}
              size="small"
              style={{
                marginBottom: 8,
                borderLeft: `4px solid ${item.success ? '#52c41a' : '#ff4d4f'}`,
              }}
            >
              <Space direction="vertical" size="small" style={{ width: '100%' }}>
                <Space>
                  <Tag color={item.success ? 'green' : 'red'}>
                    {item.success ? '成功' : '失败'}
                  </Tag>
                  <span style={{ fontWeight: 'bold' }}>
                    {item.recordNo || `记录ID: ${item.recordId}`}
                  </span>
                </Space>
                {item.fromStatus && item.toStatus && (
                  <span style={{ color: '#666', fontSize: 12 }}>
                    状态变更: {HarvestStatusMap[item.fromStatus as HarvestStatus] || item.fromStatus}{' '}
                    →{' '}
                    {HarvestStatusMap[item.toStatus as HarvestStatus] || item.toStatus}
                  </span>
                )}
                <span
                  style={{
                    color: item.success ? '#52c41a' : '#ff4d4f',
                    fontSize: 12,
                  }}
                >
                  {item.message}
                </span>
              </Space>
            </Card>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Search
          placeholder="搜索编号/标题/处理人"
          style={{ width: 280 }}
          allowClear
          enterButton={<SearchOutlined />}
          onSearch={(val) => {
            setKeyword(val);
            setPagination((prev) => ({ ...prev, current: 1 }));
          }}
        />
      </Card>

      {lastBatchResult && (
        <Card style={{ marginBottom: 16 }} size="small"
          title={
            <Space>
              <span>最近批量操作结果</span>
              <Tag color="blue">总 {lastBatchResult.total}</Tag>
              <Tag color="green">成功 {lastBatchResult.successCount}</Tag>
              <Tag color="red">失败 {lastBatchResult.failCount}</Tag>
            </Space>
          }
          extra={
            <Button
              type="text"
              size="small"
              icon={<DeleteOutlined />}
              onClick={() => setLastBatchResult(null)}
            >
              清除
            </Button>
          }
        >
          <Collapse
            activeKey={batchResultExpanded ? ['details'] : []}
            onChange={(keys) => setBatchResultExpanded(Array.isArray(keys) && keys.length > 0)}
            ghost
          >
            <Collapse.Panel header="查看详细结果" key="details">
              <List
                size="small"
                dataSource={lastBatchResult.results}
                renderItem={(item) => (
                  <List.Item>
                    <List.Item.Meta
                      avatar={
                        item.success ? (
                          <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 18 }} />
                        ) : (
                          <CloseCircleOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />
                        )
                      }
                      title={
                        <Space>
                          <span style={{ fontWeight: 'bold' }}>{item.recordNo || `#${item.recordId}`}</span>
                          <Tag color={item.success ? 'success' : 'error'}>
                            {item.success ? '成功' : '失败'}
                          </Tag>
                        </Space>
                      }
                      description={
                        <Space direction="vertical" size={0}>
                          {item.fromStatus && item.toStatus && (
                            <span style={{ color: '#666', fontSize: 12 }}>
                              {HarvestStatusMap[item.fromStatus as HarvestStatus] || item.fromStatus} → {HarvestStatusMap[item.toStatus as HarvestStatus] || item.toStatus}
                            </span>
                          )}
                          <span style={{ color: item.success ? '#666' : '#ff4d4f', fontSize: 12 }}>
                            {item.message}
                          </span>
                        </Space>
                      }
                    />
                  </List.Item>
                )}
              />
            </Collapse.Panel>
          </Collapse>
        </Card>
      )}

      <Card>
        <Tabs activeKey={activeTab} onChange={setActiveTab}>
          <TabPane tab="待复核" key="pending">
            {selectedRowKeys.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <Space>
                  <span>已选择 {selectedRowKeys.length} 项</span>
                  <Button size="small" type="primary" onClick={handleBatchPass}>
                    批量复核通过
                  </Button>
                  <Button size="small" danger onClick={handleBatchReturn}>
                    批量退回
                  </Button>
                </Space>
              </div>
            )}
            <Table
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={data}
              rowSelection={rowSelection}
              pagination={{
                ...pagination,
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 条记录`,
                onChange: (page, pageSize) =>
                  setPagination({ ...pagination, current: page, pageSize }),
              }}
              scroll={{ x: 1000 }}
            />
          </TabPane>
          <TabPane tab="已复核" key="reviewed">
            <Table
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={data}
              pagination={{
                ...pagination,
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 条记录`,
                onChange: (page, pageSize) =>
                  setPagination({ ...pagination, current: page, pageSize }),
              }}
              scroll={{ x: 1000 }}
            />
          </TabPane>
        </Tabs>
      </Card>

      <Modal
        title="批量复核通过"
        open={batchPassModalVisible}
        onOk={handleBatchPassConfirm}
        onCancel={() => setBatchPassModalVisible(false)}
        okText="确认"
        cancelText="取消"
        confirmLoading={submitting}
        width={500}
      >
        <p style={{ marginBottom: 16 }}>
          确定要对选中的 <strong>{selectedRowKeys.length}</strong> 条记录执行复核通过操作吗？
        </p>
        <Form form={batchPassForm} layout="vertical">
          <Form.Item
            label="复核备注"
            name="remark"
            rules={[{ max: 200, message: '备注不能超过200个字符' }]}
          >
            <TextArea
              rows={3}
              placeholder="请填写复核备注（选填）"
              showCount
              maxLength={200}
            />
          </Form.Item>
        </Form>
      </Modal>

      <ExceptionReasonSelector
        open={batchReturnModalVisible}
        title="批量退回"
        okText="确认退回"
        onOk={handleBatchReturnConfirm}
        onCancel={() => setBatchReturnModalVisible(false)}
        confirmLoading={submitting}
      />

      <Modal
        title="批量操作结果"
        open={resultModalVisible}
        onOk={() => setResultModalVisible(false)}
        onCancel={() => setResultModalVisible(false)}
        okText="确定"
        cancelButtonProps={{ style: { display: 'none' } }}
        width={600}
      >
        {renderResultDetail()}
      </Modal>
    </div>
  );
};

export default ReviewList;
