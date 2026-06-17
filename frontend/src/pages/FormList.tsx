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
  Form,
  Input,
  Select,
  DatePicker,
  Row,
  Col,
} from 'antd';
import {
  EyeOutlined,
  ExclamationCircleOutlined,
  ClockCircleOutlined,
  SelectOutlined,
  InboxOutlined,
  EditOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { EnrollmentForm, FormStatus, User, FormUpdateData, SignInStatus, CertificateStatus } from '@/types';
import { FORM_STATUS_MAP, SIGNIN_STATUS_MAP, CERTIFICATE_STATUS_MAP, ROLE_MAP } from '@/types';
import { getFormList, batchArchive, submitForm, approveForm, rejectForm, archiveForm, updateForm } from '@/api';

const { Title, Text } = Typography;

const isExpiringSoon = (expireDate: string): boolean => {
  const expire = dayjs(expireDate);
  const now = dayjs();
  const diffDays = expire.diff(now, 'day');
  return diffDays >= 0 && diffDays <= 7;
};

const { TextArea } = Input;

const FormList = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string>('all');
  const [data, setData] = useState<EnrollmentForm[]>([]);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [currentFormId, setCurrentFormId] = useState<number | null>(null);
  const [correctionModalVisible, setCorrectionModalVisible] = useState(false);
  const [approveModalVisible, setApproveModalVisible] = useState(false);
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [correctionForm] = Form.useForm();
  const [approveRemarkForm] = Form.useForm();
  const [returnForm] = Form.useForm();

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
      const isCurrentUserHandler = user?.name === item.currentHandler;
      if (item.status === 'pending_review' && item.isOverdue && isCurrentUserHandler) {
        overdue.push(item);
      } else if (item.status === 'pending_review' && !item.isOverdue && isExpiringSoon(item.expireDate) && isCurrentUserHandler) {
        expiringSoon.push(item);
      } else {
        normal.push(item);
      }
    });

    return { overdueList: overdue, expiringSoonList: expiringSoon, normalList: normal };
  }, [data, user]);

  const getStatusTag = (status: FormStatus) => {
    const colorMap: Record<FormStatus, string> = {
      draft: 'default',
      pending_review: 'processing',
      archived: 'success',
    };
    return <Tag color={colorMap[status]}>{FORM_STATUS_MAP[status]}</Tag>;
  };

  const handleSubmit = (id: number) => {
    Modal.confirm({
      title: '确认提交审核',
      icon: <ExclamationCircleOutlined />,
      content: '确定要提交此报名单进入审核流程吗？',
      onOk: async () => {
        try {
          await submitForm(id);
          message.success('提交审核成功');
          fetchData();
        } catch {
          message.error('提交审核失败');
        }
      },
    });
  };

  const handleCorrectionClick = (id: number) => {
    setCurrentFormId(id);
    const form = data.find((item) => item.id === id);
    if (form) {
      correctionForm.setFieldsValue({
        studentName: form.studentName,
        studentPhone: form.studentPhone,
        courseName: form.courseName,
        courseDate: form.courseDate ? dayjs(form.courseDate) : undefined,
        expireDate: form.expireDate ? dayjs(form.expireDate) : undefined,
        signInStatus: form.signInStatus,
        certificateStatus: form.certificateStatus,
        remark: form.remark,
        evidence: form.evidence,
      });
    }
    setCorrectionModalVisible(true);
  };

  const handleCorrection = async (values: {
    remark: string;
    studentName: string;
    studentPhone: string;
    courseName: string;
    courseDate: dayjs.Dayjs;
    expireDate: dayjs.Dayjs;
    signInStatus: SignInStatus;
    certificateStatus: CertificateStatus;
    evidence?: string;
  }) => {
    if (!currentFormId) return;
    try {
      const updateData: FormUpdateData = {
        remark: values.remark,
        studentName: values.studentName,
        studentPhone: values.studentPhone,
        courseName: values.courseName,
        courseDate: values.courseDate ? values.courseDate.format('YYYY-MM-DD') : undefined,
        expireDate: values.expireDate ? values.expireDate.format('YYYY-MM-DD') : undefined,
        signInStatus: values.signInStatus,
        certificateStatus: values.certificateStatus,
        evidence: values.evidence,
      };
      await updateForm(currentFormId, updateData);
      message.success('补正提交成功');
      setCorrectionModalVisible(false);
      correctionForm.resetFields();
      setCurrentFormId(null);
      fetchData();
    } catch {
      message.error('补正提交失败');
    }
  };

  const handleApproveClick = (id: number) => {
    setCurrentFormId(id);
    setApproveModalVisible(true);
  };

  const handleApprove = async (values: { remark?: string }) => {
    if (!currentFormId) return;
    try {
      await approveForm(currentFormId, values);
      message.success('审核通过');
      setApproveModalVisible(false);
      approveRemarkForm.resetFields();
      setCurrentFormId(null);
      fetchData();
    } catch {
      message.error('操作失败');
    }
  };

  const handleReturnClick = (id: number) => {
    setCurrentFormId(id);
    setReturnModalVisible(true);
  };

  const handleReturn = async (values: { remark: string }) => {
    if (!currentFormId) return;
    try {
      await rejectForm(currentFormId, values);
      message.success('退回补正成功');
      setReturnModalVisible(false);
      returnForm.resetFields();
      setCurrentFormId(null);
      fetchData();
    } catch {
      message.error('操作失败');
    }
  };

  const handleArchive = (id: number) => {
    Modal.confirm({
      title: '确认归档',
      icon: <ExclamationCircleOutlined />,
      content: '确定要归档此报名单吗？归档后将无法修改。',
      onOk: async () => {
        try {
          await archiveForm(id);
          message.success('归档成功');
          fetchData();
        } catch {
          message.error('归档失败');
        }
      },
    });
  };

  const isCurrentHandler = (record: EnrollmentForm): boolean => {
    return user?.name === record.currentHandler;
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
      disabled: record.status !== 'pending_review' || user?.role !== 'manager' || !isCurrentHandler(record),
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
      width: 240,
      fixed: 'right' as const,
      render: (_: unknown, record: EnrollmentForm) => {
        const actions: React.ReactNode[] = [];

        if (user?.role === 'registrar' && record.status === 'draft' && isCurrentHandler(record)) {
          actions.push(
            <Button key="correction" type="link" size="small" icon={<EditOutlined />} onClick={(e) => { e.stopPropagation(); handleCorrectionClick(record.id); }}>
              补正
            </Button>
          );
          actions.push(
            <Button key="submit" type="link" size="small" onClick={(e) => { e.stopPropagation(); handleSubmit(record.id); }}>
              提交
            </Button>
          );
        }

        if (user?.role === 'auditor' && record.status === 'pending_review' && isCurrentHandler(record)) {
          actions.push(
            <Button key="approve" type="link" size="small" icon={<CheckCircleOutlined />} onClick={(e) => { e.stopPropagation(); handleApproveClick(record.id); }}>
              办理
            </Button>
          );
          actions.push(
            <Button key="return" type="link" size="small" danger icon={<CloseCircleOutlined />} onClick={(e) => { e.stopPropagation(); handleReturnClick(record.id); }}>
              退回
            </Button>
          );
        }

        if (user?.role === 'manager' && record.status === 'pending_review' && isCurrentHandler(record)) {
          actions.push(
            <Button key="archive" type="link" size="small" icon={<FileTextOutlined />} onClick={(e) => { e.stopPropagation(); handleArchive(record.id); }}>
              归档
            </Button>
          );
        }

        actions.push(
          <Button key="view" type="link" size="small" icon={<EyeOutlined />} onClick={(e) => { e.stopPropagation(); navigate(`/form/${record.id}`); }}>
            查看
          </Button>
        );

        return <Space size={4}>{actions}</Space>;
      },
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
          description="项目经理可勾选待复核状态且当前处理人为自己的单据进行批量归档操作"
          type="info"
          showIcon
          style={{ marginTop: 16 }}
        />
      )}

      <Modal
        title="补正信息"
        open={correctionModalVisible}
        onCancel={() => {
          setCorrectionModalVisible(false);
          setCurrentFormId(null);
          correctionForm.resetFields();
        }}
        footer={null}
        width={600}
      >
        <Form form={correctionForm} layout="vertical" onFinish={handleCorrection}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="studentName"
                label="学员姓名"
                rules={[{ required: true, message: '请输入学员姓名' }]}
              >
                <Input placeholder="请输入学员姓名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="studentPhone"
                label="联系电话"
                rules={[{ required: true, message: '请输入联系电话' }]}
              >
                <Input placeholder="请输入联系电话" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="courseName"
                label="课程名称"
                rules={[{ required: true, message: '请输入课程名称' }]}
              >
                <Input placeholder="请输入课程名称" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="courseDate"
                label="培训日期"
                rules={[{ required: true, message: '请选择培训日期' }]}
              >
                <DatePicker style={{ width: '100%' }} placeholder="请选择培训日期" format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="expireDate"
                label="到期日期"
                rules={[{ required: true, message: '请选择到期日期' }]}
              >
                <DatePicker style={{ width: '100%' }} placeholder="请选择到期日期" format="YYYY-MM-DD" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="signInStatus"
                label="签到状态"
                rules={[{ required: true, message: '请选择签到状态' }]}
              >
                <Select placeholder="请选择签到状态">
                  <Select.Option value="not_started">未开始</Select.Option>
                  <Select.Option value="in_progress">进行中</Select.Option>
                  <Select.Option value="completed">已完成</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="certificateStatus"
                label="证书状态"
                rules={[{ required: true, message: '请选择证书状态' }]}
              >
                <Select placeholder="请选择证书状态">
                  <Select.Option value="not_issued">未发放</Select.Option>
                  <Select.Option value="issued">已发放</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="evidence"
                label="证据"
              >
                <Input placeholder="请输入证据（选填）" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="remark"
            label="补正说明"
            rules={[{ required: true, message: '请填写补正说明' }]}
          >
            <TextArea rows={4} placeholder="请描述补正内容和原因" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => {
                setCorrectionModalVisible(false);
                setCurrentFormId(null);
                correctionForm.resetFields();
              }}>取消</Button>
              <Button type="primary" htmlType="submit">
                提交补正
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="办理通过"
        open={approveModalVisible}
        onCancel={() => {
          setApproveModalVisible(false);
          setCurrentFormId(null);
          approveRemarkForm.resetFields();
        }}
        footer={null}
        width={500}
      >
        <Form form={approveRemarkForm} layout="vertical" onFinish={handleApprove}>
          <Form.Item
            name="remark"
            label="备注"
          >
            <TextArea rows={4} placeholder="请输入备注信息（选填）" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => {
                setApproveModalVisible(false);
                setCurrentFormId(null);
                approveRemarkForm.resetFields();
              }}>取消</Button>
              <Button type="primary" htmlType="submit">
                确认通过
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="退回补正"
        open={returnModalVisible}
        onCancel={() => {
          setReturnModalVisible(false);
          setCurrentFormId(null);
          returnForm.resetFields();
        }}
        footer={null}
        width={500}
      >
        <Form form={returnForm} layout="vertical" onFinish={handleReturn}>
          <Form.Item
            name="remark"
            label="退回原因"
            rules={[{ required: true, message: '请填写退回原因' }]}
          >
            <TextArea rows={4} placeholder="请描述退回补正的原因" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => {
                setReturnModalVisible(false);
                setCurrentFormId(null);
                returnForm.resetFields();
              }}>取消</Button>
              <Button danger htmlType="submit">
                确认退回
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default FormList;
