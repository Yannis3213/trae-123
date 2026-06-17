import React, { useEffect, useState } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Typography,
  Tag,
  Select,
  Input,
  Switch,
  message,
  Tooltip,
  Drawer,
  Descriptions,
  Row,
  Col,
  Alert,
  Empty,
} from 'antd';
import {
  FileTextOutlined,
  EyeOutlined,
  ReloadOutlined,
  CopyOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  WarningOutlined,
  InfoCircleOutlined,
  ArrowRightOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import * as batchApi from '@/api/modules/batches';
import { ImportBatch, UserRole, LedgerRecord } from '@/types';
import StatusTag from '@/components/StatusTag';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Option } = Select;
const { Search } = Input;

const SOURCE_OPTIONS: { value: string; label: string }[] = [
  { value: '呼叫中心', label: '呼叫中心' },
  { value: '营业厅', label: '营业厅' },
  { value: '线上平台', label: '线上平台' },
  { value: '其他', label: '其他' },
];

const IMPORT_STATUS_MAP: Record<string, { label: string; color: string }> = {
  '成功': { label: '导入成功', color: 'green' },
  '重复拦截': { label: '重复拦截', color: 'orange' },
  '差异待核': { label: '差异待核', color: 'purple' },
  '重复+差异': { label: '重复+差异', color: 'volcano' },
  '失败': { label: '导入失败', color: 'red' },
};

