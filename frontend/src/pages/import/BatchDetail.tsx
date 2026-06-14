import { useState, useEffect } from 'react';
import {
  Card,
  Descriptions,
  Table,
  Button,
  Space,
  Tag,
  Tabs,
  message,
  Row,
  Col,
  Statistic,
  Collapse,
  Badge,
} from 'antd';
import {
  ArrowLeftOutlined,
  SyncOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import type { ColumnsType } from 'antd/es/table';
import type {
  ImportBatch,
  ImportRecord,
  ImportRecordStatus,
  BatchDiffRecord,
} from '@/types';
import {
  ImportRecordStatusMap,
  ImportRecordStatusColor,
  BatchStatusMap,
  BatchStatusColor,
} from '@/types';
import { getBatchDetail, getBatchDiff, retryBatch } from '@/api/import';

const { TabPane } = Tabs;
const { Panel } = Collapse;

const BatchDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(false);
  const [batch, setBatch] = useState<ImportBatch | null>(null);
  const [records, setRecords] = useState<ImportRecord[]>([]);
  const [diffData, setDiffData] = useState<{
    batchId: number;
    batchNo: string;
    diffs: BatchDiffRecord[];
  } | null>(null);
  const [filterType, setFilterType] = useState<string>('all');

  const fetchData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [batchData, diffResult] = await Promise.all([
        getBatchDetail(Number(id)),
        getBatchDiff(Number(id)),
      ]);
      setBatch(batchData);
      setRecords(batchData.records || []);
      setDiffData(diffResult);
    } catch (error) {
      console.error('获取批次详情失败:', error);
      message.error('获取批次详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  const handleRetry = async () => {
    if (!id) return;
    try {
      const result = await retryBatch(Number(id));
      message.success(
        `重试完成：共 ${result.retryCount} 条，成功 ${result.successCount} 条，失败 ${result.failCount} 条`
      );
      fetchData();
    } catch (error) {
      console.error('重试失败:', error);
      message.error('重试失败');
    }
  };

  const recordColumns: ColumnsType<ImportRecord> = [
    {
      title: '行号',
      dataIndex: 'rowNo',
      key: 'rowNo',
      width: 80,
    },
    {
      title: '记录编号',
      dataIndex: 'recordNo',
      key: 'recordNo',
      width: 140,
    },
    {
      title: '原始数据',
      dataIndex: 'rawData',
      key: 'rawData',
      width: 200,
      ellipsis: true,
      render: (rawData: string) => {
        try {
          const data = JSON.parse(rawData);
          return data.title || data.recordNo || '-';
        } catch {
          return '-';
        }
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: ImportRecordStatus) => (
        <Tag color={ImportRecordStatusColor[status]}>
          {ImportRecordStatusMap[status]}
        </Tag>
      ),
    },
    {
      title: '错误信息',
      dataIndex: 'errorMessage',
      key: 'errorMessage',
      ellipsis: true,
      render: (text) => text || '-',
    },
    {
      title: '关联记录ID',
      dataIndex: 'recordId',
      key: 'recordId',
      width: 120,
      render: (id) => id || '-',
    },
  ];

  const renderDiffContent = (record: BatchDiffRecord) => {
    const rawData = record.rawData || {};
    const currentData = record.currentData;

    const fields = [
      { key: 'title', label: '标题' },
      { key: 'cropType', label: '作物类型' },
      { key: 'quantity', label: '数量' },
      { key: 'unit', label: '单位' },
      { key: 'harvestDate', label: '采收日期' },
      { key: 'fieldLocation', label: '田块位置' },
      { key: 'status', label: '状态' },
      { key: 'version', label: '版本' },
    ];

    return (
      <div>
        <Descriptions size="small" column={2} bordered>
          {fields.map((field) => {
            const rawValue = rawData[field.key] ?? '-';
            const currentValue = currentData ? currentData[field.key as keyof typeof currentData] ?? '-' : '-';
            const hasDiff = currentData && String(rawValue) !== String(currentValue);

            return (
              <Descriptions.Item key={field.key} label={field.label}>
                {hasDiff ? (
                  <div>
                    <div style={{ textDecoration: 'line-through', color: '#ff4d4f' }}>
                      导入值: {String(rawValue)}
                    </div>
                    <div style={{ color: '#52c41a' }}>
                      当前值: {String(currentValue)}
                    </div>
                  </div>
                ) : (
                  <span>{String(currentValue || rawValue)}</span>
                )}
              </Descriptions.Item>
            );
          })}
        </Descriptions>
      </div>
    );
  };

  const filteredRecords = records.filter((record) => {
    if (filterType === 'all') return true;
    return record.status === filterType;
  });

  if (!batch) {
    return <div style={{ padding: 24 }}>加载中...</div>;
  }

  const statusInfo = {
    text: BatchStatusMap[batch.status as keyof typeof BatchStatusMap],
    color: BatchStatusColor[batch.status as keyof typeof BatchStatusColor],
  };

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/import/batches')}>
            返回批次列表
          </Button>
          <Button icon={<SyncOutlined />} onClick={fetchData}>
            刷新
          </Button>
          {batch.failCount > 0 && batch.status === 'FAILED' && (
            <Button type="primary" icon={<SyncOutlined />} onClick={handleRetry}>
              失败重试
            </Button>
          )}
        </Space>
      </Card>

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="总记录数"
              value={batch.totalCount}
              prefix={<ExclamationCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="成功"
              value={batch.successCount}
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="失败"
              value={batch.failCount}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<CloseCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="状态"
              value={statusInfo.text}
              valueStyle={{ color: statusInfo.color }}
            />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }} title="批次信息">
        <Descriptions column={2} bordered>
          <Descriptions.Item label="批次号">{batch.batchNo}</Descriptions.Item>
          <Descriptions.Item label="来源">{batch.source}</Descriptions.Item>
          <Descriptions.Item label="导入时间">{String(batch.importedAt)}</Descriptions.Item>
          <Descriptions.Item label="导入人">{batch.importedBy}</Descriptions.Item>
          <Descriptions.Item label="状态" span={2}>
            <Tag color={statusInfo.color}>{statusInfo.text}</Tag>
          </Descriptions.Item>
          {batch.remark && (
            <Descriptions.Item label="备注" span={2}>
              {batch.remark}
            </Descriptions.Item>
          )}
        </Descriptions>
      </Card>

      <Card>
        <Tabs defaultActiveKey="records">
          <TabPane tab="导入记录" key="records">
            <Space style={{ marginBottom: 16 }}>
              <Button
                type={filterType === 'all' ? 'primary' : 'default'}
                onClick={() => setFilterType('all')}
              >
                全部
              </Button>
              <Button
                type={filterType === 'SUCCESS' ? 'primary' : 'default'}
                onClick={() => setFilterType('SUCCESS')}
              >
                成功
              </Button>
              <Button
                type={filterType === 'FAILED' ? 'primary' : 'default'}
                onClick={() => setFilterType('FAILED')}
              >
                失败
              </Button>
              <Button
                type={filterType === 'PENDING' ? 'primary' : 'default'}
                onClick={() => setFilterType('PENDING')}
              >
                待处理
              </Button>
            </Space>
            <Table
              rowKey="id"
              loading={loading}
              columns={recordColumns}
              dataSource={filteredRecords}
              scroll={{ x: 1000 }}
              pagination={{
                pageSize: 10,
                showSizeChanger: true,
                showQuickJumper: true,
                showTotal: (total) => `共 ${total} 条`,
              }}
            />
          </TabPane>
          <TabPane tab="差异对比" key="diff">
            {diffData && diffData.diffs.length > 0 ? (
              <Collapse defaultActiveKey={[]}>
                {diffData.diffs.map((diff, index) => (
                  <Panel
                    key={diff.importRecordId}
                    header={
                      <Space>
                        <span>行号: {index + 1}</span>
                        <span>记录编号: {diff.recordNo}</span>
                        {diff.hasChanges ? (
                          <Badge status="warning" text="有变更" />
                        ) : (
                          <Badge status="success" text="无变更" />
                        )}
                        {diff.currentData ? (
                          <Tag color="green">记录存在</Tag>
                        ) : (
                          <Tag color="red">记录不存在</Tag>
                        )}
                      </Space>
                    }
                  >
                    {renderDiffContent(diff)}
                  </Panel>
                ))}
              </Collapse>
            ) : (
              <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                暂无差异数据
              </div>
            )}
          </TabPane>
        </Tabs>
      </Card>
    </div>
  );
};

export default BatchDetail;
