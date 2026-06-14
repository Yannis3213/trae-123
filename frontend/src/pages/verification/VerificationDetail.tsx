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
  Modal,
  message,
  Table,
  Input,
} from 'antd';
import {
  ArrowLeftOutlined,
  PaperClipOutlined,
  CheckOutlined,
  RollbackOutlined,
  ExclamationCircleOutlined,
  WarningOutlined,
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
  acceptHarvest,
  passHarvest,
  rejectHarvest,
  getExceptionReasons,
  markAbnormal,
} from '@/api/harvest';
import EvidenceUploader from '@/components/EvidenceUploader';
import ExceptionReasonSelector, {
  type ExceptionReasonFormValues,
} from '@/components/ExceptionReasonSelector';
import { useUserStore } from '@/store/userStore';
import dayjs from 'dayjs';

const { TabPane } = Tabs;

const VerificationDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useUserStore();
  const [detail, setDetail] = useState<HarvestRecord | null>(null);
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([]);
  const [exceptionReasons, setExceptionReasons] = useState<ExceptionReason[]>([]);
  const [loading, setLoading] = useState(false);
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [abnormalModalVisible, setAbnormalModalVisible] = useState(false);
  const [abnormalType, setAbnormalType] = useState<'LACK_OF_MATERIAL' | 'OVERDUE'>(
    'LACK_OF_MATERIAL'
  );
  const [selectedEvidenceIds, setSelectedEvidenceIds] = useState<number[]>([]);
  const [passRemark, setPassRemark] = useState('');
  const [passModalVisible, setPassModalVisible] = useState(false);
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

  const handleAccept = () => {
    Modal.confirm({
      title: '确认接单',
      content: '确定要接取这条采收记录吗？',
      onOk: async () => {
        try {
          await acceptHarvest(Number(id), detail?.version);
          message.success('接单成功');
          loadDetail();
          loadLogs();
        } catch (error) {
          console.error('接单失败:', error);
        }
      },
    });
  };

  const handlePassClick = () => {
    setPassRemark('');
    setPassModalVisible(true);
  };

  const handlePassConfirm = async () => {
    if (selectedEvidenceIds.length === 0) {
      message.warning('请至少勾选1个证据附件');
      return;
    }
    setSubmitting(true);
    try {
      await passHarvest(Number(id), selectedEvidenceIds, detail?.version, passRemark || '验收通过');
      message.success('验收通过');
      setPassModalVisible(false);
      setSelectedEvidenceIds([]);
      loadDetail();
      loadLogs();
      loadAuditNotes();
    } catch (error) {
      console.error('验收通过失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = () => {
    setReturnModalVisible(true);
  };

  const handleReturnConfirm = async (values: ExceptionReasonFormValues) => {
    setSubmitting(true);
    try {
      await rejectHarvest(
        Number(id),
        values.exceptionType,
        values.reason,
        detail?.version,
        values.remark
      );
      message.success('已退回补正');
      setReturnModalVisible(false);
      loadDetail();
      loadLogs();
      loadExceptionReasons();
      loadAuditNotes();
    } catch (error) {
      console.error('退回失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkLackOfMaterial = () => {
    setAbnormalType('LACK_OF_MATERIAL');
    setAbnormalModalVisible(true);
  };

  const handleMarkOverdue = () => {
    setAbnormalType('OVERDUE');
    setAbnormalModalVisible(true);
  };

  const handleAbnormalConfirm = async (values: ExceptionReasonFormValues) => {
    setSubmitting(true);
    try {
      await markAbnormal(Number(id), {
        exceptionType: abnormalType,
        reason: values.reason,
        version: detail?.version,
        remark: values.remark,
      });
      message.success(abnormalType === 'LACK_OF_MATERIAL' ? '已标记缺料' : '已标记逾期');
      setAbnormalModalVisible(false);
      loadDetail();
      loadLogs();
      loadExceptionReasons();
      loadAuditNotes();
    } catch (error) {
      console.error('标记异常失败:', error);
    } finally {
      setSubmitting(false);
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
      return <span style={{ color: '#1890ff' }}>流转到合作社主任</span>;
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

  const canAccept = user?.role === 'AGRONOMIST' && detail.status === 'PENDING';
  const canOperate = user?.role === 'AGRONOMIST' && detail.status === 'ACCEPTED';

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
          返回列表
        </Button>
      </div>

      <Card
        title="采收记录核验"
        extra={
          <Space>
            {canAccept && (
              <Button type="primary" icon={<CheckOutlined />} onClick={handleAccept}>
                接单
              </Button>
            )}
            {canOperate && (
              <>
                <Button
                  type="primary"
                  icon={<CheckOutlined />}
                  onClick={handlePassClick}
                >
                  验收通过
                </Button>
                <Button danger icon={<RollbackOutlined />} onClick={handleReturn}>
                  退回
                </Button>
                <Button
                  icon={<WarningOutlined />}
                  onClick={handleMarkLackOfMaterial}
                >
                  标记缺料
                </Button>
                <Button
                  icon={<ExclamationCircleOutlined />}
                  onClick={handleMarkOverdue}
                >
                  标记逾期
                </Button>
              </>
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
              showSelect={canOperate}
              selectedIds={selectedEvidenceIds}
              onSelectedChange={setSelectedEvidenceIds}
              onRefresh={() => {}}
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

      <Modal
        title="验收通过确认"
        open={passModalVisible}
        onOk={handlePassConfirm}
        onCancel={() => {
          setPassModalVisible(false);
        }}
        okText="确认验收通过"
        cancelText="取消"
        confirmLoading={submitting}
        width={500}
      >
        <div style={{ marginBottom: 16 }}>
          <p style={{ marginBottom: 8 }}>
            已选择 <strong style={{ color: '#1890ff' }}>{selectedEvidenceIds.length}</strong> 个证据附件
          </p>
          {selectedEvidenceIds.length === 0 && (
            <p style={{ color: '#ff4d4f', marginBottom: 8 }}>
              请在"证据附件"Tab中勾选至少1个证据附件
            </p>
          )}
        </div>
        <div style={{ marginBottom: 8 }}>
          <label style={{ display: 'block', marginBottom: 4 }}>验收备注</label>
          <Input.TextArea
            value={passRemark}
            onChange={(e) => setPassRemark(e.target.value)}
            rows={3}
            placeholder="请填写验收备注（选填）"
            maxLength={200}
            showCount
          />
        </div>
      </Modal>

      <ExceptionReasonSelector
        open={returnModalVisible}
        title="退回补正"
        okText="确认退回"
        onOk={handleReturnConfirm}
        onCancel={() => setReturnModalVisible(false)}
        confirmLoading={submitting}
      />

      <ExceptionReasonSelector
        open={abnormalModalVisible}
        title={abnormalType === 'LACK_OF_MATERIAL' ? '标记缺料' : '标记逾期'}
        okText="确认标记"
        initialValues={{ exceptionType: abnormalType }}
        onOk={handleAbnormalConfirm}
        onCancel={() => setAbnormalModalVisible(false)}
        confirmLoading={submitting}
      />
    </div>
  );
};

export default VerificationDetail;