const LedgerList: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{
    list: LedgerRecord[];
    total: number;
    page: number;
    pageSize: number;
  }>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10,
  });
  const [batchList, setBatchList] = useState<ImportBatch[]>([]);
  const [keyword, setKeyword] = useState<string | undefined>();
  const [batchNo, setBatchNo] = useState<string | undefined>();
  const [source, setSource] = useState<string | undefined>();
  const [isDuplicate, setIsDuplicate] = useState<boolean | undefined>();
  const [hasDifference, setHasDifference] = useState<boolean | undefined>();
  const [importStatus, setImportStatus] = useState<string | undefined>();
  const [previewDrawer, setPreviewDrawer] = useState<{ visible: boolean; record: LedgerRecord | null }>({
    visible: false,
    record: null,
  });

  const fetchList = async () => {
    setLoading(true);
    try {
      const result = await batchApi.listLedgers({
        keyword,
        batchNo,
        source,
        isDuplicate,
        hasDifference,
        importStatus,
      });
      const list = Array.isArray(result) ? result : [];
      setData({
        list: list.slice((data.page - 1) * data.pageSize, data.page * data.pageSize),
        total: list.length,
        page: data.page,
        pageSize: data.pageSize,
      });
    } catch (error) {
      console.error('获取台账列表失败:', error);
      message.error('获取台账列表失败');
      setData({ list: [], total: 0, page: 1, pageSize: data.pageSize });
    } finally {
      setLoading(false);
    }
  };

  const fetchBatches = async () => {
    try {
      const result = await batchApi.list();
      setBatchList(Array.isArray(result) ? result : []);
    } catch (error) {
      setBatchList([]);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  useEffect(() => {
    fetchList();
  }, [keyword, batchNo, source, isDuplicate, hasDifference, importStatus, data.page, data.pageSize]);

  const renderImportStatusTag = (status?: string) => {
    if (!status) return <Tag color="default">-</Tag>;
    const mapped = IMPORT_STATUS_MAP[status];
    if (mapped) {
      const icon = status === '成功' ? <CheckCircleOutlined /> :
        status === '失败' ? <CloseCircleOutlined /> : <WarningOutlined />;
      return <Tag color={mapped.color} icon={icon}>{mapped.label}</Tag>;
    }
    return <Tag color="default">{status}</Tag>;
  };

  const columns = [
    {
      title: '投诉单号',
      dataIndex: 'complaintNo',
      key: 'complaintNo',
      width: 180,
      render: (text: string, record: LedgerRecord) => (
        <Space>
          {record.complaintNo ? (
            <Text strong style={{ color: '#1677ff' }}>{text}</Text>
          ) : (
            <Text type="secondary" style={{ fontStyle: 'italic' }}>未生成</Text>
          )}
          <Tooltip title="复制">
            <CopyOutlined
              style={{ color: '#999', cursor: 'pointer' }}
              onClick={() => {
                if (text) {
                  navigator.clipboard?.writeText(text);
                  message.success('已复制');
                }
              }}
            />
          </Tooltip>
        </Space>
      ),
    },
    {
      title: '批次号',
      dataIndex: 'batchNo',
      key: 'batchNo',
      width: 200,
      render: (text: string) => (
        <Tag color="purple">
          <FileTextOutlined /> {text || '-'}
        </Tag>
      ),
    },
    {
      title: '来源',
      dataIndex: 'source',
      key: 'source',
      width: 100,
      render: (val: string) => val || '-',
    },
    {
      title: '客户姓名',
      key: 'customerName',
      width: 100,
      render: (_: any, record: LedgerRecord) => record.originalParsed?.customerName || record.originalParsed?.customer_name || '-',
    },
    {
      title: '手机号',
      key: 'customerPhone',
      width: 130,
      render: (_: any, record: LedgerRecord) => {
        const phone = record.originalParsed?.customerPhone || record.originalParsed?.customer_phone || '';
        return phone ? <Text copyable={{ text: phone }}>{phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2')}</Text> : '-';
      },
    },
    {
      title: '是否重复',
      dataIndex: 'isDuplicate',
      key: 'isDuplicate',
      width: 100,
      render: (val: boolean) =>
        val ? (
          <Tag color="orange" icon={<CopyOutlined />}>
            重复
          </Tag>
        ) : (
          <Tag color="green" icon={<CheckCircleOutlined />}>
            正常
          </Tag>
        ),
    },
    {
      title: '重复单号',
      dataIndex: 'duplicateOf',
      key: 'duplicateOf',
      width: 160,
      render: (text: string, record: LedgerRecord) => {
        if (!record.isDuplicate) return <Text type="secondary">-</Text>;
        return <Tag color="orange"><CopyOutlined /> {text || '-'}</Tag>;
      },
    },
    {
      title: '是否差异',
      dataIndex: 'hasDifference',
      key: 'hasDifference',
      width: 100,
      render: (val: boolean) =>
        val ? (
          <Tag color="red" icon={<WarningOutlined />}>
            有差异
          </Tag>
        ) : (
          <Tag color="green" icon={<CheckCircleOutlined />}>
            一致
          </Tag>
        ),
    },
    {
      title: '差异详情',
      dataIndex: 'differenceDetail',
      key: 'differenceDetail',
      width: 200,
      ellipsis: true,
      render: (text: string, record: LedgerRecord) => {
        const reason = record.differenceDetail;
        return reason ? (
          <Tooltip title={reason}>
            <Space>
              <InfoCircleOutlined style={{ color: '#fa8c16' }} />
              <Text type="warning">{reason}</Text>
            </Space>
          </Tooltip>
        ) : (
          <Text type="secondary">-</Text>
        );
      },
    },
    {
      title: '导入状态',
      dataIndex: 'importStatus',
      key: 'importStatus',
      width: 110,
      render: (st: string) => renderImportStatusTag(st),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 170,
      render: (text: string) => (text ? dayjs(text).format('YYYY-MM-DD HH:mm:ss') : '-'),
    },
    {
      title: '操作',
      key: 'action',
      width: 140,
      fixed: 'right' as const,
      render: (_: any, record: LedgerRecord) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<FileTextOutlined />}
            onClick={() => setPreviewDrawer({ visible: true, record })}
          >
            原文
          </Button>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => {
              if (record.relatedComplaintId) {
                navigate(`/complaints/${record.relatedComplaintId}`);
              } else if (record.complaintNo) {
                navigate(`/complaints?keyword=${record.complaintNo}`);
              } else {
                setPreviewDrawer({ visible: true, record });
              }
            }}
          >
            详情
          </Button>
        </Space>
      ),
    },
  ];

  const renderDataDiff = () => {
    if (!previewDrawer.record) return [];
    const r = previewDrawer.record;
    const diffFields: Record<string, any> = r.differenceFields || {};
    const labelMap: Record<string, string> = {
      customer_name: '客户姓名',
      customer_phone: '客户电话',
      complaint_content: '投诉内容',
      involved_amount: '涉及金额',
      complaint_type: '投诉类型',
    };
    return Object.entries(diffFields).map(([key, val]: [string, any]) => ({
      field: val.label || labelMap[key] || key,
      original: val.old ?? '-',
      imported: val.new ?? '-',
      diff: true,
    }));
  };

  const handleReset = () => {
    setKeyword(undefined);
    setBatchNo(undefined);
    setSource(undefined);
    setIsDuplicate(undefined);
    setHasDifference(undefined);
    setImportStatus(undefined);
    setData((prev) => ({ ...prev, page: 1 }));
  };

  const getPreviewParsed = (record: LedgerRecord) => record.originalParsed || {};

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 20 }}>
        <Row gutter={[16, 16]} align="middle" wrap>
          <Col xs={24} md={8}>
            <Search
              placeholder="搜索投诉单号/客户姓名/手机号"
              allowClear
              enterButton={<SearchOutlined />}
              size="large"
              onSearch={(value) => {
                setKeyword(value.trim() || undefined);
                setData((prev) => ({ ...prev, page: 1 }));
              }}
              onChange={(e) => !e.target.value && setKeyword(undefined)}
            />
          </Col>
          <Col xs={24} md={6}>
            <Select
              placeholder="选择批次号"
              allowClear
              style={{ width: '100%' }}
              size="large"
              value={batchNo}
              showSearch
              optionFilterProp="children"
              onChange={(v) => {
                setBatchNo(v);
                setData((prev) => ({ ...prev, page: 1 }));
              }}
            >
              {batchList.map((b) => (
                <Option key={b.batchNo} value={b.batchNo}>
                  {b.batchNo} ({b.importCount}条)
                </Option>
              ))}
            </Select>
          </Col>
          <Col xs={24} md={5}>
            <Select
              placeholder="选择来源"
              allowClear
              style={{ width: '100%' }}
              size="large"
              value={source}
              onChange={(v) => {
                setSource(v);
                setData((prev) => ({ ...prev, page: 1 }));
              }}
            >
              {SOURCE_OPTIONS.map((opt) => (
                <Option key={opt.value} value={opt.value}>
                  {opt.label}
                </Option>
              ))}
            </Select>
          </Col>
          <Col xs={24} md={5}>
            <Select
              placeholder="导入状态"
              allowClear
              style={{ width: '100%' }}
              size="large"
              value={importStatus}
              onChange={(v) => {
                setImportStatus(v);
                setData((prev) => ({ ...prev, page: 1 }));
              }}
            >
              {Object.entries(IMPORT_STATUS_MAP).map(([value, { label }]) => (
                <Option key={value} value={value}>
                  {label}
                </Option>
              ))}
            </Select>
          </Col>
        </Row>
        <Row gutter={[16, 16]} align="middle" wrap style={{ marginTop: 12 }}>
          <Col>
            <Space size="middle" align="center">
              <Space>
                <Text>仅显示重复：</Text>
                <Switch
                  checked={isDuplicate === true}
                  onChange={(checked) => {
                    setIsDuplicate(checked ? true : undefined);
                    setData((prev) => ({ ...prev, page: 1 }));
                  }}
                />
              </Space>
              <Space>
                <Text>仅显示差异：</Text>
                <Switch
                  checked={hasDifference === true}
                  onChange={(checked) => {
                    setHasDifference(checked ? true : undefined);
                    setData((prev) => ({ ...prev, page: 1 }));
                  }}
                />
              </Space>
            </Space>
          </Col>
          <Col flex="auto" style={{ textAlign: 'right' }}>
            <Button
              size="large"
              icon={<ReloadOutlined />}
              onClick={handleReset}
            >
              重置筛选
            </Button>
          </Col>
        </Row>
      </Card>

      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 0 }}>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={data.list}
          pagination={{
            current: data.page,
            pageSize: data.pageSize,
            total: data.total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条记录`,
            onChange: (page, pageSize) => setData((prev) => ({ ...prev, page, pageSize })),
          }}
          scroll={{ x: 1700 }}
          locale={{
            emptyText: <Empty description="暂无台账数据" />,
          }}
        />
      </Card>

      <Drawer
        title={
          <Space>
            <FileTextOutlined />
            <span>原文预览 - {previewDrawer.record?.complaintNo || '未生成单号'}</span>
          </Space>
        }
        width={880}
        open={previewDrawer.visible}
        onClose={() => setPreviewDrawer({ visible: false, record: null })}
        extra={
          previewDrawer.record?.complaintNo && (
            <Button
              type="primary"
              size="small"
              icon={<ArrowRightOutlined />}
              onClick={() => {
                if (previewDrawer.record?.relatedComplaintId) {
                  navigate(`/complaints/${previewDrawer.record.relatedComplaintId}`);
                } else if (previewDrawer.record?.complaintNo) {
                  navigate(`/complaints?keyword=${previewDrawer.record.complaintNo}`);
                }
              }}
            >
              跳转投诉单
            </Button>
          )
        }
      >
        {previewDrawer.record && (() => {
          const parsed = getPreviewParsed(previewDrawer.record);
          return (
            <Space direction="vertical" size="large" style={{ width: '100%' }}>
              <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                  <Card
                    title={<Space><FileTextOutlined /><span>原文内容</span></Space>}
                    size="small"
                    style={{ borderRadius: 8, height: '100%' }}
                    bodyStyle={{ background: '#fffbe6' }}
                  >
                    <Descriptions size="small" column={1} bordered>
                      <Descriptions.Item label="投诉单号">
                        {previewDrawer.record.complaintNo || '未生成'}
                      </Descriptions.Item>
                      <Descriptions.Item label="批次号">
                        {previewDrawer.record.batchNo || '-'}
                      </Descriptions.Item>
                      <Descriptions.Item label="客户姓名">
                        {parsed.customerName || parsed.customer_name || '-'}
                      </Descriptions.Item>
                      <Descriptions.Item label="手机号">
                        {parsed.customerPhone || parsed.customer_phone || '-'}
                      </Descriptions.Item>
                      <Descriptions.Item label="来源">
                        {previewDrawer.record.source || '-'}
                      </Descriptions.Item>
                      <Descriptions.Item label="投诉类型">
                        {parsed.complaintType || parsed.complaint_type || '-'}
                      </Descriptions.Item>
                      <Descriptions.Item label="涉及金额">
                        {parsed.involvedAmount || parsed.involved_amount
                          ? <Text strong style={{ color: '#1677ff' }}>¥{Number(parsed.involvedAmount || parsed.involved_amount || 0).toLocaleString()}</Text>
                          : '-'}
                      </Descriptions.Item>
                      <Descriptions.Item label="导入状态">
                        {renderImportStatusTag(previewDrawer.record.importStatus)}
                      </Descriptions.Item>
                      <Descriptions.Item label="创建时间">
                        {previewDrawer.record.createdAt
                          ? dayjs(previewDrawer.record.createdAt).format('YYYY-MM-DD HH:mm')
                          : '-'}
                      </Descriptions.Item>
                    </Descriptions>
                  </Card>
                </Col>
                <Col xs={24} md={12}>
                  <Card
                    title={<Space><CheckCircleOutlined /><span>导入后数据</span></Space>}
                    size="small"
                    style={{ borderRadius: 8, height: '100%' }}
                    bodyStyle={{ background: '#f6ffed' }}
                  >
                    <Descriptions size="small" column={1} bordered>
                      <Descriptions.Item label="投诉单号">
                        {previewDrawer.record.complaintNo || '未生成'}
                      </Descriptions.Item>
                      <Descriptions.Item label="批次号">
                        {previewDrawer.record.batchNo || '-'}
                      </Descriptions.Item>
                      <Descriptions.Item label="关联投诉单状态">
                        {previewDrawer.record.relatedComplaintStatus
                          ? <StatusTag status={previewDrawer.record.relatedComplaintStatus as any} />
                          : <Text type="secondary">未关联</Text>}
                      </Descriptions.Item>
                      <Descriptions.Item label="导入状态">
                        {renderImportStatusTag(previewDrawer.record.importStatus)}
                      </Descriptions.Item>
                    </Descriptions>
                  </Card>
                </Col>
              </Row>

              {(previewDrawer.record.isDuplicate || previewDrawer.record.differenceDetail || previewDrawer.record.importStatus === '失败') && (
                <Alert
                  type="warning"
                  showIcon
                  message={
                    <Space>
                      <WarningOutlined />
                      <span>系统拦截提示</span>
                    </Space>
                  }
                  description={
                    previewDrawer.record.interceptReason ||
                    previewDrawer.record.differenceDetail ||
                    (previewDrawer.record.isDuplicate ? `该记录存在重复嫌疑，重复单号：${previewDrawer.record.duplicateOf || '-'}` :
                      previewDrawer.record.importStatus === '失败' ? '该记录导入失败，请检查原文数据格式后重新导入' :
                        '该记录存在异常，请仔细核对')
                  }
                />
              )}

              {previewDrawer.record.hasDifference && (
                <Card
                  title={
                    <Space>
                      <WarningOutlined style={{ color: '#fa8c16' }} />
                      <span>字段差异对比（原文 vs 导入）</span>
                      <Tag color="red">存在差异</Tag>
                    </Space>
                  }
                  size="small"
                  style={{ borderRadius: 8 }}
                >
                  <Table
                    size="small"
                    pagination={false}
                    dataSource={renderDataDiff()}
                    columns={[
                      {
                        title: '字段',
                        dataIndex: 'field',
                        width: 100,
                        render: (t) => <Text strong>{t}</Text>,
                      },
                      {
                        title: '原文',
                        dataIndex: 'original',
                        render: (v, r: any) => (
                          <div
                            style={{
                              background: r.diff ? '#fff1f0' : 'transparent',
                              padding: '4px 8px',
                              borderRadius: 4,
                            }}
                          >
                            {r.diff && <CloseCircleOutlined style={{ color: '#ff4d4f', marginRight: 6 }} />}
                            <Text type={r.diff ? 'danger' : undefined} delete={r.diff}>
                              {String(v ?? '-')}
                            </Text>
                          </div>
                        ),
                      },
                      {
                        title: '导入数据',
                        dataIndex: 'imported',
                        render: (v, r: any) => (
                          <div
                            style={{
                              background: r.diff ? '#f6ffed' : 'transparent',
                              padding: '4px 8px',
                              borderRadius: 4,
                            }}
                          >
                            {r.diff && <CheckCircleOutlined style={{ color: '#52c41a', marginRight: 6 }} />}
                            <Text style={{ color: r.diff ? '#52c41a' : undefined }}>
                              {String(v ?? '-')}
                            </Text>
                          </div>
                        ),
                      },
                    ]}
                  />
                </Card>
              )}

              <Card title="投诉内容原文" size="small" style={{ borderRadius: 8 }}>
                {(() => {
                  const content = previewDrawer.record.originalParsed?.complaintContent
                    || previewDrawer.record.originalParsed?.complaint_content
                    || previewDrawer.record.originalContent;
                  return content ? (
                    <Typography.Paragraph style={{ fontSize: 14, lineHeight: 1.8, margin: 0 }}>
                      {content}
                    </Typography.Paragraph>
                  ) : (
                    <Empty description="无原文内容" />
                  );
                })()}
              </Card>
            </Space>
          );
        })()}
      </Drawer>
    </Space>
  );
};

export default LedgerList;
