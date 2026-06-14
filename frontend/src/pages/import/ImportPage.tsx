import { useState } from 'react';
import {
  Card,
  Upload,
  Button,
  Space,
  Table,
  message,
  Alert,
  Tabs,
  Statistic,
  Row,
  Col,
  Progress,
  Tag,
} from 'antd';
import {
  UploadOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import type { UploadProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { ImportResultItem, HarvestFormData } from '@/types';
import { batchImport } from '@/api/import';

const { Dragger } = Upload;
const { TabPane } = Tabs;

const ImportPage = () => {
  const navigate = useNavigate();
  const [fileList, setFileList] = useState<any[]>([]);
  const [previewData, setPreviewData] = useState<HarvestFormData[]>([]);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [imported, setImported] = useState(false);
  const [importResult, setImportResult] = useState<{
    batchId: number;
    batchNo: string;
    totalCount: number;
    successCount: number;
    failCount: number;
    results: ImportResultItem[];
  } | null>(null);

  const uploadProps: UploadProps = {
    fileList,
    accept: '.csv,.xlsx,.xls',
    beforeUpload: (file) => {
      setFileList([file]);
      simulatePreview(file);
      return false;
    },
    onRemove: () => {
      setFileList([]);
      setPreviewData([]);
      setImported(false);
      setImportResult(null);
    },
  };

  const simulatePreview = (file: File) => {
    message.loading('正在解析文件...');
    setTimeout(() => {
      message.success('文件解析成功');
      const mockData: HarvestFormData[] = Array.from({ length: 10 }, (_, i) => ({
        recordNo: `HS${2024100 + i}`,
        title: `采收记录${i + 1}`,
        cropType: '春小麦',
        harvestDate: '2024-06-15',
        quantity: 1000 + i * 100,
        unit: '公斤',
        fieldLocation: '一号田',
        currentHandler: '张三',
      }));
      setPreviewData(mockData);
    }, 1000);
  };

  const handleImport = async () => {
    if (fileList.length === 0) {
      message.warning('请先上传文件');
      return;
    }
    setImporting(true);
    setImportProgress(0);

    try {
      const result = await batchImport({
        source: '文件导入',
        remark: '批量导入',
        items: previewData,
      });
      setImportResult(result);
      setImported(true);
      message.success('导入完成');
    } catch (error) {
      console.error('导入失败:', error);
      message.error('导入失败');
    } finally {
      setImporting(false);
      setImportProgress(100);
    }
  };

  const previewColumns: ColumnsType<HarvestFormData & { rowNo: number }> = [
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
      width: 120,
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      width: 150,
    },
    {
      title: '作物类型',
      dataIndex: 'cropType',
      key: 'cropType',
      width: 100,
    },
    {
      title: '采收日期',
      dataIndex: 'harvestDate',
      key: 'harvestDate',
      width: 120,
    },
    {
      title: '数量',
      key: 'quantity',
      width: 120,
      render: (_, record) => `${record.quantity} ${record.unit}`,
    },
    {
      title: '田块位置',
      dataIndex: 'fieldLocation',
      key: 'fieldLocation',
      width: 100,
    },
    {
      title: '当前处理人',
      dataIndex: 'currentHandler',
      key: 'currentHandler',
      width: 100,
    },
  ];

  const resultColumns: ColumnsType<ImportResultItem> = [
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
      width: 120,
    },
    {
      title: '状态',
      dataIndex: 'success',
      key: 'success',
      width: 100,
      render: (success) => (
        <Tag color={success ? 'green' : 'red'}>
          {success ? '成功' : '失败'}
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
  ];

  const previewDataWithRowNo = previewData.map((item, index) => ({
    ...item,
    rowNo: index + 1,
  }));

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space>
          <Button type="primary" onClick={() => navigate('/import/batches')}>
            查看批次列表
          </Button>
        </Space>
      </Card>

      <Row gutter={24} style={{ marginBottom: 16 }}>
        <Col span={12}>
          <Card title="上传文件">
            <Dragger {...uploadProps} multiple={false}>
              <p className="ant-upload-drag-icon">
                <UploadOutlined />
              </p>
              <p className="ant-upload-text">点击或拖拽文件到此处上传</p>
              <p className="ant-upload-hint">支持 CSV、Excel 格式的离线台账文件</p>
            </Dragger>

            {importing && (
              <div style={{ marginTop: 20 }}>
                <Progress percent={importProgress} status="active" />
                <p style={{ textAlign: 'center', marginTop: 8, color: '#666' }}>
                  正在导入中，请稍候...
                </p>
              </div>
            )}

            {imported && importResult && (
              <Alert
                style={{ marginTop: 20 }}
                message="导入完成"
                description={`批次号：${importResult.batchNo}，成功 ${importResult.successCount} 条，失败 ${importResult.failCount} 条`}
                type="success"
                showIcon
                action={
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => navigate(`/import/batches/${importResult.batchId}`)}
                  >
                    查看详情
                  </Button>
                }
              />
            )}

            {previewData.length > 0 && !importing && !imported && (
              <div style={{ marginTop: 20 }}>
                <Space>
                  <Button type="primary" icon={<UploadOutlined />} onClick={handleImport}>
                    确认导入
                  </Button>
                </Space>
              </div>
            )}
          </Card>
        </Col>

        <Col span={12}>
          <Card title="导入说明">
            <div style={{ lineHeight: 2 }}>
              <p><strong>文件格式：</strong>支持 CSV、Excel（.xlsx/.xls）格式</p>
              <p><strong>必填字段：</strong>记录编号、标题、作物类型、采收日期、数量、单位、田块位置、当前处理人</p>
              <p><strong>数据校验：</strong>系统会自动校验数据的完整性和准确性</p>
              <p><strong>导入结果：</strong>导入完成后可查看成功/失败明细，并支持失败重试</p>
              <p style={{ color: '#faad14' }}><FileTextOutlined /> 请确保文件格式正确，以免导入失败</p>
            </div>
          </Card>

          {imported && importResult && (
            <Row gutter={16} style={{ marginTop: 16 }}>
              <Col span={8}>
                <Card>
                  <Statistic
                    title="总记录数"
                    value={importResult.totalCount}
                    prefix={<FileTextOutlined />}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card>
                  <Statistic
                    title="成功"
                    value={importResult.successCount}
                    valueStyle={{ color: '#52c41a' }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card>
                  <Statistic
                    title="失败"
                    value={importResult.failCount}
                    valueStyle={{ color: '#ff4d4f' }}
                    prefix={<CloseCircleOutlined />}
                  />
                </Card>
              </Col>
            </Row>
          )}
        </Col>
      </Row>

      {previewData.length > 0 && (
        <Card title="导入预览（前10条）">
          <Table
            rowKey="rowNo"
            columns={previewColumns}
            dataSource={previewDataWithRowNo}
            pagination={false}
            scroll={{ x: 1000 }}
          />
        </Card>
      )}

      {imported && importResult && (
        <Card title="导入结果" style={{ marginTop: 16 }}>
          <Tabs defaultActiveKey="all">
            <TabPane tab="全部" key="all">
              <Table
                rowKey="rowNo"
                columns={resultColumns}
                dataSource={importResult.results}
                pagination={false}
                scroll={{ x: 800 }}
              />
            </TabPane>
            <TabPane tab="成功" key="success">
              <Table
                rowKey="rowNo"
                columns={resultColumns}
                dataSource={importResult.results.filter((r) => r.success)}
                pagination={false}
                scroll={{ x: 800 }}
              />
            </TabPane>
            <TabPane tab="失败" key="fail">
              <Table
                rowKey="rowNo"
                columns={resultColumns}
                dataSource={importResult.results.filter((r) => !r.success)}
                pagination={false}
                scroll={{ x: 800 }}
              />
            </TabPane>
          </Tabs>
        </Card>
      )}
    </div>
  );
};

export default ImportPage;
