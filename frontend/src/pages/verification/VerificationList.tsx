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
  message,
  List,
  Result,
  Descriptions,
  Collapse,
} from 'antd';
import { SearchOutlined, EyeOutlined, CheckCircleOutlined, CloseCircleOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type { HarvestRecord, HarvestStatus, BatchOperationResult } from '@/types';
import { HarvestStatusMap, HarvestStatusColor } from '@/types';
import { getHarvestList, acceptHarvest, batchAccept, batchPass, batchReject } from '@/api/harvest';
import ExceptionReasonSelector, {
  type ExceptionReasonFormValues,
} from '@/components/ExceptionReasonSelector';

const { Search } = Input;
const { TabPane } = Tabs;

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

const VerificationList = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('pending');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<HarvestRecord[]>([]);
  const [keyword, setKeyword] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [batchResultModalVisible, setBatchResultModalVisible] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchOperationResult | null>(null);
  const [batchOperationName, setBatchOperationName] = useState('');
  const [batchPassModalVisible, setBatchPassModalVisible] = useState(false);
  const [batchPassRemark, setBatchPassRemark] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastBatchResult, setLastBatchResult] = useState<BatchOperationResult | null>(null);
  const [batchResultExpanded, setBatchResultExpanded] = useState(true);

  useEffect(() => {
    loadData();
  }, [activeTab, keyword, pagination.current, pagination.pageSize]);

  const loadData = async () => {
    setLoading(true);
    try {
      const status = activeTab === 'pending' ? 'PENDING' : 'ACCEPTED';
      const result = await getHarvestList({
        status: status as HarvestStatus,
        keyword,
        page: pagination.current,
        pageSize: pagination.pageSize,
      });
      setData(result.list);
      setPagination((prev) => ({ ...prev, total: result.total }));
    } catch (error) {
      console.error('加载数据失败:', error);
    } finally {
      setLoading(false);
    }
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
        <Tag color={HarvestStatusColor[val]}>{HarvestStatusMap[val]}</Tag>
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
      width: 150,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => navigate(`/verification/${record.id}`)}>
            详情
          </Button>
          {activeTab === 'pending' && (
            <Button type="link" size="small" onClick={() => handleSingleAccept(record.id as number)}>
              接单
            </Button>
          )}
          {activeTab === 'accepted' && (
            <Button type="link" size="small" danger onClick={() => {
              setSelectedRowKeys([record.id]);
              setReturnModalVisible(true);
            }}>
              退回
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const handleSingleAccept = async (id: number) => {
    Modal.confirm({
      title: '确认接单',
      content: '确定要接取这条采收记录吗？',
      onOk: async () => {
        try {
          await acceptHarvest(id);
          message.success('接单成功');
          loadData();
        } catch (error) {
          console.error('接单失败:', error);
        }
      },
    });
  };

  const handleBatchAccept = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    Modal.confirm({
      title: '确认批量接单',
      content: `确定要对选中的 ${selectedRowKeys.length} 条记录执行接单操作吗？`,
      onOk: async () => {
        setSubmitting(true);
        try {
          const ids = selectedRowKeys.map(Number);
          const result = await batchAccept(ids);
          setBatchOperationName('批量接单');
          setBatchResult(result);
          setLastBatchResult(result);
          setBatchResultExpanded(true);
          setBatchResultModalVisible(true);
          setSelectedRowKeys([]);
          loadData();
        } catch (error) {
          console.error('批量接单失败:', error);
        } finally {
          setSubmitting(false);
        }
      },
    });
  };

  const handleBatchPassClick = () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    setBatchPassRemark('');
    setBatchPassModalVisible(true);
  };

  const handleBatchPassConfirm = async () => {
    setSubmitting(true);
    try {
      const ids = selectedRowKeys.map(Number);
      const result = await batchPass({
        recordIds: ids,
        remark: batchPassRemark || '批量验收通过',
      });
      setBatchOperationName('批量验收通过');
      setBatchResult(result);
      setLastBatchResult(result);
      setBatchResultExpanded(true);
      setBatchResultModalVisible(true);
      setBatchPassModalVisible(false);
      setSelectedRowKeys([]);
      loadData();
    } catch (error) {
      console.error('批量验收通过失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchReturn = () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    setReturnModalVisible(true);
  };

  const handleReturnConfirm = async (values: ExceptionReasonFormValues) => {
    setSubmitting(true);
    try {
      const ids = selectedRowKeys.map(Number);
      const result = await batchReject({
        recordIds: ids,
        exceptionType: values.exceptionType,
        reason: values.reason,
        remark: values.remark,
      });
      setBatchOperationName('批量退回');
      setBatchResult(result);
      setLastBatchResult(result);
      setBatchResultExpanded(true);
      setReturnModalVisible(false);
      setBatchResultModalVisible(true);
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
  };

  const renderBatchResult = () => {
    if (!batchResult) return null;
    const { total, successCount, failCount, results } = batchResult;

    return (
      <div>
        <Descriptions bordered column={3} style={{ marginBottom: 16 }} size="small">
          <Descriptions.Item label="操作总数">{total}</Descriptions.Item>
          <Descriptions.Item label="成功数">
            <span style={{ color: '#52c41a' }}>{successCount}</span>
          </Descriptions.Item>
          <Descriptions.Item label="失败数">
            <span style={{ color: '#ff4d4f' }}>{failCount}</span>
          </Descriptions.Item>
        </Descriptions>
        <div style={{ maxHeight: 400, overflowY: 'auto' }}>
          <List
            dataSource={results}
            renderItem={(item) => (
              <List.Item
                key={item.recordId}
                style={{
                  padding: '12px 16px',
                  borderBottom: '1px solid #f0f0f0',
                }}
              >
                <List.Item.Meta
                  avatar={
                    item.success ? (
                      <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 20 }} />
                    ) : (
                      <CloseCircleOutlined style={{ color: '#ff4d4f', fontSize: 20 }} />
                    )
                  }
                  title={
                    <Space>
                      <span>{item.recordNo || `记录#${item.recordId}`}</span>
                      <Tag color={item.success ? 'success' : 'error'}>
                        {item.success ? '成功' : '失败'}
                      </Tag>
                    </Space>
                  }
                  description={
                    <Space direction="vertical" size={0}>
                      {item.fromStatus && item.toStatus && (
                        <span>状态：{HarvestStatusMap[item.fromStatus as HarvestStatus] || item.fromStatus} → {HarvestStatusMap[item.toStatus as HarvestStatus] || item.toStatus}</span>
                      )}
                      <span style={{ color: item.success ? '#666' : '#ff4d4f' }}>
                        {item.message}
                      </span>
                    </Space>
                  }
                />
              </List.Item>
            )}
          />
        </div>
      </div>
    );
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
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
        </Space>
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
        <Tabs activeKey={activeTab} onChange={(key) => {
          setActiveTab(key);
          setSelectedRowKeys([]);
        }}>
          <TabPane tab="待接单" key="pending">
            {selectedRowKeys.length > 0 && (
              <div style={{ marginBottom: 16, padding: '12px 16px', background: '#e6f7ff', borderRadius: 4 }}>
                <Space>
                  <span>已选择 <strong style={{ color: '#1890ff' }}>{selectedRowKeys.length}</strong> 项</span>
                  <Button size="small" type="primary" onClick={handleBatchAccept}>
                    批量接单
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
                onChange: (page, pageSize) => setPagination({ ...pagination, current: page, pageSize }),
              }}
              scroll={{ x: 1000 }}
            />
          </TabPane>
          <TabPane tab="已接单" key="accepted">
            {selectedRowKeys.length > 0 && (
              <div style={{ marginBottom: 16, padding: '12px 16px', background: '#e6f7ff', borderRadius: 4 }}>
                <Space>
                  <span>已选择 <strong style={{ color: '#1890ff' }}>{selectedRowKeys.length}</strong> 项</span>
                  <Button size="small" type="primary" onClick={handleBatchPassClick}>
                    批量验收通过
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
                onChange: (page, pageSize) => setPagination({ ...pagination, current: page, pageSize }),
              }}
              scroll={{ x: 1000 }}
            />
          </TabPane>
        </Tabs>
      </Card>

      <Modal
        title="批量验收通过"
        open={batchPassModalVisible}
        onOk={handleBatchPassConfirm}
        onCancel={() => setBatchPassModalVisible(false)}
        okText="确认验收通过"
        cancelText="取消"
        confirmLoading={submitting}
        width={480}
      >
        <div style={{ marginBottom: 12 }}>
          共选择 <strong style={{ color: '#1890ff' }}>{selectedRowKeys.length}</strong> 条记录进行批量验收
        </div>
        <div>
          <label style={{ display: 'block', marginBottom: 4 }}>验收备注</label>
          <Input.TextArea
            value={batchPassRemark}
            onChange={(e) => setBatchPassRemark(e.target.value)}
            rows={3}
            placeholder="请填写验收备注（选填）"
            maxLength={200}
            showCount
          />
        </div>
      </Modal>

      <ExceptionReasonSelector
        open={returnModalVisible}
        title={selectedRowKeys.length > 1 ? '批量退回补正' : '退回补正'}
        okText="确认退回"
        onOk={handleReturnConfirm}
        onCancel={() => setReturnModalVisible(false)}
        confirmLoading={submitting}
      />

      <Modal
        title={`${batchOperationName} - 操作结果`}
        open={batchResultModalVisible}
        onCancel={() => {
          setBatchResultModalVisible(false);
          setBatchResult(null);
        }}
        footer={[
          <Button key="close" type="primary" onClick={() => {
            setBatchResultModalVisible(false);
            setBatchResult(null);
          }}>
            关闭
          </Button>,
        ]}
        width={720}
      >
        {batchResult && (
          batchResult.failCount === 0 ? (
            <Result
              status="success"
              title={`${batchOperationName}全部成功`}
              subTitle={`共 ${batchResult.total} 条记录，成功 ${batchResult.successCount} 条`}
              extra={renderBatchResult()}
            />
          ) : batchResult.successCount === 0 ? (
            <Result
              status="error"
              title={`${batchOperationName}全部失败`}
              subTitle={`共 ${batchResult.total} 条记录，失败 ${batchResult.failCount} 条`}
              extra={renderBatchResult()}
            />
          ) : (
            <Result
              status="warning"
              title={`${batchOperationName}部分成功`}
              subTitle={`共 ${batchResult.total} 条记录，成功 ${batchResult.successCount} 条，失败 ${batchResult.failCount} 条`}
              extra={renderBatchResult()}
            />
          )
        )}
      </Modal>
    </div>
  );
};

export default VerificationList;
