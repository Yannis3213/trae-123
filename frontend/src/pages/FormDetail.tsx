import { useState, useEffect } from 'react';
import {
  Card,
  Descriptions,
  Tag,
  Button,
  Space,
  Typography,
  Tabs,
  Table,
  Alert,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  message,
  Divider,
  Row,
  Col,
  Statistic,
} from 'antd';
import {
  ArrowLeftOutlined,
  AuditOutlined,
  ExclamationCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  EditOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  ClockCircleOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { EnrollmentForm, User, AuditLog, FormUpdateData, SignInStatus, CertificateStatus } from '@/types';
import {
  FORM_STATUS_MAP,
  SIGNIN_STATUS_MAP,
  CERTIFICATE_STATUS_MAP,
  ROLE_MAP,
} from '@/types';
import { getFormDetail, submitForm, archiveForm, approveForm, updateForm, rejectForm, getAuditLogs } from '@/api';

const { Title, Text } = Typography;
const { TextArea } = Input;

const FormDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<EnrollmentForm | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('basic');
  const [correctionModalVisible, setCorrectionModalVisible] = useState(false);
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [approveModalVisible, setApproveModalVisible] = useState(false);
  const [correctionForm] = Form.useForm();
  const [returnForm] = Form.useForm();
  const [approveRemarkForm] = Form.useForm();

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
  }, []);

  useEffect(() => {
    if (id) {
      fetchDetail(Number(id));
      fetchAuditLogs(Number(id));
    }
  }, [id]);

  useEffect(() => {
    if (correctionModalVisible && formData) {
      correctionForm.setFieldsValue({
        studentName: formData.studentName,
        studentPhone: formData.studentPhone,
        courseName: formData.courseName,
        courseDate: formData.courseDate ? dayjs(formData.courseDate) : undefined,
        expireDate: formData.expireDate ? dayjs(formData.expireDate) : undefined,
        signInStatus: formData.signInStatus,
        certificateStatus: formData.certificateStatus,
        remark: formData.remark,
        evidence: formData.evidence,
      });
    }
  }, [correctionModalVisible, formData]);

  const fetchDetail = async (formId: number) => {
    setLoading(true);
    try {
      const data = await getFormDetail(formId);
      setFormData(data);
    } catch {
      message.error('获取详情失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditLogs = async (formId: number) => {
    try {
      const logs = await getAuditLogs(formId);
      setAuditLogs(logs || []);
    } catch {
      message.error('获取审计日志失败');
    }
  };

  const refreshData = () => {
    if (id) {
      fetchDetail(Number(id));
      fetchAuditLogs(Number(id));
    }
  };

  const getStatusColor = (status: string) => {
    const colorMap: Record<string, string> = {
      draft: 'default',
      pending_review: 'processing',
      archived: 'success',
      not_started: 'default',
      in_progress: 'processing',
      completed: 'success',
      not_issued: 'default',
      issued: 'success',
    };
    return colorMap[status] || 'default';
  };

  const handleSubmitReview = async () => {
    Modal.confirm({
      title: '确认提交审核',
      icon: <ExclamationCircleOutlined />,
      content: '确定要提交此报名单进入审核流程吗？',
      onOk: async () => {
        try {
          await submitForm(Number(id));
          message.success('提交审核成功');
          refreshData();
        } catch {
          message.error('提交审核失败');
        }
      },
    });
  };

  const handleArchive = async () => {
    Modal.confirm({
      title: '确认归档',
      icon: <ExclamationCircleOutlined />,
      content: '确定要归档此报名单吗？归档后将无法修改。',
      onOk: async () => {
        try {
          await archiveForm(Number(id));
          message.success('归档成功');
          refreshData();
        } catch {
          message.error('归档失败');
        }
      },
    });
  };

  const handleApprove = async (values: { remark?: string }) => {
    try {
      await approveForm(Number(id), values);
      message.success('审核通过');
      setApproveModalVisible(false);
      approveRemarkForm.resetFields();
      refreshData();
    } catch {
      message.error('操作失败');
    }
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
      await updateForm(Number(id), updateData);
      message.success('补正提交成功');
      setCorrectionModalVisible(false);
      correctionForm.resetFields();
      refreshData();
    } catch {
      message.error('补正提交失败');
    }
  };

  const handleReturn = async (values: { remark: string }) => {
    try {
      await rejectForm(Number(id), values);
      message.success('退回补正成功');
      setReturnModalVisible(false);
      returnForm.resetFields();
      refreshData();
    } catch {
      message.error('操作失败');
    }
  };

  const auditTrailColumns = [
    {
      title: '操作时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (time: string) => dayjs(time).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '操作人',
      dataIndex: 'operatorName',
      key: 'operatorName',
      width: 120,
      render: (text: string) => (
        <Text strong>{text}</Text>
      ),
    },
    {
      title: '操作类型',
      dataIndex: 'action',
      key: 'action',
      width: 150,
    },
    {
      title: '状态变更',
      key: 'statusChange',
      width: 180,
      render: (_: unknown, record: AuditLog) => {
        if (record.oldStatus && record.newStatus) {
          return (
            <Space>
              <Tag>{FORM_STATUS_MAP[record.oldStatus as keyof typeof FORM_STATUS_MAP] || record.oldStatus}</Tag>
              <Text type="secondary">→</Text>
              <Tag color="blue">{FORM_STATUS_MAP[record.newStatus as keyof typeof FORM_STATUS_MAP] || record.newStatus}</Tag>
            </Space>
          );
        }
        return '-';
      },
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      render: (text?: string) => text || '-',
    },
  ];

  const isCurrentHandler = (): boolean => {
    return user?.name === formData?.currentHandler;
  };

  const renderActions = () => {
    if (!formData || !user) return null;

    const actions: React.ReactNode[] = [];

    if (user.role === 'registrar' && formData.status === 'draft' && isCurrentHandler()) {
      actions.push(
        <Button key="correction" type="primary" icon={<EditOutlined />} onClick={() => setCorrectionModalVisible(true)}>
          补正
        </Button>
      );
      actions.push(
        <Button key="submit" type="primary" onClick={handleSubmitReview}>
          提交审核
        </Button>
      );
    }

    if (user.role === 'auditor' && formData.status === 'pending_review' && isCurrentHandler()) {
      actions.push(
        <Button key="return" danger icon={<CloseCircleOutlined />} onClick={() => setReturnModalVisible(true)}>
          退回补正
        </Button>
      );
      actions.push(
        <Button key="approve" type="primary" icon={<CheckCircleOutlined />} onClick={() => setApproveModalVisible(true)}>
          办理通过
        </Button>
      );
    }

    if (user.role === 'manager' && formData.status === 'pending_review' && isCurrentHandler()) {
      actions.push(
        <Button key="archive" type="primary" icon={<FileTextOutlined />} onClick={handleArchive}>
          归档
        </Button>
      );
    }

    if (actions.length === 0) {
      return null;
    }

    return (
      <Card size="small" style={{ marginTop: 16 }}>
        <Title level={5} style={{ marginBottom: 12 }}>
          操作区
        </Title>
        <Space>{actions}</Space>
      </Card>
    );
  };

  if (!formData && !loading) {
    return (
      <div style={{ textAlign: 'center', padding: '48px 0' }}>
        <Text type="secondary">未找到该报名单信息</Text>
        <div style={{ marginTop: 16 }}>
          <Button onClick={() => navigate(-1)} icon={<ArrowLeftOutlined />}>
            返回列表
          </Button>
        </div>
      </div>
    );
  }

  const isExpiringSoon = (expireDate: string): boolean => {
    const expire = dayjs(expireDate);
    const now = dayjs();
    const diffDays = expire.diff(now, 'day');
    return diffDays >= 0 && diffDays <= 7;
  };

  const tabItems = [
    {
      key: 'basic',
      label: '基本信息',
      children: (
        <div>
          <Alert
            message="审计轨迹说明"
            description={
              <div>
                <p>所有操作均会被记录，形成完整的审计轨迹。您可以通过「审计轨迹」标签页查看所有操作历史。</p>
                <p>为什么停在详情页保留痕迹？</p>
                <ul>
                  <li>确保每一步操作都有据可查，保障业务合规性</li>
                  <li>出现问题时可追溯责任人和操作时间</li>
                  <li>作为业务流程优化的数据依据</li>
                </ul>
              </div>
            }
            type="info"
            showIcon
            icon={<AuditOutlined />}
            style={{ marginBottom: 24 }}
          />

          <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
            <Col span={8}>
              <Card size="small">
                <Statistic
                  title="单据状态"
                  value={FORM_STATUS_MAP[formData?.status || 'draft']}
                  prefix={<FileTextOutlined />}
                  valueStyle={{ color: formData?.status === 'archived' ? '#52c41a' : '#1890ff' }}
                />
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small">
                <Statistic
                  title="签到状态"
                  value={SIGNIN_STATUS_MAP[formData?.signInStatus || 'not_started']}
                  prefix={<ClockCircleOutlined />}
                  valueStyle={{ color: formData?.signInStatus === 'completed' ? '#52c41a' : '#faad14' }}
                />
              </Card>
            </Col>
            <Col span={8}>
              <Card size="small">
                <Statistic
                  title="证书状态"
                  value={CERTIFICATE_STATUS_MAP[formData?.certificateStatus || 'not_issued']}
                  prefix={<SafetyCertificateOutlined />}
                  valueStyle={{ color: formData?.certificateStatus === 'issued' ? '#52c41a' : '#8c8c8c' }}
                />
              </Card>
            </Col>
          </Row>

          <Title level={5} style={{ marginBottom: 16 }}>
            <FileTextOutlined style={{ marginRight: 8 }} />
            基本信息
          </Title>
          <Descriptions bordered column={2} size="small" style={{ marginBottom: 24 }}>
            <Descriptions.Item label="单据号">{formData?.formNo}</Descriptions.Item>
            <Descriptions.Item label="培训日期">
              {formData?.courseDate ? dayjs(formData.courseDate).format('YYYY-MM-DD') : '-'}
            </Descriptions.Item>
            <Descriptions.Item label="课程名称">{formData?.courseName}</Descriptions.Item>
            <Descriptions.Item label="当前状态">
              <Tag color={getStatusColor(formData?.status || 'draft')}>{FORM_STATUS_MAP[formData?.status || 'draft']}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="当前处理人">
              {formData?.currentHandler}
            </Descriptions.Item>
            <Descriptions.Item label="版本">
              v{formData?.version}
            </Descriptions.Item>
            <Descriptions.Item label="创建人">
              {formData?.createdBy}
            </Descriptions.Item>
            <Descriptions.Item label="创建时间">
              {formData?.createdAt ? dayjs(formData.createdAt).format('YYYY-MM-DD HH:mm:ss') : '-'}
            </Descriptions.Item>
            <Descriptions.Item label="到期日期" span={2}>
              {formData?.expireDate ? dayjs(formData.expireDate).format('YYYY-MM-DD') : '-'}
            </Descriptions.Item>
          </Descriptions>

          <Divider />

          <Title level={5} style={{ marginBottom: 16 }}>
            <InfoCircleOutlined style={{ marginRight: 8 }} />
            学员信息
          </Title>
          <Descriptions bordered column={2} size="small" style={{ marginBottom: 24 }}>
            <Descriptions.Item label="学员姓名">{formData?.studentName}</Descriptions.Item>
            <Descriptions.Item label="联系电话">{formData?.studentPhone}</Descriptions.Item>
          </Descriptions>

          <Divider />

          <Title level={5} style={{ marginBottom: 16 }}>
            <ClockCircleOutlined style={{ marginRight: 8 }} />
            签到核销状态
          </Title>
          <Card size="small" style={{ marginBottom: 24 }}>
            <Space>
              <Tag color={getStatusColor(formData?.signInStatus || 'not_started')} style={{ fontSize: 14, padding: '4px 12px' }}>
                {SIGNIN_STATUS_MAP[formData?.signInStatus || 'not_started']}
              </Tag>
              <Text type="secondary">
                签到状态：
                {formData?.signInStatus === 'completed'
                  ? '学员已完成全部签到'
                  : formData?.signInStatus === 'in_progress'
                    ? '培训进行中，部分签到完成'
                    : '培训尚未开始'}
              </Text>
            </Space>
          </Card>

          <Divider />

          <Title level={5} style={{ marginBottom: 16 }}>
            <SafetyCertificateOutlined style={{ marginRight: 8 }} />
            证书发放状态
          </Title>
          <Card size="small" style={{ marginBottom: 24 }}>
            <Space>
              <Tag color={getStatusColor(formData?.certificateStatus || 'not_issued')} style={{ fontSize: 14, padding: '4px 12px' }}>
                {CERTIFICATE_STATUS_MAP[formData?.certificateStatus || 'not_issued']}
              </Tag>
              <Text type="secondary">
                {formData?.certificateStatus === 'issued'
                  ? '证书已发放给学员'
                  : '证书尚未发放'}
              </Text>
            </Space>
          </Card>

          {formData?.abnormalReason && (
            <>
              <Divider />
              <Title level={5} style={{ marginBottom: 16, color: '#ff4d4f' }}>
                <ExclamationCircleOutlined style={{ marginRight: 8 }} />
                异常原因和证据
              </Title>
              <Alert
                message="存在异常需要处理"
                description={
                  <div>
                    <p><strong>异常原因：</strong>{formData.abnormalReason}</p>
                    <p><strong>异常证据：</strong>{formData.evidence || '无'}</p>
                  </div>
                }
                type="error"
                showIcon
              />
            </>
          )}

          {formData?.remark && (
            <>
              <Divider />
              <Title level={5} style={{ marginBottom: 16 }}>
                <InfoCircleOutlined style={{ marginRight: 8 }} />
                备注
              </Title>
              <Card size="small">
                <Text>{formData.remark}</Text>
              </Card>
            </>
          )}

          {renderActions()}
        </div>
      ),
    },
    {
      key: 'audit',
      label: '审计轨迹',
      children: (
        <div>
          <Alert
            message="审计轨迹"
            description="以下是该报名单的所有操作记录，每条记录包含操作人、操作时间、操作类型和备注信息，确保业务流程的可追溯性。"
            type="info"
            showIcon
            icon={<AuditOutlined />}
            style={{ marginBottom: 16 }}
          />
          <Table
            rowKey="id"
            columns={auditTrailColumns}
            dataSource={auditLogs}
            pagination={false}
            size="small"
          />
        </div>
      ),
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
          返回列表
        </Button>
      </div>

      <Card
        title={
          <Space>
            <Title level={4} style={{ margin: 0 }}>
              培训报名单详情
            </Title>
            <Text type="secondary">{formData?.formNo}</Text>
            <Tag color={getStatusColor(formData?.status || 'draft')}>{FORM_STATUS_MAP[formData?.status || 'draft']}</Tag>
          </Space>
        }
        loading={loading}
        extra={
          <Space>
            {formData?.isOverdue && <Tag color="error">已逾期</Tag>}
            {formData?.expireDate && isExpiringSoon(formData.expireDate) && !formData?.isOverdue && <Tag color="warning">临期</Tag>}
          </Space>
        }
      >
        <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />
      </Card>

      <Modal
        title="补正信息"
        open={correctionModalVisible}
        onCancel={() => {
          setCorrectionModalVisible(false);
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
        title="退回补正"
        open={returnModalVisible}
        onCancel={() => setReturnModalVisible(false)}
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
              <Button onClick={() => setReturnModalVisible(false)}>取消</Button>
              <Button danger htmlType="submit">
                确认退回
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
                approveRemarkForm.resetFields();
              }}>取消</Button>
              <Button type="primary" htmlType="submit">
                确认通过
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default FormDetail;
