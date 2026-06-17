import { useState, useEffect, useMemo } from 'react';
import {
  Table,
  Tag,
  Button,
  Space,
  Typography,
  Radio,
  Alert,
  message,
  Modal,
} from 'antd';
import {
  EyeOutlined,
  ExclamationCircleOutlined,
  ClockCircleOutlined,
  SelectOutlined,
  InboxOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { EnrollmentForm, FormStatus, User } from '@/types';
import { FORM_STATUS_MAP, SIGNIN_STATUS_MAP, CERTIFICATE_STATUS_MAP, ROLE_MAP } from '@/types';
import { getFormList, batchArchive } from '@/api';

const { Title, Text } = Typography;

const isExpiringSoon = (expireDate: string): boolean => {
  const expire = dayjs(expireDate);
  const now = dayjs();
  const diffDays = expire.diff(now, 'day');
  return diffDays >= 0 && diffDays <= 7;
};

const FormList = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string>('all');
  const [data, setData] = useState<EnrollmentForm[]>([]);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [status]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = status === 'all' ? undefined : { status: status as FormStatus };
      const result = await getFormList(params);
      setData(result.list || []);
    } catch {
      message.error('获取列表数据失败');
    } finally {
      setLoading(false);
    }
  };

  const { overdueList, expiringSoonList, normalList } = useMemo(() => {
    const overdue: EnrollmentForm[] = [];
    const expiringSoon: EnrollmentForm[] = [];
    const normal: EnrollmentForm[] = [];

    data.forEach((item) => {
      if (item.isOverdue) {
        overdue.push(item);
      } else if (isExpiringSoon(item.expireDate)) {
        expiringSoon.push(item);
      } else {
        normal.push(item);
      }
    });

    return { overdueList: overdue, expiringSoonList: expiringSoon, normalList: normal };
  }, [data]);

  const getStatusTag = (status: FormStatus) => {
    const colorMap: Record<FormStatus, string> = {
      draft: 'default',
      pending_review: 'processing',
      archived: 'success',
    };
    return <Tag color={colorMap[status]}>{FORM_STATUS_MAP[status]}</Tag>;
  };

  const handleBatchArchive = () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择要归档的单据');
      return;
    }
    Modal.confirm({
      title: '确认批量归档',
      icon: <ExclamationCircleOutlined />,
      content: `确定要归档选中的 ${selectedRowKeys.length} 条报名单吗？`,
      onOk: async () => {
        try {
          const ids = selectedRowKeys.map(Number);
          const result = await batchArchive(ids);
          message.success(`批量归档完成：成功 ${result.success} 条，失败 ${result.failed} 条`);
          navigate('/batch-result', { state: { result, ids } });
          fetchData();
          setSelectedRowKeys([]);
        } catch {
          message.error('批量归档失败');
        }
      },
    });
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: (newSelectedRowKeys: React.Key[]) => {
      setSelectedRowKeys(newSelectedRowKeys);
    },
    getCheckboxProps: (record: EnrollmentForm) => ({
      disabled: record.status !== 'pending_review' || user?.role !== 'manager',
    }),
  };

  const columns = [
    {
      title: '单据号',
      dataIndex: 'formNo',
      key: 'formNo',
      width: 140,
      render: (text: string) => <Text strong>{text}</Text>,
    },
    {
      title: '学员姓名',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 120,
    },
    {
      title: '课程名称',
      dataIndex: 'courseName',
      key: 'courseName',
      width: 200,
    },
    {
      title: '培训日期',
      dataIndex: 'courseDate',
      key: 'courseDate',
      width: 120,
      render: (date: string) => dayjs(date).format('YYYY-MM-DD'),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: FormStatus) => getStatusTag(status),
    },
    {
      title: '签到状态',
      dataIndex: 'signInStatus',
      key: 'signInStatus',
      width: 100,
      render: (status: string) => SIGNIN_STATUS_MAP[status as keyof typeof SIGNIN_STATUS_MAP],
    },
    {
      title: '证书状态',
      dataIndex: 'certificateStatus',
      key: 'certificateStatus',
      width: 100,
      render: (status: string) => CERTIFICATE_STATUS_MAP[status as keyof typeof CERTIFICATE_STATUS_MAP],
    },
    {
      title: '当前处理人',
      dataIndex: 'currentHandler',
      key: 'currentHandler',
      width: 140,
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      fixed: 'right' as const,
      render: (_: unknown, record: EnrollmentForm) => (
        <Button type="link" icon={<EyeOutlined />} onClick={() => navigate(`/form/${record.id}`)}>
          查看
        </Button>
      ),
    },
  ];

  const renderSection = (
    title: string,
    list: EnrollmentForm[],
    showAlert?: boolean,
    alertType?: 'error' | 'warning',
    alertMessage?: string
  ) => {
    if (list.length === 0) return null;

    return (
      <div style={{ marginBottom: 24 }}>
        {showAlert && alertType && alertMessage && (
          <Alert
            message={alertMessage}
            type={alertType}
            showIcon
            style={{ marginBottom: 12 }}
          />
        )}
        <Title level={5} style={{ marginBottom: 12 }}>
          {title}（{list.length}）
        </Title>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={list}
          pagination={false}
          size="middle"
          rowSelection={user?.role === 'manager' ? rowSelection : undefined}
        />
      </div>
    );
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0 }}>
            培训报名单列表
          </Title>
          <Text type="secondary">
            当前角色：<Tag color="blue">{user ? ROLE_MAP[user.role] : '-'}</Tag>
          </Text>
        </div>
        <Space>
          {user?.role === 'manager' && (
            <Button
              type="primary"
              icon={<InboxOutlined />}
              onClick={handleBatchArchive}
              disabled={selectedRowKeys.length === 0}
            >
              批量归档（{selectedRowKeys.length}）
            </Button>
          )}
        </Space>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Radio.Group value={status} onChange={(e) => setStatus(e.target.value)} buttonStyle="solid">
          <Radio.Button value="all">全部</Radio.Button>
          <Radio.Button value="draft">草稿</Radio.Button>
          <Radio.Button value="pending_review">待复核</Radio.Button>
          <Radio.Button value="archived">已归档</Radio.Button>
        </Radio.Group>
      </div>

      {loading ? (
        <Table loading={true} columns={columns} dataSource={[]} />
      ) : (
        <>
          {renderSection(
            '逾期单据',
            overdueList,
            true,
            'error',
            '以下单据已逾期，请尽快处理！'
          )}
          {renderSection(
            '临期单据',
            expiringSoonList,
            true,
            'warning',
            '以下单据即将到期，请优先处理！'
          )}
          {renderSection('正常单据', normalList)}

          {data.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 0' }}>
              <SelectOutlined style={{ fontSize: 48, color: '#ccc' }} />
              <p style={{ marginTop: 16, color: '#999' }}>暂无数据</p>
            </div>
          )}
        </>
      )}

      {user?.role === 'manager' && data.length > 0 && (
        <Alert
          message="操作提示"
          description="项目经理可勾选待复核状态的单据进行批量归档操作"
          type="info"
          showIcon
          style={{ marginTop: 16 }}
        />
      )}
    </div>
  );
};

export default FormList;
