import { useState, useEffect } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  message,
  Select,
  Input,
  Pagination,
} from 'antd';
import {
  ReloadOutlined,
  EyeOutlined,
  SyncOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type { ImportBatch, BatchStatus } from '@/types';
import { BatchStatusMap, BatchStatusColor } from '@/types';
import { getBatchList, retryBatch } from '@/api/import';

const BatchList = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ImportBatch[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState<string>();
  const [keyword, setKeyword] = useState('');

  const fetchList = async () => {
    setLoading(true);
    try {
      const result = await getBatchList({ page, pageSize });
      setData(result.list);
      setTotal(result.total);
    } catch (error) {
      console.error('获取批次列表失败:', error);
      message.error('获取批次列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [page, pageSize]);

  const handleRetry = async (id: number) => {
    try {
      const result = await retryBatch(id);
      message.success(`重试完成：成功 ${result.successCount} 条，失败 ${result.failCount} 条`);
      fetchList();
    } catch (error) {
      console.error('重试失败:', error);
      message.error('重试失败');
    }
  };

  const columns: ColumnsType<ImportBatch> = [
    {
      title: '批次号',
      dataIndex: 'batchNo',
      key: 'batchNo',
      width: 180,
      render: (text, record) => (
        <a onClick={() => navigate(`/import/batches/${record.id}`)}>{text}</a>
      ),
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      width: 120,
    },
    {
      title: '总数',
      dataIndex: 'totalCount',
      key: 'totalCount',
      width: 80,
    },
    {
      title: '成功',
      dataIndex: 'successCount',
      key: 'successCount',
      width: 80,
      render: (text) => <span style={{ color: '#52c41a' }}>{text}</span>,
    },
    {
      title: '失败',
      dataIndex: 'failCount',
      key: 'failCount',
      width: 80,
      render: (text) => <span style={{ color: '#ff4d4f' }}>{text}</span>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: BatchStatus) => (
        <Tag color={BatchStatusColor[status]}>
          {BatchStatusMap[status]}
        </Tag>
      ),
    },
    {
      title: '导入时间',
      dataIndex: 'importedAt',
      key: 'importedAt',
      width: 180,
    },
    {
      title: '导入人',
      dataIndex: 'importedBy',
      key: 'importedBy',
      width: 100,
    },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/import/batches/${record.id}`)}
          >
            详情
          </Button>
          {record.failCount > 0 && record.status === 'FAILED' && (
            <Button
              type="link"
              size="small"
              icon={<SyncOutlined />}
              onClick={() => handleRetry(record.id)}
            >
              重试
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const filteredData = data.filter((item) => {
    if (statusFilter && item.status !== statusFilter) return false;
    if (keyword && !item.batchNo.includes(keyword) && !item.source.includes(keyword)) return false;
    return true;
  });

  const handlePageChange = (page: number, pageSize: number) => {
    setPage(page);
    setPageSize(pageSize);
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/import')}>
            返回导入
          </Button>
          <Button icon={<ReloadOutlined />} onClick={fetchList}>
            刷新
          </Button>
          <Select
            placeholder="筛选状态"
            style={{ width: 150 }}
            allowClear
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'PROCESSING', label: '处理中' },
              { value: 'COMPLETED', label: '全部成功' },
              { value: 'FAILED', label: '部分失败' },
            ]}
          />
          <Input.Search
            placeholder="搜索批次号/来源"
            style={{ width: 250 }}
            allowClear
            onSearch={(value) => setKeyword(value)}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </Space>
      </Card>

      <Card>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={filteredData}
          scroll={{ x: 1000 }}
          pagination={false}
        />
        <div style={{ marginTop: 16, textAlign: 'right' }}>
          <Pagination
            current={page}
            pageSize={pageSize}
            total={total}
            onChange={handlePageChange}
            showSizeChanger
            showQuickJumper
            showTotal={(total) => `共 ${total} 条`}
          />
        </div>
      </Card>
    </div>
  );
};

export default BatchList;
