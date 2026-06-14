import { useState, useEffect } from 'react';
import {
  Card,
  Descriptions,
  Tag,
  Button,
  Space,
  List,
  Timeline,
  Tabs,
  Divider,
  message,
  Table,
  Form,
  Input,
} from 'antd';
import {
  ArrowLeftOutlined,
  EditOutlined,
  RedoOutlined,
  PaperClipOutlined,
  ExclamationCircleOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type {
  HarvestRecord,
  HarvestStatus,
  ProcessingLog,
  AuditNote,
  ExceptionReason,
  ExceptionTypeEnum,
} from '@/types';
import {
  HarvestStatusMap,
  HarvestStatusColor,
  ExceptionTypeLabelMap,
} from '@/types';
import {
  getHarvestDetail,
  getHarvestLogs,
  getAuditNotes,
  addAuditNote,
  resubmitHarvest,
  getExceptionReasons,
} from '@/api/harvest';
import EvidenceUploader from '@/components/EvidenceUploader';
import ExceptionReasonSelector, {
  type ExceptionReasonFormValues,
} from '@/components/ExceptionReasonSelector';
import { useUserStore } from '@/store/userStore';
import dayjs from 'dayjs';

const { TabPane } = Tabs;
const { TextArea } = Input;

const HarvestDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useUserStore();
  const [detail, setDetail] = useState<HarvestRecord | null>(null);
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([]);
  const [exceptionReasons, setExceptionReasons] = useState<ExceptionReason[]>([]);
  const [loading, setLoading] = useState(false);
  const [resubmitModalVisible, setResubmitModalVisible] = useState(false);
  const [addNoteForm] = Form.useForm();
  const [addingNote, setAddingNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (id) {
      loadDetail();
      loadLogs();
      loadAuditNotes();
      loadExceptionReasons();
    }
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await getHarvestDetail(Number(id));
      setDetail(data);
    } catch (error) {
      console.error('加载详情失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadLogs = async () => {
    try {
      const data = await getHarvestLogs(Number(id));
      setLogs(data);
    } catch (error) {
      console.error('加载处理记录失败:', error);
    }
  };

  const loadAuditNotes = async () => {
    try {
      const data = await getAuditNotes(Number(id));
      setAuditNotes(data);
    } catch (error) {
      console.error('加载审计备注失败:', error);
    }
  };

  const loadExceptionReasons = async () => {
    try {
      const data = await getExceptionReasons(Number(id));
      setExceptionReasons(data || []);
    } catch (error) {
      console.error('加载异常原因失败:', error);
      setExceptionReasons([]);
    }
  };

  const handleResubmitClick = () => {
    setResubmitModalVisible(true);
  };

  const handleResubmitConfirm = async (values: ExceptionReasonFormValues) => {
    setSubmitting(true);
    try {
      await resubmitHarvest(Number(id), detail?.version, values.remark);
      message.success('重新提交成功');
      setResubmitModalVisible(false);
      loadDetail();
      loadLogs();
      loadExceptionReasons();
    } catch (error) {
      console.error('重新提交失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddNote = async () => {
    try {
      const values = await addNoteForm.validateFields();
      setAddingNote(true);
      await addAuditNote(Number(id), values.note);
      message.success('备注添加成功');
      addNoteForm.resetFields();
      loadAuditNotes();
    } catch (error) {
      if ((error as any)?.errorFields) {
        return;
      }
      console.error('添加备注失败:', error);
    } finally {
      setAddingNote(false);
    }
  };

  const getExceptionTypeColor = (type: ExceptionTypeEnum): string => {
    const colorMap: Record<string, string> = {
      LACK_OF_MATERIAL: 'red',
      OVERDUE: 'orange',
      QUALITY: 'red',
      MATERIAL: 'orange',
      TIME: 'orange',
      STATUS_CONFLICT: 'red',
      OTHER: 'default',
    };
    return colorMap[type] || 'default';
  };

  const exceptionReasonColumns: ColumnsType<ExceptionReason> = [
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 120,
      render: (val: ExceptionTypeEnum) => (
        <Tag color={getExceptionTypeColor(val)}>
          {ExceptionTypeLabelMap[val] || val}
        </Tag>
      ),
    },
    {
      title: '原因',
      dataIndex: 'reason',
      key: 'reason',
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
      render: (val) => val || '-',
    },
    {
      title: '操作人',
      dataIndex: 'operatorName',
      key: 'operatorName',
      width: 100,
      render: (val) => val || '-',
    },
    {
      title: '时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (val) => dayjs(val).format('YYYY-MM-DD HH:mm:ss'),
    },
  ];

  const renderProcessingLogItem = (record: ProcessingLog) => {
    const fromStatus = record.fromStatus
      ? HarvestStatusMap[record.fromStatus as HarvestStatus] || record.fromStatus
      : '-';
    const toStatus = HarvestStatusMap[record.toStatus as HarvestStatus] || record.toStatus;
    const isBatchAction = record.action?.includes('批量');

    return (
      <div>
        <p style={{ fontWeight: isBatchAction ? 'bold' : 'bold', marginBottom: 4 }}>
          {isBatchAction && <Tag color="blue" style={{ marginRight: 8 }}>批量操作</Tag>}
          {record.action}
        </p>
        <p style={{ color: '#666', marginBottom: 4 }}>
          操作人：{record.operatorName}
        </p>
        {record.fromStatus && (
          <p style={{ color: '#999', marginBottom: 4 }}>
            状态变更：{fromStatus} → {toStatus}
          </p>
        )}
        {record.remark && (
          <p style={{ color: '#999', marginBottom: 4 }}>备注：{record.remark}</p>
        )}
        {record.evidenceIds && record.evidenceIds.length > 0 && (
          <p style={{ color: '#1890ff', marginBottom: 4 }}>
            关联证据 {record.evidenceIds.length} 个
          </p>
        )}
        <p style={{ color: '#999', fontSize: 12 }}>
          {dayjs(record.createdAt).format('YYYY-MM-DD HH:mm:ss')}
        </p>
      </div>
    );
  };

  const renderCurrentHandler = () => {
    const status = detail?.status;
    const handler = detail?.currentHandler;

    if (status === 'PENDING') {
      if (!handler) {
        return <span style={{ color: '#999' }}>待分配</span>;
      }
      return <span>{handler}</span>;
    }
    if (status === 'ACCEPTED') {
      return <span style={{ color: '#1890ff', fontWeight: 'bold' }}>{handler}</span>;
    }
    if (status === 'LACK_OF_MATERIAL' || status === 'OVERDUE') {
      return <span style={{ color: '#fa8c16' }}>{handler}</span>;
    }
    if (status === 'PASSED') {
      return <span style={{ color: '#1890ff' }}>合作社主任复核中</span>;
    }
    if (status === 'RETURNED') {
      return <span style={{ color: '#ff4d4f' }}>{handler}</span>;
    }
    if (status === 'REVIEWED' || status === 'ARCHIVED') {
      return <span style={{ color: '#52c41a' }}>已完成</span>;
    }
    return <span>{handler || '-'}</span>;
  };

  if (!detail) return null;

  const isCreator = user?.name === detail.createdBy;
  const canResubmit = detail.status === 'RETURNED' && isCreator && user?.role === 'FIELD_ADMIN';
  const canEdit = (detail.status === 'PENDING' || detail.status === 'RETURNED') && isCreator && user?.role === 'FIELD_ADMIN';

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
          返回列表
        </Button>
      </div>

      <Card
        title="采收记录详情"
        extra={
          <Space>
            {canEdit && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => navigate(`/harvest/edit/${detail.id}`)}
              >
                编辑
              </Button>
            )}
            {canResubmit && (
              <Button icon={<RedoOutlined />} onClick={handleResubmitClick}>
                重新提交
              </Button>
            )}
          </Space>
        }
        loading={loading}
      >
        <Descriptions bordered column={2} style={{ marginBottom: 24 }}>
          <Descriptions.Item label="记录编号">{detail.recordNo}</Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={HarvestStatusColor[detail.status as HarvestStatus]}>
              {HarvestStatusMap[detail.status as HarvestStatus]}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="标题">{detail.title}</Descriptions.Item>
          <Descriptions.Item label="作物类型">{detail.cropType}</Descriptions.Item>
          <Descriptions.Item label="采收日期">{detail.harvestDate}</Descriptions.Item>
          <Descriptions.Item label="数量">
            {detail.quantity} {detail.unit}
          </Descriptions.Item>
          <Descriptions.Item label="田块位置">{detail.fieldLocation}</Descriptions.Item>
          <Descriptions.Item label="当前处理人">{renderCurrentHandler()}</Descriptions.Item>
          <Descriptions.Item label="创建人">{detail.createdBy}</Descriptions.Item>
          <Descriptions.Item label="版本号">{detail.version}</Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {detail.remark || '无'}
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {dayjs(detail.createdAt).format('YYYY-MM-DD HH:mm:ss')}
          </Descriptions.Item>
          <Descriptions.Item label="更新时间">
            {dayjs(detail.updatedAt).format('YYYY-MM-DD HH:mm:ss')}
          </Descriptions.Item>
        </Descriptions>

        <Divider />

        <Tabs defaultActiveKey="records">
          <TabPane tab="处理记录" key="records">
            {logs.length > 0 ? (
              <Timeline
                items={logs.map((record) => ({
                  color: 'blue',
                  children: renderProcessingLogItem(record),
                }))}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                暂无处理记录
              </div>
            )}
          </TabPane>
          <TabPane
            tab={
              <span>
                <PaperClipOutlined /> 证据附件
              </span>
            }
            key="attachments"
          >
            <EvidenceUploader
              recordId={Number(id)}
              readonly
            />
          </TabPane>
          <TabPane
            tab={
              <span>
                <ExclamationCircleOutlined /> 异常原因
              </span>
            }
            key="exceptions"
          >
            <Table
              rowKey="id"
              columns={exceptionReasonColumns}
              dataSource={exceptionReasons}
              pagination={{
                pageSize: 10,
                showTotal: (total) => `共 ${total} 条异常记录`,
              }}
              locale={{ emptyText: '暂无异常原因记录' }}
            />
          </TabPane>
          <TabPane tab="审计备注" key="audit">
            <Card
              size="small"
              style={{ marginBottom: 16 }}
              title={
                <Space>
                  <PlusOutlined />
                  <span>添加备注</span>
                </Space>
              }
            >
              <Form form={addNoteForm} layout="vertical">
                <Form.Item
                  name="note"
                  rules={[
                    { required: true, message: '请输入备注内容' },
                    { min: 2, message: '备注内容至少2个字符' },
                    { max: 500, message: '备注内容不能超过500个字符' },
                  ]}
                >
                  <TextArea
                    rows={3}
                    placeholder="请输入审计备注内容"
                    showCount
                    maxLength={500}
                  />
                </Form.Item>
                <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
                  <Button
                    type="primary"
                    onClick={handleAddNote}
                    loading={addingNote}
                  >
                    提交备注
                  </Button>
                </Form.Item>
              </Form>
            </Card>
            {auditNotes.length > 0 ? (
              <List
                dataSource={auditNotes}
                renderItem={(item) => (
                  <List.Item key={item.id}>
                    <List.Item.Meta
                      title={
                        <Space>
                          <span>{item.authorName}</span>
                          <span style={{ color: '#999', fontSize: 12 }}>
                            {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                          </span>
                        </Space>
                      }
                      description={item.note}
                    />
                  </List.Item>
                )}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                暂无审计备注
              </div>
            )}
          </TabPane>
        </Tabs>
      </Card>

      <ExceptionReasonSelector
        open={resubmitModalVisible}
        title="重新提交"
        okText="确认提交"
        onOk={handleResubmitConfirm}
        onCancel={() => setResubmitModalVisible(false)}
        confirmLoading={submitting}
      />
    </div>
  );
};

export default HarvestDetail;
