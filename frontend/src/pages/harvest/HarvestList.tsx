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
} from 'antd';
import { PlusOutlined, SearchOutlined, EyeOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type { HarvestRecord, HarvestStatus } from '@/types';
import { HarvestStatusMap, HarvestStatusColor } from '@/types';
import { getHarvestList } from '@/api/harvest';
import { useUserStore } from '@/store/userStore';

const { Search } = Input;
const { Option } = Select;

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
      width: 100,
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
