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
} from 'antd';
import {
  ArrowLeftOutlined,
  EditOutlined,
  RedoOutlined,
  PaperClipOutlined,
  ExclamationCircleOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type {
  HarvestRecord,
  HarvestStatus,
  ProcessingLog,
  Attachment,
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
  acceptHarvest,
  passHarvest,
  rejectHarvest,
  reviewHarvest,
  resubmitHarvest,
  getExceptionReasons,
} from '@/api/harvest';
import EvidenceUploader from '@/components/EvidenceUploader';
import { useUserStore } from '@/store/userStore';
import dayjs from 'dayjs';

const { TabPane } = Tabs;

const HarvestDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useUserStore();
  const [detail, setDetail] = useState<HarvestRecord | null>(null);
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([]);
  const [exceptionReasons, setExceptionReasons] = useState<ExceptionReason[]>([]);
  const [loading, setLoading] = useState(false);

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

  const handleResubmit = async () => {
    try {
      await resubmitHarvest(Number(id), '重新提交');
      message.success('重新提交成功');
      loadDetail();
      loadLogs();
    } catch (error) {
      console.error('重新提交失败:', error);
    }
  };

  const handleAccept = async () => {
    try {
      await acceptHarvest(Number(id));
      message.success('接单成功');
      loadDetail();
      loadLogs();
    } catch (error) {
      console.error('接单失败:', error);
    }
  };

  const handlePass = async () => {
    try {
      await passHarvest(Number(id), [], '验收通过');
      message.success('验收通过');
      loadDetail();
      loadLogs();
    } catch (error) {
      console.error('验收通过失败:', error);
    }
  };

  const handleReturn = async () => {
    try {
      await rejectHarvest(Number(id), 'OTHER', '退回补正', '请补充材料');
      message.success('已退回');
      loadDetail();
      loadLogs();
      loadExceptionReasons();
    } catch (error) {
      console.error('退回失败:', error);
    }
  };

  const handleReviewPass = async () => {
    try {
      await reviewHarvest(Number(id), '复核通过');
      message.success('复核通过');
      loadDetail();
      loadLogs();
    } catch (error) {
      console.error('复核通过失败:', error);
    }
  };

  const handleReviewReturn = async () => {
    try {
      await rejectHarvest(Number(id), 'OTHER', '复核退回', '请重新核查');
      message.success('已退回');
      loadDetail();
      loadLogs();
      loadExceptionReasons();
    } catch (error) {
      console.error('复核退回失败:', error);
    }
  };

  const exceptionReasonColumns: ColumnsType<ExceptionReason> = [
    {
      title: '异常类型',
      dataIndex: 'type',
      key: 'type',
      width: 120,
      render: (val: ExceptionTypeEnum) => (
        <Tag color="red">{ExceptionTypeLabelMap[val] || val}</Tag>
      ),
    },
    {
      title: '原因描述',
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
      title: '记录时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (val) => dayjs(val).format('YYYY-MM-DD HH:mm:ss'),
    },
  ];

  if (!detail) return null;

  const renderActions = () => {
    const role = user?.role;
    const status = detail.status;

    if (role === 'FIELD_ADMIN') {
      if (status === 'RETURNED') {
        return (
          <>
            <Button type="primary" icon={<EditOutlined />} onClick={() => navigate(`/harvest/edit/${detail.id}`)}>
              编辑
            </Button>
            <Button icon={<RedoOutlined />} onClick={handleResubmit}>
              重新提交
            </Button>
          </>
        );
      }
      if (status === 'PENDING') {
        return (
          <Button icon={<EditOutlined />} onClick={() => navigate(`/harvest/edit/${detail.id}`)}>
            编辑
          </Button>
        );
      }
    }

    if (role === 'AGRONOMIST') {
      if (status === 'PENDING') {
        return (
          <>
            <Button type="primary" onClick={handleAccept}>
              接单
            </Button>
          </>
        );
      }
      if (status === 'ACCEPTED') {
        return (
          <>
            <Button type="primary" onClick={handlePass}>
              验收通过
            </Button>
            <Button danger onClick={handleReturn}>
              退回
            </Button>
          </>
        );
      }
    }

    if (role === 'DIRECTOR') {
      if (status === 'PASSED') {
        return (
          <>
            <Button type="primary" onClick={handleReviewPass}>
              复核通过
            </Button>
            <Button danger onClick={handleReviewReturn}>
              退回
            </Button>
          </>
        );
      }
    }

    return null;
  };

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
            {renderActions()}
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
          <Descriptions.Item label="当前处理人">{detail.currentHandler}</Descriptions.Item>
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
            <Timeline
              items={logs.map((record) => ({
                color: 'blue',
                children: (
                  <div>
                    <p style={{ fontWeight: 'bold', marginBottom: 4 }}>
                      {record.action}
                    </p>
                    <p style={{ color: '#666', marginBottom: 4 }}>
                      {record.operatorName}
                    </p>
                    {record.fromStatus && (
                      <p style={{ color: '#999', marginBottom: 4 }}>
                        状态：{record.fromStatus} → {record.toStatus}
                      </p>
                    )}
                    {record.remark && <p style={{ color: '#999' }}>备注：{record.remark}</p>}
                    {record.evidenceIds && record.evidenceIds.length > 0 && (
                      <p style={{ color: '#999' }}>
                        关联证据ID：{record.evidenceIds.join(', ')}
                      </p>
                    )}
                    <p style={{ color: '#999', fontSize: 12 }}>
                      {dayjs(record.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                    </p>
                  </div>
                ),
              }))}
            />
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
    </div>
  );
};

export default HarvestDetail;
