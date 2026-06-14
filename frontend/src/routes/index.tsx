import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  Table,
  Button,
  Form,
  Input,
  Select,
  DatePicker,
  Space,
  Tag,
  Card,
  Statistic,
  Row,
  Col,
  Tabs,
  Checkbox,
  message,
  Tooltip,
  Typography
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  EyeOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useAuth } from '../utils/auth';
import { exceptionOrdersApi } from '../utils/api';
import {
  STATUS_NAMES,
  STATUS_COLORS,
  EXCEPTION_TYPE_NAMES,
  EXCEPTION_LEVEL_NAMES,
  EXCEPTION_LEVEL_COLORS,
  DUE_STATUS_NAMES,
  DUE_STATUS_COLORS,
  DUE_STATUS,
  STATUS
} from '../utils/constants';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

interface ExceptionOrder {
  id: number;
  order_no: string;
  transport_order_no: string;
  customer_name: string;
  exception_type: string;
  exception_type_name: string;
  exception_level: string;
  exception_level_name: string;
  description: string;
  status: string;
  status_name: string;
  current_handler: string;
  creator_name: string;
  due_date: string;
  due_status: string;
  due_status_name: string;
  version: number;
  created_at: string;
  updated_at: string;
}

const ListPage: React.FC = () => {
  const [form] = Form.useForm();
  const { user, hasPermission, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ExceptionOrder[]>([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [selectedRows, setSelectedRows] = useState<ExceptionOrder[]>([]);
  const [statistics, setStatistics] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<string>('all');
  const [filters, setFilters] = useState<any>({});

  const navigateToLogin = () => navigate({ to: '/login' });

  useEffect(() => {
    if (!isAuthenticated) {
      navigateToLogin();
    }
  }, [isAuthenticated]);

  const fetchData = async (page = 1, pageSize = 20, extraFilters: any = {}) => {
    if (!isAuthenticated) return;

    setLoading(true);
    try {
      const due_status = activeTab === 'all' ? '' : activeTab;
      const params = {
        page,
        page_size: pageSize,
        ...filters,
        ...extraFilters,
        due_status
      };

      const response = await exceptionOrdersApi.list(params);
      setData(response.data.data);
      setPagination({
        current: page,
        pageSize,
        total: response.data.pagination.total
      });
    } catch (error: any) {
      message.error(error.response?.data?.error || '加载数据失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchStatistics = async () => {
    if (!isAuthenticated) return;

    try {
      const response = await exceptionOrdersApi.statistics();
      setStatistics(response.data);
    } catch (error) {
      console.error('获取统计数据失败');
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
      fetchStatistics();
    }
  }, [isAuthenticated, activeTab]);

  const handleSearch = (values: any) => {
    const formatted = {
      ...values,
      date_from: values.date_range?.[0]?.format('YYYY-MM-DD HH:mm:ss'),
      date_to: values.date_range?.[1]?.format('YYYY-MM-DD HH:mm:ss')
    };
    delete formatted.date_range;
    setFilters(formatted);
    fetchData(1, pagination.pageSize, formatted);
  };

  const handleReset = () => {
    form.resetFields();
    setFilters({});
    setActiveTab('all');
    fetchData(1, pagination.pageSize, {});
  };

  const handleTabChange = (key: string) => {
    setActiveTab(key);
    setSelectedRowKeys([]);
    setSelectedRows([]);
  };

  const handleTableChange = (p: any) => {
    fetchData(p.current, p.pageSize);
  };

  const goToDetail = (id: number) => {
    navigate({ to: '/orders/$id', params: { id: String(id) } });
  };

  const goToCreate = () => {
    navigate({ to: '/create' });
  };

  const goToBatch = () => {
    if (selectedRows.length === 0) {
      message.warning('请先选择要批量处理的单据');
      return;
    }
    navigate({
      to: '/batch',
      search: { ids: selectedRows.map(r => r.id).join(',') }
    });
  };

  const tabItems = [
    { key: 'all', label: '全部', count: pagination.total },
    { key: DUE_STATUS.NORMAL, label: `正常 (${statistics?.by_due?.normal || 0})` },
    { key: DUE_STATUS.WARNING, label: `临期 (${statistics?.by_due?.warning || 0})` },
    { key: DUE_STATUS.OVERDUE, label: `逾期 (${statistics?.by_due?.overdue || 0})` }
  ];

  const columns = [
    {
      title: '异常单号',
      dataIndex: 'order_no',
      width: 180,
      render: (text: string, record: ExceptionOrder) => (
        <a onClick={() => goToDetail(record.id)} style={{ fontFamily: 'monospace' }}>
          {text}
        </a>
      )
    },
    {
      title: '运输单号',
      dataIndex: 'transport_order_no',
      width: 160,
      render: (text: string) => <Text code>{text}</Text>
    },
    {
      title: '客户名称',
      dataIndex: 'customer_name',
      width: 180,
      ellipsis: true
    },
    {
      title: '异常类型',
      dataIndex: 'exception_type_name',
      width: 100,
      render: (text: string) => <Tag color="blue">{text}</Tag>
    },
    {
      title: '紧急程度',
      dataIndex: 'exception_level_name',
      width: 80,
      render: (text: string, record: ExceptionOrder) => (
        <Tag color={EXCEPTION_LEVEL_COLORS[record.exception_level]}>{text}</Tag>
      )
    },
    {
      title: '当前状态',
      dataIndex: 'status_name',
      width: 100,
      render: (text: string, record: ExceptionOrder) => (
        <Tag color={STATUS_COLORS[record.status]}>{text}</Tag>
      )
    },
    {
      title: '到期预警',
      dataIndex: 'due_status_name',
      width: 80,
      render: (text: string, record: ExceptionOrder) => {
        const iconMap: Record<string, React.ReactNode> = {
          [DUE_STATUS.NORMAL]: <CheckCircleOutlined />,
          [DUE_STATUS.WARNING]: <ClockCircleOutlined />,
          [DUE_STATUS.OVERDUE]: <WarningOutlined />
        };
        return (
          <Tag icon={iconMap[record.due_status]} color={DUE_STATUS_COLORS[record.due_status]}>
            {text}
          </Tag>
        );
      }
    },
    {
      title: '要求完成日期',
      dataIndex: 'due_date',
      width: 170,
      render: (text: string) => dayjs(text).format('YYYY-MM-DD HH:mm')
    },
    {
      title: '当前处理人',
      dataIndex: 'current_handler',
      width: 100,
      render: (text: string) => text || '-'
    },
    {
      title: '创建人',
      dataIndex: 'creator_name',
      width: 90
    },
    {
      title: '操作',
      key: 'actions',
      width: 100,
      fixed: 'right' as const,
      render: (_: any, record: ExceptionOrder) => (
        <Space>
          <Tooltip title="查看详情">
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => goToDetail(record.id)}
            />
          </Tooltip>
        </Space>
      )
    }
  ];

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys: React.Key[], rows: ExceptionOrder[]) => {
      setSelectedRowKeys(keys);
      setSelectedRows(rows);
    },
    getCheckboxProps: (record: ExceptionOrder) => ({
      disabled: record.status === STATUS.CLOSED
    })
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={3} style={{ margin: 0 }}>
          <FileTextOutlined /> 运输异常单列表
        </Title>
        <Space>
          {hasPermission('create') && (
            <Button type="primary" icon={<PlusOutlined />} onClick={goToCreate}>
              新增异常单
            </Button>
          )}
          <Button icon={<ReloadOutlined />} onClick={() => { fetchData(); fetchStatistics(); }}>
            刷新
          </Button>
          {selectedRows.length > 0 && (
            <Button type="primary" danger onClick={goToBatch}>
              批量处理 ({selectedRows.length})
            </Button>
          )}
        </Space>
      </div>

      {statistics && (
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={6}>
            <Card bordered={false} style={{ background: '#f0f5ff', borderRadius: 8 }}>
              <Statistic
                title="异常单总数"
                value={statistics.total}
                prefix={<FileTextOutlined style={{ color: '#1677ff' }} />}
                valueStyle={{ color: '#1677ff' }}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card bordered={false} style={{ background: '#fff7e6', borderRadius: 8 }}>
              <Statistic
                title="临期待处理"
                value={statistics.by_due?.warning || 0}
                prefix={<ClockCircleOutlined style={{ color: '#fa8c16' }} />}
                valueStyle={{ color: '#fa8c16' }}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card bordered={false} style={{ background: '#fff1f0', borderRadius: 8 }}>
              <Statistic
                title="逾期需处理"
                value={statistics.by_due?.overdue || 0}
                prefix={<WarningOutlined style={{ color: '#f5222d' }} />}
                valueStyle={{ color: '#f5222d' }}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card bordered={false} style={{ background: '#f6ffed', borderRadius: 8 }}>
              <Statistic
                title="已关闭"
                value={statistics.by_status?.closed || 0}
                prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                valueStyle={{ color: '#52c41a' }}
              />
            </Card>
          </Col>
        </Row>
      )}

      <Card style={{ marginBottom: 16 }}>
        <Form
          form={form}
          layout="inline"
          onFinish={handleSearch}
          style={{ flexWrap: 'wrap', gap: 12 }}
        >
          <Form.Item name="keyword" label="关键词">
            <Input placeholder="单号/客户/描述" style={{ width: 200 }} allowClear />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select placeholder="全部" allowClear style={{ width: 120 }}>
              {Object.entries(STATUS_NAMES).map(([value, label]) => (
                <Select.Option key={value} value={value}>{label}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="exception_type" label="异常类型">
            <Select placeholder="全部" allowClear style={{ width: 120 }}>
              {Object.entries(EXCEPTION_TYPE_NAMES).map(([value, label]) => (
                <Select.Option key={value} value={value}>{label}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="exception_level" label="紧急程度">
            <Select placeholder="全部" allowClear style={{ width: 100 }}>
              {Object.entries(EXCEPTION_LEVEL_NAMES).map(([value, label]) => (
                <Select.Option key={value} value={value}>{label}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="date_range" label="创建日期">
            <RangePicker />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>查询</Button>
              <Button onClick={handleReset}>重置</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Card>
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={tabItems}
          style={{ marginBottom: 16 }}
        />
        <Table
          rowSelection={rowSelection}
          columns={columns}
          dataSource={data}
          rowKey="id"
          loading={loading}
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`
          }}
          onChange={handleTableChange}
          scroll={{ x: 1400 }}
        />
      </Card>
    </div>
  );
};

export const Route = createFileRoute('/')({
  component: ListPage
});
