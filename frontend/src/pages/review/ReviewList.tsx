import { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Input,
  Tabs,
  Tag,
  Card,
  Space,
  Checkbox,
  Modal,
  Form,
  message,
} from 'antd';
import { SearchOutlined, EyeOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type { HarvestRecord, HarvestStatus } from '@/types';
import { HarvestStatusMap, HarvestStatusColor } from '@/types';
import { getHarvestList, reviewHarvest, rejectHarvest } from '@/api/harvest';
import { batchChangeStatus } from '@/api/import';

const { Search } = Input;
const { TabPane } = Tabs;
const { TextArea } = Input;

const ReviewList = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('pending');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<HarvestRecord[]>([]);
  const [keyword, setKeyword] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [returnForm] = Form.useForm();
  const [batchModalVisible, setBatchModalVisible] = useState(false);
  const [batchType, setBatchType] = useState('');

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
        list = list.filter(item => item.status === 'REVIEWED' || item.status === 'ARCHIVED');
      }
      setData(list);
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
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => navigate(`/review/${record.id}`)}>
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
    setBatchType('pass');
    setBatchModalVisible(true);
  };

  const handleBatchReturn = () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择记录');
      return;
    }
    setReturnModalVisible(true);
  };

  const handleBatchConfirm = async () => {
    try {
      const ids = selectedRowKeys.map(Number);
      await batchChangeStatus(ids, 'REVIEWED', '批量复核通过');
      message.success(`批量复核通过成功：${selectedRowKeys.length} 条记录`);
      setBatchModalVisible(false);
      setSelectedRowKeys([]);
      loadData();
    } catch (error) {
      console.error('批量操作失败:', error);
    }
  };

  const handleReturnConfirm = async () => {
    try {
      const values = await returnForm.validateFields();
      const ids = selectedRowKeys.map(Number);
      if (ids.length === 1) {
        await rejectHarvest(ids[0], 'OTHER', '复核退回', values.remark);
      } else {
        await batchChangeStatus(ids, 'RETURNED', values.remark);
      }
      message.success('退回成功');
      setReturnModalVisible(false);
      returnForm.resetFields();
      setSelectedRowKeys([]);
      loadData();
    } catch (error) {
      console.error('退回失败:', error);
    }
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys) => setSelectedRowKeys(keys),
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
                onChange: (page, pageSize) => setPagination({ ...pagination, current: page, pageSize }),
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
                onChange: (page, pageSize) => setPagination({ ...pagination, current: page, pageSize }),
              }}
              scroll={{ x: 1000 }}
            />
          </TabPane>
        </Tabs>
      </Card>

      <Modal
        title="批量复核通过"
        open={batchModalVisible}
        onOk={handleBatchConfirm}
        onCancel={() => setBatchModalVisible(false)}
        okText="确认"
        cancelText="取消"
      >
        <p>确定要对选中的 {selectedRowKeys.length} 条记录执行复核通过操作吗？</p>
      </Modal>

      <Modal
        title="退回"
        open={returnModalVisible}
        onOk={handleReturnConfirm}
        onCancel={() => {
          setReturnModalVisible(false);
          returnForm.resetFields();
        }}
        okText="确认退回"
        cancelText="取消"
      >
        <Form form={returnForm} layout="vertical">
          <Form.Item
            label="退回原因"
            name="remark"
            rules={[{ required: true, message: '请填写退回原因' }]}
          >
            <TextArea rows={4} placeholder="请详细说明退回原因" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ReviewList;
