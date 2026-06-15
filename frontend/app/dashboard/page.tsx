'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Table,
  Card,
  Form,
  Input,
  Select,
  Button,
  Space,
  Tag,
  Statistic,
  Row,
  Col,
  Typography,
  Checkbox,
  message,
  Modal,
} from 'antd';
import {
  SearchOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  PlayCircleOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import AppLayout from '@/components/AppLayout';
import WarningQueuePanel from '@/components/WarningQueuePanel';
import BatchProcessModal from '@/components/BatchProcessModal';
import { useAuth } from '@/lib/auth';
import {
  ContractReviewListItem,
  STATUS_LABELS,
  STAGE_LABELS,
  STATUS_COLORS,
  WARNING_STATUS_COLORS,
  WarningStatus,
  Role,
} from '@/lib/types';
import { contractApi, authApi } from '@/lib/api';
import dayjs from 'dayjs';

const { Title } = Typography;
const { Option } = Select;

export default function DashboardPage() {
  const { user, loading: authLoading, roleVersion } = useAuth();
  const router = useRouter();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ContractReviewListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10 });
  const [selectedRows, setSelectedRows] = useState<ContractReviewListItem[]>([]);
  const [batchModalVisible, setBatchModalVisible] = useState(false);
  const [statistics, setStatistics] = useState<any>(null);
  const [warningVersion, setWarningVersion] = useState(0);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  const loadData = async (values?: any) => {
    if (!user) return;
    setLoading(true);
    try {
      const params = {
        page: pagination.current,
        page_size: pagination.pageSize,
        ...values,
      };
      const response = await contractApi.list(params);
      setData(response.data.items);
      setTotal(response.data.total);
      if (response.data.statistics) {
        setStatistics(response.data.statistics);
      }
    } catch (error: any) {
      message.error(error.response?.data?.detail || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const loadAllData = (values?: any) => {
    loadData(values);
    setWarningVersion((v) => v + 1);
  };

  useEffect(() => {
    if (user) {
      loadAllData();
    }
  }, [user, roleVersion, pagination.current, pagination.pageSize]);

  const handleSearch = (values: any) => {
    setPagination({ ...pagination, current: 1 });
    loadAllData(values);
  };

  const handleReset = () => {
    form.resetFields();
    setPagination({ current: 1, pageSize: 10 });
    loadAllData();
  };

  const handleBatchProcess = () => {
    if (selectedRows.length === 0) {
      message.warning('请先选择要处理的单据');
      return;
    }
    setBatchModalVisible(true);
  };

  const handleBatchSuccess = (successfulIds?: number[]) => {
    if (successfulIds && successfulIds.length > 0) {
      setSelectedRows((prev) => prev.filter((r) => !successfulIds.includes(r.id)));
    } else {
      setSelectedRows([]);
    }
    loadAllData();
  };

  const handleUpdateSelection = (remainingRows: ContractReviewListItem[]) => {
    setSelectedRows(remainingRows);
  };

  const handleTableChange = (pagination: any) => {
    setPagination({
      current: pagination.current,
      pageSize: pagination.pageSize,
    });
  };

  const canBatch =
    user?.role &&
    [Role.CONTRACT_REGISTRAR, Role.REVIEW_SUPERVISOR, Role.REVIEW_LEADER].includes(user.role as Role);

  const columns = [
    {
      title: '合同编号',
      dataIndex: 'contract_no',
      key: 'contract_no',
      width: 140,
      render: (text: string, record: ContractReviewListItem) => (
        <a onClick={() => router.push(`/contracts/${record.id}`)}>{text}</a>
      ),
    },
    {
      title: '合同名称',
      dataIndex: 'contract_name',
      key: 'contract_name',
      ellipsis: true,
    },
    {
      title: '甲方',
      dataIndex: 'party_a',
      key: 'party_a',
      width: 140,
      ellipsis: true,
    },
    {
      title: '乙方',
      dataIndex: 'party_b',
      key: 'party_b',
      width: 140,
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status_name',
      key: 'status',
      width: 100,
      render: (text: string, record: ContractReviewListItem) => (
        <Tag color={STATUS_COLORS[record.status]}>{text}</Tag>
      ),
    },
    {
      title: '当前阶段',
      dataIndex: 'current_stage_name',
      key: 'current_stage',
      width: 110,
      render: (text: string, record: ContractReviewListItem) => {
        const stageClass =
          record.current_stage === 'CONTRACT_REVIEW'
            ? 'CONTRACT_REVIEW'
            : record.current_stage === 'OPINION_CORRECTION'
            ? 'OPINION_CORRECTION'
            : 'FINAL_ARCHIVE';
        const colors: Record<string, string> = {
          CONTRACT_REVIEW: 'blue',
          OPINION_CORRECTION: 'cyan',
          FINAL_ARCHIVE: 'purple',
        };
        return <Tag color={colors[stageClass]}>{text}</Tag>;
      },
    },
    {
      title: '当前处理人',
      dataIndex: 'current_handler_name',
      key: 'current_handler_name',
      width: 110,
      render: (text: string) => text || '未指定',
    },
    {
      title: '证据',
      dataIndex: 'has_required_evidence',
      key: 'has_required_evidence',
      width: 80,
      render: (complete: boolean) =>
        complete ? (
          <Tag color="success">齐全</Tag>
        ) : (
          <Tag color="error">缺失</Tag>
        ),
    },
    {
      title: '预警状态',
      dataIndex: 'warning_status_name',
      key: 'warning_status',
      width: 90,
      render: (text: string, record: ContractReviewListItem) => (
        <Tag color={WARNING_STATUS_COLORS[record.warning_status]}>
          {text}
        </Tag>
      ),
    },
    {
      title: '截止时间',
      dataIndex: 'deadline',
      key: 'deadline',
      width: 160,
      render: (deadline: string) =>
        deadline ? dayjs(deadline).format('YYYY-MM-DD HH:mm') : '-',
    },
    {
      title: '版本',
      dataIndex: 'version',
      key: 'version',
      width: 60,
      render: (v: number) => `v${v}`,
    },
  ];

  const rowSelection = {
    selectedRowKeys: selectedRows.map((r) => r.id),
    onChange: (_: any, selectedRows: ContractReviewListItem[]) => {
      setSelectedRows(selectedRows);
    },
  };

  if (authLoading || !user) {
    return null;
  }

  return (
    <AppLayout>
      <WarningQueuePanel refreshKey={warningVersion} />

      {statistics && (
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={4}>
            <Card>
              <Statistic
                title="全部单据"
                value={statistics.total}
                prefix={<FileTextOutlined />}
              />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic
                title="待分派"
                value={statistics.pending_assign}
                prefix={<PlayCircleOutlined style={{ color: '#faad14' }} />}
                valueStyle={{ color: '#faad14' }}
              />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic
                title="已转办"
                value={statistics.assigned}
                prefix={<TeamOutlined style={{ color: '#1890ff' }} />}
                valueStyle={{ color: '#1890ff' }}
              />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic
                title="已回访"
                value={statistics.reviewed}
                prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                valueStyle={{ color: '#52c41a' }}
              />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic
                title="临期"
                value={statistics.approaching}
                prefix={<ClockCircleOutlined style={{ color: '#fa8c16' }} />}
                valueStyle={{ color: '#fa8c16' }}
              />
            </Card>
          </Col>
          <Col span={4}>
            <Card>
              <Statistic
                title="逾期"
                value={statistics.overdue}
                prefix={<WarningOutlined style={{ color: '#ff4d4f' }} />}
                valueStyle={{ color: '#ff4d4f' }}
              />
            </Card>
          </Col>
        </Row>
      )}

      <Card>
        <Form
          form={form}
          layout="inline"
          onFinish={handleSearch}
          style={{ marginBottom: 16 }}
        >
          <Form.Item name="status" label="状态">
            <Select
              placeholder="全部状态"
              allowClear
              style={{ width: 140 }}
            >
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <Option key={value} value={value}>
                  {label}
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="current_stage" label="阶段">
            <Select
              placeholder="全部阶段"
              allowClear
              style={{ width: 140 }}
            >
              {Object.entries(STAGE_LABELS).map(([value, label]) => (
                <Option key={value} value={value}>
                  {label}
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="warning_status" label="预警">
            <Select
              placeholder="全部预警"
              allowClear
              style={{ width: 120 }}
            >
              <Option value={WarningStatus.NORMAL}>正常</Option>
              <Option value={WarningStatus.APPROACHING}>临期</Option>
              <Option value={WarningStatus.OVERDUE}>逾期</Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="has_required_evidence"
            label="证据"
            valuePropName="checked"
          >
            <Checkbox>仅看缺证据</Checkbox>
          </Form.Item>
          <Form.Item name="keyword">
            <Input
              placeholder="搜索合同编号/名称/甲乙双方"
              style={{ width: 240 }}
              prefix={<SearchOutlined />}
            />
          </Form.Item>
          <Form.Item name="mine_only" valuePropName="checked">
            <Checkbox>只看我的</Checkbox>
          </Form.Item>
          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                搜索
              </Button>
              <Button onClick={handleReset} icon={<ReloadOutlined />}>
                重置
              </Button>
              <Button onClick={() => loadAllData()} icon={<ReloadOutlined />}>
                刷新
              </Button>
            </Space>
          </Form.Item>
        </Form>

        <div style={{ marginBottom: 16, textAlign: 'right' }}>
          <Space>
            <span style={{ color: '#666' }}>
              已选择 <b>{selectedRows.length}</b> 条
            </span>
            {canBatch && (
              <Button
                type="primary"
                onClick={handleBatchProcess}
                disabled={selectedRows.length === 0}
              >
                批量处理
              </Button>
            )}
          </Space>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          rowSelection={rowSelection}
          pagination={{
            ...pagination,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条`,
          }}
          onChange={handleTableChange}
          scroll={{ x: 1400 }}
        />
      </Card>

      <BatchProcessModal
        open={batchModalVisible}
        selectedRows={selectedRows}
        onClose={() => setBatchModalVisible(false)}
        onSuccess={handleBatchSuccess}
        onUpdateSelection={handleUpdateSelection}
        userRole={user?.role as Role}
      />
    </AppLayout>
  );
}
