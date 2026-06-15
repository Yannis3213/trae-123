import React, { useState, useRef } from 'react';
import {
  Card,
  Button,
  Space,
  Table,
  Tag,
  Upload,
  message,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  Row,
  Col,
  Statistic,
  Alert,
  Tabs,
  Divider,
  Typography,
  Popconfirm,
  Tooltip,
  List,
} from 'antd';
import {
  UploadOutlined,
  FileExcelOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  WarningOutlined,
  ExclamationCircleOutlined,
  PlusOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  FileAddOutlined,
  SaveOutlined,
  ReloadOutlined,
  ArrowLeftOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import {
  importValidateApi,
  importExecuteApi,
  importUploadApi,
} from '../api';
import { useAuthStore, UserRole } from '../store/auth';

const { Option } = Select;
const { Text, Title } = Typography;
const { TextArea } = Input;

interface ValidationRow {
  rowIndex: number;
  valid: boolean;
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
  duplicateWith?: string;
  data: any;
  originalData: string;
  differences: string[];
}

const ImportPage: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [rows, setRows] = useState<any[]>([]);
  const [validations, setValidations] = useState<ValidationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [manualForm] = Form.useForm();
  const [manualModal, setManualModal] = useState(false);
  const fileInputRef = useRef<any>(null);

  const isRegistrar = user?.role === UserRole.INVITATION_REGISTRAR;

  const canExecuteImport = isRegistrar && validations.length > 0 &&
    validations.some(v => v.valid && !v.isDuplicate);

  const handleFileUpload = async (file: File) => {
    setLoading(true);
    try {
      const res = await importUploadApi(file);
      setRows(res.rows || []);
      setValidations(res.validations || []);
      setImportResult(null);
      message.success(`解析成功，共 ${(res.rows || []).length} 条记录`);
    } catch (e: any) {
      message.error(e?.message || '文件解析失败');
    } finally {
      setLoading(false);
    }
    return false;
  };

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        邀约单号: '（选填）',
        媒体名称: '新华社',
        媒体类别: '国家级通讯社',
        记者姓名: '陈记者',
        记者电话: '13800000001',
        记者邮箱: 'chen@xinhua.example',
        采访日期: '2026-06-20',
        采访地点: '总部大厦3楼会议室',
        采访主题: '战略发布会专题采访',
        嘉宾姓名: '刘总裁',
        嘉宾职务: '集团总裁',
        嘉宾确认日期: '2026-06-15',
        批次号: '（选填）',
        来源: '线下台账',
      },
      {
        邀约单号: '',
        媒体名称: '人民日报',
        媒体类别: '国家级报纸',
        记者姓名: '孙记者',
        记者电话: '13800000002',
        记者邮箱: 'sun@people.example',
        采访日期: '2026-06-25',
        采访地点: '北京分公司会议厅',
        采访主题: '绿色能源战略专访',
        嘉宾姓名: '周副总裁',
        嘉宾职务: '分管能源业务副总裁',
        嘉宾确认日期: '',
        批次号: '',
        来源: '线下台账',
      },
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '媒体邀约单导入模板');
    XLSX.writeFile(wb, '媒体邀约单导入模板.xlsx');
    message.success('模板已下载');
  };

  const handleValidate = async () => {
    if (rows.length === 0) {
      message.warning('请先上传或录入数据');
      return;
    }
    setLoading(true);
    try {
      const res = await importValidateApi(rows);
      setValidations(res);
      setImportResult(null);
      const valid = res.filter((v: ValidationRow) => v.valid).length;
      const dup = res.filter((v: ValidationRow) => v.isDuplicate).length;
      message.info(
        `校验完成：共 ${res.length} 条，通过 ${valid} 条，重复 ${dup} 条`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!isRegistrar) {
      message.error('只有媒体邀约登记员可以执行导入');
      return;
    }
    Modal.confirm({
      title: '确认执行批量导入？',
      icon: <ExclamationCircleOutlined />,
      content: (
        <div>
          <p>将导入所有校验通过的记录，重复记录将被拦截。</p>
          <p>
            <Text type="warning">
              请仔细核对校验结果，导入后状态将自动推进到「待提交」，由登记员逐个提交审核。
            </Text>
          </p>
        </div>
      ),
      okText: '确认导入',
      cancelText: '取消',
      onOk: async () => {
        setLoading(true);
        try {
          const res = await importExecuteApi(validations);
          setImportResult(res);
          message.success(
            `导入完成：成功 ${res.success}，失败 ${res.failed}，重复 ${res.duplicates}`
          );
        } finally {
          setLoading(false);
        }
      },
    });
  };

  const handleAddRow = (values: any) => {
    const newRow = {
      invitationNo: values.invitationNo,
      mediaName: values.mediaName,
      mediaCategory: values.mediaCategory,
      reporterName: values.reporterName,
      reporterPhone: values.reporterPhone,
      reporterEmail: values.reporterEmail,
      interviewDate: values.interviewDate
        ? values.interviewDate.format('YYYY-MM-DD')
        : '',
      interviewLocation: values.interviewLocation,
      interviewTopic: values.interviewTopic,
      guestName: values.guestName,
      guestTitle: values.guestTitle,
      guestConfirmDate: values.guestConfirmDate
        ? values.guestConfirmDate.format('YYYY-MM-DD')
        : '',
      batchNo: values.batchNo,
      source: values.source || '手动录入',
    };
    setRows([...rows, newRow]);
    setManualModal(false);
    manualForm.resetFields();
    if (validations.length > 0) {
      handleValidate();
    }
    message.success('已添加一行，请点击校验查看结果');
  };

  const handleRemoveRow = (idx: number) => {
    const newRows = [...rows];
    newRows.splice(idx, 1);
    setRows(newRows);
    if (validations.length > 0) {
      setValidations([]);
    }
  };

  const handleClearAll = () => {
    Modal.confirm({
      title: '清空所有数据？',
      onOk: () => {
        setRows([]);
        setValidations([]);
        setImportResult(null);
        message.success('已清空');
      },
    });
  };

  const getValidationColor = (v: ValidationRow) => {
    if (!v.valid) return 'error';
    if (v.isDuplicate) return 'magenta';
    if (v.warnings.length > 0) return 'warning';
    return 'success';
  };

  const getValidationText = (v: ValidationRow) => {
    if (!v.valid) return '校验失败';
    if (v.isDuplicate) return '重复将被拦截';
    if (v.warnings.length > 0) return '校验通过(含警告)';
    return '校验通过';
  };

  const stats = {
    total: validations.length,
    valid: validations.filter((v) => v.valid && !v.isDuplicate).length,
    invalid: validations.filter((v) => !v.valid).length,
    duplicates: validations.filter((v) => v.isDuplicate).length,
    warnings: validations.filter((v) => v.warnings.length > 0 && v.valid).length,
  };

  const dataColumns = [
    {
      title: '行号',
      dataIndex: 'idx',
      key: 'idx',
      width: 60,
      fixed: 'left' as const,
      render: (_: any, __: any, i: number) => i + 1,
    },
    {
      title: '媒体名称',
      dataIndex: 'mediaName',
      key: 'mediaName',
      width: 140,
      render: (v: string, r: any, i: number) => {
        const val = validations[i];
        const hasError = val?.errors?.some((e: string) =>
          e.includes('媒体名称')
        );
        return <span style={{ color: hasError ? '#ff4d4f' : undefined }}>{v}</span>;
      },
    },
    {
      title: '媒体类别',
      dataIndex: 'mediaCategory',
      key: 'mediaCategory',
      width: 120,
    },
    {
      title: '记者姓名',
      dataIndex: 'reporterName',
      key: 'reporterName',
      width: 100,
    },
    {
      title: '记者电话',
      dataIndex: 'reporterPhone',
      key: 'reporterPhone',
      width: 120,
    },
    {
      title: '记者邮箱',
      dataIndex: 'reporterEmail',
      key: 'reporterEmail',
      width: 180,
    },
    {
      title: '采访日期',
      dataIndex: 'interviewDate',
      key: 'interviewDate',
      width: 110,
      render: (v: string) => v || '-',
    },
    {
      title: '采访地点',
      dataIndex: 'interviewLocation',
      key: 'interviewLocation',
      width: 150,
    },
    {
      title: '采访主题',
      dataIndex: 'interviewTopic',
      key: 'interviewTopic',
      width: 200,
    },
    {
      title: '嘉宾姓名',
      dataIndex: 'guestName',
      key: 'guestName',
      width: 100,
    },
    {
      title: '嘉宾职务',
      dataIndex: 'guestTitle',
      key: 'guestTitle',
      width: 140,
    },
    {
      title: '批次号',
      dataIndex: 'batchNo',
      key: 'batchNo',
      width: 140,
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      width: 110,
    },
    {
      title: '校验结果',
      key: 'result',
      width: 150,
      fixed: 'right' as const,
      render: (_: any, __: any, i: number) => {
        const val = validations[i];
        if (!val) {
          return <Tag>未校验</Tag>;
        }
        return (
          <div>
            <Tag color={getValidationColor(val)} icon={
              !val.valid ? <CloseCircleOutlined /> :
              val.isDuplicate ? <WarningOutlined /> :
              val.warnings.length > 0 ? <WarningOutlined /> :
              <CheckCircleOutlined />
            }>
              {getValidationText(val)}
            </Tag>
            {isRegistrar && (
              <Button
                size="small"
                type="text"
                danger
                icon={<DeleteOutlined />}
                onClick={() => handleRemoveRow(i)}
                style={{ marginTop: 4 }}
              >
                删除
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const expandedRowRender = (_: any, i: number) => {
    const val = validations[i];
    if (!val) return <div>请点击上方「执行校验」查看详细校验结果</div>;
    return (
      <div style={{ padding: '0 16px' }}>
        {val.errors.length > 0 && (
          <div style={{ marginBottom: 8 }}>
            <Text strong type="danger">
              <CloseCircleOutlined /> 错误：
            </Text>
            <List
              size="small"
              dataSource={val.errors}
              renderItem={(e) => (
                <List.Item>
                  <Text type="danger">- {e}</Text>
                </List.Item>
              )}
              style={{ marginLeft: 20 }}
            />
          </div>
        )}
        {val.warnings.length > 0 && (
          <div style={{ marginBottom: 8 }}>
            <Text strong style={{ color: '#faad14' }}>
              <WarningOutlined /> 警告：
            </Text>
            <List
              size="small"
              dataSource={val.warnings}
              renderItem={(w) => (
                <List.Item>
                  <Text style={{ color: '#faad14' }}>- {w}</Text>
                </List.Item>
              )}
              style={{ marginLeft: 20 }}
            />
          </div>
        )}
        {val.differences.length > 0 && (
          <div style={{ marginBottom: 8 }}>
            <Text strong type="secondary">
              <InfoCircleOutlined /> 与系统差异：
            </Text>
            <List
              size="small"
              dataSource={val.differences}
              renderItem={(d) => (
                <List.Item>
                  <Text type="secondary">- {d}</Text>
                </List.Item>
              )}
              style={{ marginLeft: 20 }}
            />
          </div>
        )}
        {val.isDuplicate && val.duplicateWith && (
          <Alert
            type="warning"
            showIcon
            message={`该记录与系统内 ${val.duplicateWith} 重复，将被拦截不入库`}
          />
        )}
      </div>
    );
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/invitations')}>
            返回列表
          </Button>
          <Title level={4} style={{ margin: 0 }}>
            <UploadOutlined style={{ marginRight: 8 }} />
            批量导入 - 线下台账校验
          </Title>
        </Space>
        <Space>
          <Button
            icon={<FileExcelOutlined />}
            onClick={handleDownloadTemplate}
          >
            下载模板
          </Button>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => {
              setImportResult(null);
            }}
          >
            重置
          </Button>
          {isRegistrar && (
            <Button
              icon={<FileAddOutlined />}
              onClick={() => setManualModal(true)}
            >
              手动录入
            </Button>
          )}
        </Space>
      </div>

      <Alert
        type="info"
        showIcon
        icon={<InfoCircleOutlined />}
        message="导入流程说明"
        description={
          <ol style={{ margin: '8px 0 0 20px', padding: 0 }}>
            <li>上传 Excel 或手动录入数据（支持重复检测、格式校验、差异对比）</li>
            <li>点击「执行校验」查看每条记录的校验结果、警告信息和差异说明</li>
            {isRegistrar && (
              <li>
                <Text strong>媒体邀约登记员</Text>
                ：点击「执行导入」将校验通过的记录入库（状态=待提交），重复记录会自动拦截并生成异常单
              </li>
            )}
            {!isRegistrar && (
              <li>
                <Text type="warning">
                  当前账号权限仅可进行校验预览，需由「媒体邀约登记员」执行正式入库
                </Text>
              </li>
            )}
          </ol>
        }
        style={{ marginBottom: 16 }}
      />

      {importResult && (
        <Alert
          type={importResult.failed > 0 ? 'warning' : 'success'}
          showIcon
          message={`批次 ${importResult.batchNo} 导入完成`}
          description={
            <Space size="large">
              <Text>总数: <Text strong>{importResult.total}</Text></Text>
              <Text type="success">成功: <Text strong>{importResult.success}</Text></Text>
              <Text type="danger">失败: <Text strong>{importResult.failed}</Text></Text>
              <Text type="warning">重复拦截: <Text strong>{importResult.duplicates}</Text></Text>
            </Space>
          }
          style={{ marginBottom: 16 }}
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => navigate('/invitations')}
            >
              查看邀约单列表
            </Button>
          }
        />
      )}

      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="数据总数"
              value={rows.length}
              prefix={<FileAddOutlined />}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="校验通过"
              value={stats.valid}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="校验失败"
              value={stats.invalid}
              prefix={<CloseCircleOutlined />}
              valueStyle={{ color: '#ff4d4f' }}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="重复记录"
              value={stats.duplicates}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ color: '#eb2f96' }}
            />
          </Card>
        </Col>
        <Col span={4.8}>
          <Card>
            <Statistic
              title="警告"
              value={stats.warnings}
              prefix={<WarningOutlined />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
      </Row>

      <Card>
        <div
          style={{
            padding: 24,
            border: '2px dashed #d9d9d9',
            borderRadius: 8,
            textAlign: 'center',
            marginBottom: 16,
            background: validations.length > 0 ? '#f6ffed' : '#fafafa',
          }}
        >
          <Upload
            beforeUpload={handleFileUpload}
            multiple={false}
            accept=".xlsx,.xls,.csv"
            showUploadList={false}
          >
            <Button
              size="large"
              type="primary"
              icon={<UploadOutlined />}
              loading={loading}
              style={{ marginRight: 12 }}
            >
              上传 Excel 文件
            </Button>
          </Upload>
          <Tooltip title="支持 .xlsx / .xls / .csv 格式，建议先下载模板填写">
            <Button size="large" icon={<FileExcelOutlined />}>
              支持的格式：.xlsx .xls .csv
            </Button>
          </Tooltip>
          <p style={{ margin: '12px 0 0 0', color: '#888', fontSize: 13 }}>
            或点击右上角「手动录入」按钮逐条添加
          </p>
        </div>

        <div style={{ marginBottom: 16, textAlign: 'right' }}>
          <Space>
            <Popconfirm
              title="清空所有数据？"
              onConfirm={handleClearAll}
              disabled={rows.length === 0}
            >
              <Button danger icon={<DeleteOutlined />} disabled={rows.length === 0}>
                清空
              </Button>
            </Popconfirm>
            <Button
              icon={<PlayCircleOutlined />}
              onClick={handleValidate}
              loading={loading}
              disabled={rows.length === 0}
            >
              执行校验
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleExecuteImport}
              loading={loading}
              disabled={!canExecuteImport}
            >
              执行导入入库
            </Button>
          </Space>
        </div>

        <Table
          dataSource={rows}
          columns={dataColumns}
          rowKey={(_, i) => `row-${i}`}
          size="small"
          scroll={{ x: 1600 }}
          loading={loading}
          expandable={{
            expandedRowRender,
            expandRowByClick: true,
          }}
          pagination={{
            pageSize: 20,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 条`,
          }}
        />
      </Card>

      <Modal
        title="手动录入 - 新增邀约单"
        open={manualModal}
        onCancel={() => {
          setManualModal(false);
          manualForm.resetFields();
        }}
        footer={null}
        width={720}
        destroyOnClose
      >
        <Form
          form={manualForm}
          layout="vertical"
          onFinish={handleAddRow}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                label="媒体名称 *"
                name="mediaName"
                rules={[{ required: true, message: '必填' }]}
              >
                <Input placeholder="如：新华社" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="媒体类别" name="mediaCategory">
                <Input placeholder="如：国家级通讯社" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="记者姓名" name="reporterName">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="记者电话" name="reporterPhone">
                <Input />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="记者邮箱" name="reporterEmail">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="采访日期" name="interviewDate">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="采访地点" name="interviewLocation">
                <Input />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="采访主题" name="interviewTopic">
                <TextArea rows={2} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="嘉宾姓名" name="guestName">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="嘉宾职务" name="guestTitle">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="嘉宾确认日期" name="guestConfirmDate">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="批次号" name="batchNo">
                <Input placeholder="选填" />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="来源" name="source">
                <Input placeholder="如：线下台账、客户经理提交" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button
                onClick={() => {
                  setManualModal(false);
                  manualForm.resetFields();
                }}
              >
                取消
              </Button>
              <Button type="primary" htmlType="submit">
                添加
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default ImportPage;
