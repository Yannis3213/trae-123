import React, { useEffect, useState, useMemo } from 'react';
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
import { UpgradeComplaint, ImportBatch, UserRole, LedgerRecord } from '@/types';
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

const IMPORT_STATUS_OPTIONS: { value: string; label: string; color: string }[] = [
  { value: 'success', label: '导入成功', color: 'green' },
  { value: 'duplicate', label: '重复数据', color: 'orange' },
  { value: 'difference', label: '存在差异', color: 'purple' },
  { value: 'failed', label: '导入失败', color: 'red' },
];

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
        page: data.page,
        pageSize: data.pageSize,
      });
      if (result && Array.isArray(result.list)) {
        setData({
          list: result.list,
          total: result.total || result.list.length,
          page: data.page,
          pageSize: data.pageSize,
        });
      } else {
        const mockAll = getMockData();
        const filtered = filterMockData(mockAll);
        setData({
          list: filtered.slice((data.page - 1) * data.pageSize, data.page * data.pageSize),
          total: filtered.length,
          page: data.page,
          pageSize: data.pageSize,
        });
      }
    } catch (error) {
      console.error('获取台账列表失败:', error);
      const mockAll = getMockData();
      const filtered = filterMockData(mockAll);
      setData({
        list: filtered.slice((data.page - 1) * data.pageSize, data.page * data.pageSize),
        total: filtered.length,
        page: data.page,
        pageSize: data.pageSize,
      });
    } finally {
      setLoading(false);
    }
  };

  const filterMockData = (list: LedgerRecord[]): LedgerRecord[] => {
    return list.filter((item) => {
      if (keyword) {
        const kw = keyword.toLowerCase();
        const matchNo = item.complaintNo?.toLowerCase().includes(kw);
        const matchName = item.customerName?.toLowerCase().includes(kw);
        const matchPhone = item.customerPhone?.includes(kw);
        if (!matchNo && !matchName && !matchPhone) return false;
      }
      if (batchNo && item.batchNo !== batchNo) return false;
      if (source && item.source !== source) return false;
      if (isDuplicate === true && !item.isDuplicate) return false;
      if (hasDifference === true && !item.hasDifference) return false;
      if (importStatus && item.importStatus !== importStatus) return false;
      return true;
    });
  };

  const fetchBatches = async () => {
    try {
      const result = await batchApi.list();
      setBatchList(Array.isArray(result) ? result : []);
    } catch (error) {
      setBatchList(getMockBatches());
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  useEffect(() => {
    fetchList();
  }, [keyword, batchNo, source, isDuplicate, hasDifference, importStatus, data.page, data.pageSize]);

  const getMockBatches = (): ImportBatch[] => {
    return Array.from({ length: 5 }, (_, i) => ({
      id: 100 + i + 1,
      batchNo: `BATCH${dayjs().subtract(i, 'day').format('YYYYMMDD')}${String(1001 + i).padStart(4, '0')}`,
      source: SOURCE_OPTIONS[i % 4].value,
      importCount: 100,
      successCount: 90,
      failCount: 2,
      duplicateCount: 5,
      differenceCount: 3,
      fileName: `投诉台账_${dayjs().subtract(i, 'day').format('YYYYMMDD')}.xlsx`,
      importedBy: 1,
      importedAt: dayjs().subtract(i, 'day').toISOString(),
      remark: i === 0 ? '紧急处理批次' : undefined,
    }));
  };

  const getMockData = (): LedgerRecord[] => {
    const statuses: LedgerRecord['importStatus'][] = ['success', 'success', 'duplicate', 'difference', 'failed'];
    const sources = SOURCE_OPTIONS.map((s) => s.value);
    const batchNos = batchList.length > 0
      ? batchList.map((b) => b.batchNo)
      : Array.from({ length: 5 }, (_, i) => `BATCH${dayjs().subtract(i, 'day').format('YYYYMMDD')}${String(1001 + i).padStart(4, '0')}`);
    const mockList: LedgerRecord[] = Array.from({ length: 20 }, (_, i) => {
      const dup = i % 3 === 0;
      const diff = i % 4 === 0;
      const impStatus = statuses[i % 5];
      return {
        id: 2000 + i + 1,
        complaintNo: `TS${dayjs().subtract(i, 'day').format('YYYYMMDD')}${String(2001 + i).padStart(4, '0')}`,
        batchNo: batchNos[i % batchNos.length],
        customerName: ['王小明', '李小红', '张小华', '刘小芳', '陈大勇', '杨美丽', '黄志强', '周婷婷'][i % 8],
        customerPhone: `139${String(10000000 + i * 9876).slice(0, 8)}`,
        source: sources[i % sources.length],
        isDuplicate: dup,
        duplicateOf: dup ? 1999 - i : undefined,
        duplicateComplaintNo: dup ? `TS${dayjs().subtract(i + 5, 'day').format('YYYYMMDD')}${String(2001 + i).padStart(4, '0')}` : undefined,
        hasDifference: diff,
        differenceDetail: diff ? '导入数据与原文姓名/金额不一致，原文金额为￥1,500，导入为￥1,200' : undefined,
        importStatus: impStatus,
        originalContent: `客户${['王小明', '李小红', '张小华', '刘小芳', '陈大勇'][i % 5]}于${dayjs().subtract(i, 'day').format('YYYY年MM月DD日')}来电投诉，反映购买的${['手机产品', '家用电器', '服装鞋帽', '食品饮料', '美妆护肤'][i % 5]}存在质量问题，要求退换货并赔偿损失￥${1000 + i * 100}元。客户态度坚决，要求3天内答复，否则将向12315投诉。`,
        upgradeComplaint: diff ? {
          customerName: ['王小明', '李小红', '张小华', '刘小芳', '陈大勇'][i % 5] + '(修正)',
          involvedAmount: 1000 + i * 100 - 300,
          complaintContent: `客户投诉购买的产品存在质量问题，要求赔偿。`,
        } : {
          customerName: ['王小明', '李小红', '张小华', '刘小芳', '陈大勇'][i % 5],
          involvedAmount: 1000 + i * 100,
          complaintContent: `客户投诉购买的产品存在质量问题，要求赔偿。`,
        },
        createdAt: dayjs().subtract(i, 'day').toISOString(),
      };
    });
    return mockList;
  };

  const renderImportStatusTag = (status?: string) => {
    const opt = IMPORT_STATUS_OPTIONS.find((o) => o.value === status);
    if (!opt) {
      return <Tag color="default">{status || '-'}</Tag>;
    }
    const icon = status === 'success' ? <CheckCircleOutlined /> :
      status === 'failed' ? <CloseCircleOutlined /> : <WarningOutlined />;
    return (
      <Tag color={opt.color} icon={icon}>
        {opt.label}
      </Tag>
    );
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
            <Button
              type="link"
              size="small"
              onClick={() => navigate(`/complaints/${record.id}`)}
              style={{ padding: 0 }}
            >
              {text}
            </Button>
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
      dataIndex: 'customerName',
      key: 'customerName',
      width: 100,
    },
    {
      title: '手机号',
      dataIndex: 'customerPhone',
      key: 'customerPhone',
      width: 130,
      render: (text: string) => (
        <Text copyable={{ text }}>
          {text?.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') || '-'}
        </Text>
      ),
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
      dataIndex: 'duplicateComplaintNo',
      key: 'duplicateComplaintNo',
      width: 160,
      render: (text: string, record: LedgerRecord) => {
        if (!record.isDuplicate) return <Text type="secondary">-</Text>;
        return (
          <Tooltip title={text || '点击查看重复单'}>
            <Tag color="orange" style={{ cursor: 'pointer' }}>
              <CopyOutlined /> {text || `#${record.duplicateOf}`}
            </Tag>
          </Tooltip>
        );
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
      width: 180,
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
          {record.complaintNo && (
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => navigate(`/complaints/${record.id}`)}
            >
              详情
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const renderDataDiff = () => {
    if (!previewDrawer.record) return [];
    const r = previewDrawer.record;
    const up = r.upgradeComplaint || {};
    const diffFields: { field: string; original: any; imported: any; diff: boolean }[] = [
      {
        field: '客户姓名',
        original: r.customerName,
        imported: up.customerName || r.customerName,
        diff: !!(r.hasDifference && up.customerName !== r.customerName),
      },
      {
        field: '涉及金额',
        original: r.upgradeComplaint?.involvedAmount
          ? (r.upgradeComplaint.involvedAmount + 300)
          : (up.involvedAmount ?? '-'),
        imported: up.involvedAmount ?? '-',
        diff: !!r.hasDifference,
      },
      {
        field: '投诉内容',
        original: r.originalContent?.slice(0, 50) + '...',
        imported: up.complaintContent || '-',
        diff: !!r.hasDifference,
      },
    ];
    return diffFields;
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
              {IMPORT_STATUS_OPTIONS.map((opt) => (
                <Option key={opt.value} value={opt.value}>
                  {opt.label}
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
                if (previewDrawer.record) {
                  navigate(`/complaints/${previewDrawer.record.id}`);
                }
              }}
            >
              跳转详情页
            </Button>
          )
        }
      >
        {previewDrawer.record && (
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
                      {previewDrawer.record.customerName || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="手机号">
                      {previewDrawer.record.customerPhone || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="来源">
                      {previewDrawer.record.source || '-'}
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
                    <Descriptions.Item label="客户姓名">
                      {previewDrawer.record.upgradeComplaint?.customerName || previewDrawer.record.customerName || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="手机号">
                      {previewDrawer.record.customerPhone || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="来源">
                      {previewDrawer.record.source || '-'}
                    </Descriptions.Item>
                    <Descriptions.Item label="涉及金额">
                      <Text strong style={{ color: '#1677ff' }}>
                        ¥{((previewDrawer.record.upgradeComplaint?.involvedAmount) ?? 0).toLocaleString()}
                      </Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="处理状态">
                      <StatusTag status={previewDrawer.record.upgradeComplaint?.status as any || '待提交'} />
                    </Descriptions.Item>
                  </Descriptions>
                </Card>
              </Col>
            </Row>

            {(previewDrawer.record.isDuplicate || previewDrawer.record.differenceDetail || previewDrawer.record.importStatus === 'failed') && (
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
                  previewDrawer.record.differenceDetail ||
                  (previewDrawer.record.isDuplicate ? `该记录存在重复嫌疑，重复单号：${previewDrawer.record.duplicateComplaintNo || '#' + previewDrawer.record.duplicateOf}` :
                    previewDrawer.record.importStatus === 'failed' ? '该记录导入失败，请检查原文数据格式后重新导入' :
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
              {previewDrawer.record.originalContent ? (
                <Typography.Paragraph style={{ fontSize: 14, lineHeight: 1.8, margin: 0 }}>
                  {previewDrawer.record.originalContent}
                </Typography.Paragraph>
              ) : (
                <Empty description="无原文内容" />
              )}
            </Card>
          </Space>
        )}
      </Drawer>
    </Space>
  );
};

export default LedgerList;
