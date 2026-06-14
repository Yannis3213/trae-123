import { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Input,
  Select,
  Space,
  Tag,
  Card,
  Checkbox,
  Modal,
  message,
  Descriptions,
  List,
  Collapse,
} from 'antd';
import { PlusOutlined, SearchOutlined, EyeOutlined, CloseCircleOutlined, CheckCircleOutlined, DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type { HarvestRecord, HarvestStatus, BatchOperationResult } from '@/types';
import { HarvestStatusMap, HarvestStatusColor } from '@/types';
import { getHarvestList } from '@/api/harvest';
import { useUserStore } from '@/store/userStore';

const { Search } = Input;
const { Option } = Select;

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

const HarvestList = () => {
  const navigate = useNavigate();
  const { user } = useUserStore();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<HarvestRecord[]>([]);
  const [status, setStatus] = useState<HarvestStatus | undefined>();
  const [keyword, setKeyword] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [batchModalVisible, setBatchModalVisible] = useState(false);
  const [batchAction, setBatchAction] = useState<{ type: string; label: string }>({ type: '', label: '' });
  const [lastBatchResult, setLastBatchResult] = useState<BatchOperationResult | null>(null);
  const [batchResultExpanded, setBatchResultExpanded] = useState(true);

  useEffect(() => {
    loadData();
  }, [status, keyword, pagination.current, pagination.pageSize]);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await getHarvestList({
        status,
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
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => navigate(`/harvest/${record.id}`)}>
            详情
          </Button>
          {record.status === 'RETURNED' && user?.role === 'FIELD_ADMIN' && (
            <Button type="link" size="small" onClick={() => navigate(`/harvest/edit/${record.id}`)}>
              编辑
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const handleBatchAction = (type: string, label: string) => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    setBatchAction({ type, label });
    setBatchModalVisible(true);
  };

  const handleBatchConfirm = () => {
    message.success(`批量${batchAction.label}成功：${selectedRowKeys.length} 条记录`);
    setBatchModalVisible(false);
    setSelectedRowKeys([]);
    loadData();
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys) => setSelectedRowKeys(keys),
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Select
            placeholder="状态筛选"
            style={{ width: 150 }}
            allowClear
            value={status}
            onChange={(val) => {
              setStatus(val);
              setPagination((prev) => ({ ...prev, current: 1 }));
            }}
          >
            {Object.entries(HarvestStatusMap).map(([key, label]) => (
              <Option key={key} value={key}>
                {label}
              </Option>
            ))}
          </Select>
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
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => navigate('/harvest/new')}
          >
            新增记录
          </Button>
        </Space>
      </Card>

      {selectedRowKeys.length > 0 && (
        <Card style={{ marginBottom: 16, padding: '12px 0' }}>
          <Space>
            <span>已选择 {selectedRowKeys.length} 项</span>
            {user?.role === 'AGRONOMIST' && (
              <>
                <Button size="small" onClick={() => handleBatchAction('accept', '接单')}>
                  批量接单
                </Button>
                <Button size="small" onClick={() => handleBatchAction('pass', '验收通过')}>
                  批量验收通过
                </Button>
                <Button size="small" danger onClick={() => handleBatchAction('return', '退回')}>
                  批量退回
                </Button>
              </>
            )}
            {user?.role === 'DIRECTOR' && (
              <>
                <Button size="small" onClick={() => handleBatchAction('review', '复核通过')}>
                  批量复核通过
                </Button>
                <Button size="small" danger onClick={() => handleBatchAction('review_return', '复核退回')}>
                  批量复核退回
                </Button>
              </>
            )}
          </Space>
        </Card>
      )}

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
      </Card>

      <Modal
        title={`批量${batchAction.label}`}
        open={batchModalVisible}
        onOk={handleBatchConfirm}
        onCancel={() => setBatchModalVisible(false)}
        okText="确认"
        cancelText="取消"
      >
        <p>确定要对选中的 {selectedRowKeys.length} 条记录执行{batchAction.label}操作吗？</p>
      </Modal>
    </div>
  );
};

export default HarvestList;
