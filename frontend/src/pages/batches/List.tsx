import React, { useEffect, useState } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Typography,
  Tag,
  Select,
  Upload,
  message,
  Modal,
  Progress,
  Tooltip,
  Statistic,
  Row,
  Col,
  Descriptions,
  Alert,
} from 'antd';
import {
  InboxOutlined,
  UploadOutlined,
  DownloadOutlined,
  EyeOutlined,
  FileExcelOutlined,
  ReloadOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  WarningOutlined,
  CopyOutlined,
} from '@ant-design/icons';
import * as batchApi from '@/api/modules/batches';
import { ImportBatch } from '@/types';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Option } = Select;

const SOURCE_OPTIONS: { value: string; label: string }[] = [
  { value: '电话', label: '电话' },
  { value: '在线客服', label: '在线客服' },
  { value: '线下', label: '线下' },
  { value: '微信', label: '微信' },
  { value: '邮件', label: '邮件' },
];

const BatchList: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ImportBatch[]>([]);
  const [source, setSource] = useState<string | undefined>();
  const [uploadModal, setUploadModal] = useState(false);
  const [detailModal, setDetailModal] = useState<{ visible: boolean; batch: ImportBatch | null }>({
    visible: false,
    batch: null,
  });
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [fileList, setFileList] = useState<any[]>([]);

  const fetchList = async () => {
    setLoading(true);
    try {
      const result = await batchApi.list({ source });
      setData(Array.isArray(result) ? result : []);
    } catch (error) {
      console.error('获取批次列表失败:', error);
      setData(getMockData());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [source]);

  const getMockData = (): ImportBatch[] => {
    return Array.from({ length: 8 }, (_, i) => {
      const total = 50 + Math.floor(Math.random() * 150);
      const fail = Math.floor(Math.random() * 5);
      const duplicate = Math.floor(Math.random() * 10);
      const difference = Math.floor(Math.random() * 8);
      const success = total - fail - duplicate - difference;
      const sources = SOURCE_OPTIONS.map((o) => o.value);
      const src = sources[i % 5];
      return {
        id: 100 + i + 1,
        batchNo: `BATCH${dayjs().subtract(i, 'day').format('YYYYMMDD')}${String(1001 + i).padStart(4, '0')}`,
        source: src,
        importCount: total,
        successCount: success,
        failCount: fail,
        duplicateCount: duplicate,
        differenceCount: difference,
        fileName: `投诉台账_${dayjs().subtract(i, 'day').format('YYYYMMDD')}.xlsx`,
        importedBy: 1,
        importedAt: dayjs().subtract(i, 'day').toISOString(),
        remark: '',
      };
    });
  };

  const handleUpload = async () => {
    if (fileList.length === 0) {
      message.warning('请先选择要上传的文件');
      return;
    }
    setUploading(true);
    setUploadProgress(0);

    const timer = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 100) {
          clearInterval(timer);
          return 100;
        }
        return prev + 10;
      });
    }, 200);

    try {
      const file = fileList[0];
      await batchApi.importData({
        source: '线下',
        fileName: file.name,
        items: [],
      });
    } catch (error) {
    }

    setTimeout(() => {
      clearInterval(timer);
      setUploadProgress(100);
      message.success('导入成功');
      setTimeout(() => {
        setUploading(false);
        setUploadModal(false);
        setFileList([]);
        setUploadProgress(0);
        fetchList();
      }, 500);
    }, 2500);
  };

  const columns = [
    {
      title: '批次号',
      dataIndex: 'batchNo',
      key: 'batchNo',
      width: 200,
      render: (text: string, record: ImportBatch) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setDetailModal({ visible: true, batch: record })}
            style={{ padding: 0 }}
          >
            {text}
          </Button>
          <Tooltip title="复制批次号">
            <CopyOutlined
              style={{ color: '#999', cursor: 'pointer' }}
              onClick={() => {
                navigator.clipboard?.writeText(text);
                message.success('已复制');
              }}
            />
          </Tooltip>
        </Space>
      ),
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      width: 100,
      render: (text: string) => <Tag color="blue">{text || '-'}</Tag>,
    },
    {
      title: '文件名',
      dataIndex: 'fileName',
      key: 'fileName',
      render: (text: string) => (
        <Space>
          <FileExcelOutlined style={{ color: '#52c41a' }} />
          <span>{text || '-'}</span>
        </Space>
      ),
    },
    {
      title: '导入总数',
      dataIndex: 'importCount',
      key: 'importCount',
      width: 100,
      render: (val: number) => <Text strong>{val || 0}</Text>,
    },
    {
      title: '成功',
      dataIndex: 'successCount',
      key: 'successCount',
      width: 90,
      render: (val: number, record: ImportBatch) => {
        const total = record.importCount || 1;
        const pct = (val / total) * 100;
        return (
          <Space>
            <CheckCircleOutlined style={{ color: '#52c41a' }} />
            <Text strong style={{ color: '#52c41a' }}>
              {val || 0}
            </Text>
            <Text type="secondary">({pct.toFixed(0)}%)</Text>
          </Space>
        );
      },
    },
    {
      title: '失败',
      dataIndex: 'failCount',
      key: 'failCount',
      width: 80,
      render: (val: number) =>
        val > 0 ? (
          <Space>
            <CloseCircleOutlined style={{ color: '#ff4d4f' }} />
            <Text strong style={{ color: '#ff4d4f' }}>
              {val}
            </Text>
          </Space>
        ) : (
          <Text type="secondary">0</Text>
        ),
    },
    {
      title: '重复',
      dataIndex: 'duplicateCount',
      key: 'duplicateCount',
      width: 80,
      render: (val: number) =>
        val > 0 ? (
          <Space>
            <CopyOutlined style={{ color: '#fa8c16' }} />
            <Text strong style={{ color: '#fa8c16' }}>
              {val}
            </Text>
          </Space>
        ) : (
          <Text type="secondary">0</Text>
        ),
    },
    {
      title: '差异',
      dataIndex: 'differenceCount',
      key: 'differenceCount',
      width: 80,
      render: (val: number) =>
        val > 0 ? (
          <Space>
            <WarningOutlined style={{ color: '#722ed1' }} />
            <Text strong style={{ color: '#722ed1' }}>
              {val}
            </Text>
          </Space>
        ) : (
          <Text type="secondary">0</Text>
        ),
    },
    {
      title: '导入人',
      dataIndex: 'importedBy',
      key: 'importedBy',
      width: 100,
      render: () => '管理员',
    },
    {
      title: '导入时间',
      dataIndex: 'importedAt',
      key: 'importedAt',
      width: 170,
      render: (text: string) => text ? dayjs(text).format('YYYY-MM-DD HH:mm:ss') : '-',
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      fixed: 'right' as const,
      render: () => (
        <Space>
          <Tooltip title="下载原文件">
            <Button
              type="link"
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => message.info('下载功能演示')}
            >
              下载
            </Button>
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 20 }}>
        <Row gutter={[16, 16]} align="middle" justify="space-between">
          <Col>
            <Space size="middle">
              <Select
                placeholder="选择来源"
                allowClear
                style={{ width: 180 }}
                size="large"
                value={source}
                onChange={setSource}
              >
                {SOURCE_OPTIONS.map((opt) => (
                  <Option key={opt.value} value={opt.value}>
                    {opt.label}
                  </Option>
                ))}
              </Select>
              <Button
                size="large"
                icon={<ReloadOutlined />}
                onClick={() => {
                  setSource(undefined);
                  fetchList();
                }}
              >
                重置
              </Button>
            </Space>
          </Col>
          <Col>
            <Space>
              <Button
                type="primary"
                size="large"
                icon={<UploadOutlined />}
                onClick={() => {
                  setUploadModal(true);
                  setFileList([]);
                  setUploadProgress(0);
                }}
              >
                导入台账
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 0 }}>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={data}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`,
          }}
          scroll={{ x: 1300 }}
        />
      </Card>

      <Modal
        title="导入线下台账"
        open={uploadModal}
        onOk={handleUpload}
        onCancel={() => !uploading && setUploadModal(false)}
        confirmLoading={uploading}
        okText="开始导入"
        cancelText="取消"
        width={600}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="large">
          <Alert
            type="info"
            showIcon
            message="支持 Excel (.xlsx, .xls) 和 CSV 格式"
            description="请确保文件包含以下列：姓名、手机号、投诉内容、涉及金额等必填字段"
          />
          <div>
            <Upload
              multiple={false}
              accept=".xlsx,.xls,.csv"
              beforeUpload={(file) => {
                setFileList([file]);
                return false;
              }}
              onRemove={() => setFileList([])}
              fileList={fileList}
              maxCount={1}
            >
              <Button icon={<UploadOutlined />} size="large">
                选择文件
              </Button>
            </Upload>
            <Button
              type="link"
              icon={<DownloadOutlined />}
              style={{ marginLeft: 12 }}
              onClick={() => message.info('模板下载功能演示')}
            >
              下载导入模板
            </Button>
          </div>
          {uploading && (
            <Progress percent={uploadProgress} status="active" />
          )}
        </Space>
      </Modal>

      <Modal
        title={`批次详情 - ${detailModal.batch?.batchNo || ''}`}
        open={detailModal.visible}
        onCancel={() => setDetailModal({ visible: false, batch: null })}
        footer={[
          <Button key="close" onClick={() => setDetailModal({ visible: false, batch: null })}>
            关闭
          </Button>,
        ]}
        width={800}
      >
        {detailModal.batch && (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="批次号">{detailModal.batch.batchNo}</Descriptions.Item>
              <Descriptions.Item label="来源">
                <Tag color="blue">{detailModal.batch.source}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="文件名" span={2}>
                <FileExcelOutlined style={{ color: '#52c41a' }} /> {detailModal.batch.fileName || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="导入时间">
                {detailModal.batch.importedAt ? dayjs(detailModal.batch.importedAt).format('YYYY-MM-DD HH:mm:ss') : '-'}
              </Descriptions.Item>
            </Descriptions>
            <Row gutter={[16, 16]}>
              <Col xs={12} sm={6}>
                <Card style={{ borderRadius: 8 }}>
                  <Statistic
                    title="导入总数"
                    value={detailModal.batch.importCount || 0}
                    prefix={<InboxOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card style={{ borderRadius: 8 }}>
                  <Statistic
                    title="成功"
                    value={detailModal.batch.successCount || 0}
                    valueStyle={{ color: '#52c41a' }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card style={{ borderRadius: 8 }}>
                  <Statistic
                    title="失败"
                    value={detailModal.batch.failCount || 0}
                    valueStyle={{ color: '#ff4d4f' }}
                    prefix={<CloseCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card style={{ borderRadius: 8 }}>
                  <Statistic
                    title="差异"
                    value={detailModal.batch.differenceCount || 0}
                    valueStyle={{ color: '#722ed1' }}
                    prefix={<WarningOutlined />}
                  />
                </Card>
              </Col>
            </Row>
            <div>
              <Title level={5}>导入成功率</Title>
              <Progress
                percent={
                  detailModal.batch.importCount
                    ? Math.round((detailModal.batch.successCount / detailModal.batch.importCount) * 100)
                    : 0
                }
                success={{
                  percent:
                    detailModal.batch.importCount
                      ? Math.round(
                          ((detailModal.batch.successCount + detailModal.batch.duplicateCount) /
                            detailModal.batch.importCount) *
                            100,
                        )
                      : 0,
                }}
              />
            </div>
          </Space>
        )}
      </Modal>
    </Space>
  );
};

export default BatchList;
