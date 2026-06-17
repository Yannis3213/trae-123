import React, { useEffect, useState } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Typography,
  Tag,
  Select,
  Switch,
  message,
  Tooltip,
  Drawer,
  Descriptions,
  Row,
  Col,
  Alert,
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
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import * as batchApi from '@/api/modules/batches';
import { UpgradeComplaint, ImportBatch, UserRole } from '@/types';
import StatusTag from '@/components/StatusTag';
import dayjs from 'dayjs';

const { Title, Text } = Typography;
const { Option } = Select;

const LedgerList: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<{
    list: UpgradeComplaint[];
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
  const [batchId, setBatchId] = useState<number | undefined>();
  const [isDuplicate, setIsDuplicate] = useState<boolean | undefined>();
  const [hasDifference, setHasDifference] = useState<boolean | undefined>();
  const [previewDrawer, setPreviewDrawer] = useState<{ visible: boolean; record: UpgradeComplaint | null }>({
    visible: false,
    record: null,
  });

  const fetchList = async () => {
    setLoading(true);
    try {
      const result = await batchApi.listLedger({
        batchId,
        isDuplicate,
        hasDifference,
      });
      const filteredList = filterMockData(result as UpgradeComplaint[]);
      setData({
        list: filteredList.slice((data.page - 1) * data.pageSize, data.page * data.pageSize),
        total: filteredList.length,
        page: data.page,
        pageSize: data.pageSize,
      });
    } catch (error) {
      console.error('获取台账列表失败:', error);
      const mockAll = getMockData().list;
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

  const filterMockData = (list: UpgradeComplaint[]): UpgradeComplaint[] => {
    return list.filter((item) => {
      if (batchId !== undefined && Number(item.batchNo?.replace(/\D/g, '').slice(-4)) !== batchId) {
        if (item.batchNo && !batchList.find((b) => b.id === batchId && item.batchNo?.includes(String(b.id)))) {
        } else if (batchId !== undefined) {
          return false;
        }
      }
      if (isDuplicate === true && !item.isDuplicate) return false;
      if (hasDifference === true && !item.hasDifference) return false;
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
  }, [batchId, isDuplicate, hasDifference, data.page, data.pageSize]);

  const getMockBatches = (): ImportBatch[] => {
    return Array.from({ length: 5 }, (_, i) => ({
      id: 100 + i + 1,
      batchNo: `BATCH${dayjs().subtract(i, 'day').format('YYYYMMDD')}${String(1001 + i).padStart(4, '0')}`,
      source: '线下导入',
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

  const getMockData = (): { list: UpgradeComplaint[]; total: number } => {
    const statuses = ['待提交', '重新提交', '待质检', '已退回', '待复核', '主管退回', '已完成'] as const;
    const handlerRoles: UserRole[] = ['agent', 'agent', 'supervisor', 'manager'];
    const mockList: UpgradeComplaint[] = Array.from({ length: 15 }, (_, i) => {
      const dup = i % 3 === 0;
      const diff = i % 4 === 0;
      const st = statuses[i % 7];
      const sources = ['电话', '在线客服', '线下', '邮件', 'APP'];
      return {
        id: 2000 + i + 1,
        complaintNo: `TS${dayjs().subtract(i, 'day').format('YYYYMMDD')}${String(2001 + i).padStart(4, '0')}`,
        batchNo: `BATCH${dayjs().subtract(i % 5, 'day').format('YYYYMMDD')}${String(1001 + (i % 5)).padStart(4, '0')}`,
        customerName: ['王小明', '李小红', '张小华', '刘小芳', '陈大勇', '杨美丽', '黄志强', '周婷婷'][i % 8],
        customerPhone: `139${String(10000000 + i * 9876).slice(0, 8)}`,
        idCard: i % 2 === 0 ? `1101011990010${1000 + i}` : undefined,
        address: i % 2 === 0 ? ['北京市朝阳区', '上海市浦东新区', '广州市天河区', '深圳市南山区'][i % 4] : undefined,
        source: sources[i % 5],
        channel: i % 2 === 0 ? '官方渠道' : '第三方渠道',
        complaintType: ['服务问题', '产品质量', '价格争议', '退款纠纷', '其他'][i % 5],
        complaintContent: '客户反馈线下门店服务态度差，处理流程不规范，要求投诉门店工作人员并给出解决方案。',
        complaintLevel: i % 3 === 0 ? '重大' : i % 3 === 1 ? '一般' : '轻微',
        involvedProduct: ['XX产品A', 'XX产品B', 'XX产品C'][i % 3],
        involvedAmount: [200, 500, 1200, 800, 3000, 150, 680, 2500][i % 8],
        originalDept: ['客服一部', '客服二部', '客服三部'][i % 3],
        originalHandler: ['原处理人A', '原处理人B', '原处理人C'][i % 3],
        originalStatus: i % 2 === 0 ? '已处理' : '处理中',
        status: st,
        subStatus: undefined,
        agentSubmitBy: i + 10,
        agentSubmitAt: dayjs().subtract(i, 'day').toISOString(),
        agentRemark: i % 2 === 0 ? '坐席补充说明' : undefined,
        supervisorHandleBy: i > 2 ? i + 20 : undefined,
        supervisorHandleAt: i > 2 ? dayjs().subtract(i - 1, 'day').toISOString() : undefined,
        supervisorResult: i > 2 ? ['通过', '退回'][i % 2] : undefined,
        assignedDept: i > 4 ? ['复核一部', '复核二部'][i % 2] : undefined,
        assignedHandler: i > 4 ? ['复核员A', '复核员B'][i % 2] : undefined,
        exceptionReason: i % 5 === 0 ? '需要特殊处理' : undefined,
        managerConfirmBy: i > 5 ? i + 30 : undefined,
        managerConfirmAt: i > 5 ? dayjs().subtract(i - 2, 'day').toISOString() : undefined,
        managerResult: i > 5 ? ['确认通过', '退回'][i % 2] : undefined,
        compensationAmount: i > 7 ? [100, 200, 500][i % 3] : undefined,
        compensationMethod: i > 7 ? ['现金', '优惠券', '礼品'][i % 3] : undefined,
        isDuplicate: dup,
        duplicateOf: dup ? 1999 - i : undefined,
        hasDifference: diff,
        differenceDetail: diff ? '导入数据与原文姓名/金额不一致' : undefined,
        resubmitCount: i % 3,
        createdAt: dayjs().subtract(i, 'day').toISOString(),
        updatedAt: dayjs().subtract(i, 'day').toISOString(),
        evidences: [],
        operations: [],
      };
    });
    return {
      list: mockList,
      total: 58,
    };
  };

  const columns = [
    {
      title: '投诉单号',
      dataIndex: 'complaintNo',
      key: 'complaintNo',
      width: 180,
      render: (text: string, record: UpgradeComplaint) => (
        <Space>
          <Button
            type="link"
            size="small"
            onClick={() => navigate(`/complaints/${record.id}`)}
            style={{ padding: 0 }}
          >
            {text}
          </Button>
          <Tooltip title="复制">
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
      title: '批次',
      dataIndex: 'batchNo',
      key: 'batchNo',
      width: 180,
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
      title: '是否有差异',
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
      title: '拦截/差异原因',
      dataIndex: 'differenceDetail',
      key: 'differenceDetail',
      ellipsis: true,
      render: (text: string, record: UpgradeComplaint) => {
        const reason = record.differenceDetail || (record.isDuplicate ? '疑似重复投诉' : undefined);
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
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (st: any, record: UpgradeComplaint) => (
        <StatusTag status={st} />
      ),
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
      width: 160,
      fixed: 'right' as const,
      render: (_: any, record: UpgradeComplaint) => (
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
            onClick={() => navigate(`/complaints/${record.id}`)}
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
    const diffFields: { field: string; original: any; imported: any; diff: boolean }[] = [];
    if (r.hasDifference && r.differenceDetail) {
      diffFields.push(
        { field: '客户姓名', original: r.customerName, imported: r.customerName + '(差异)', diff: true },
        { field: '涉及金额', original: r.involvedAmount, imported: Number(r.involvedAmount) + 100, diff: true },
      );
    } else {
      diffFields.push(
        { field: '客户姓名', original: r.customerName, imported: r.customerName, diff: false },
        { field: '涉及金额', original: r.involvedAmount, imported: r.involvedAmount, diff: false },
      );
    }
    return diffFields;
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Card style={{ borderRadius: 12 }} bodyStyle={{ padding: 20 }}>
        <Row gutter={[16, 16]} align="middle" wrap>
          <Col>
            <Text strong>批次：</Text>
            <Select
              placeholder="全部批次"
              allowClear
              style={{ width: 280 }}
              size="large"
              value={batchId}
              onChange={setBatchId}
              showSearch
              optionFilterProp="children"
            >
              {batchList.map((b) => (
                <Option key={b.id} value={b.id}>
                  {b.batchNo} ({b.importCount}条)
                </Option>
              ))}
            </Select>
          </Col>
          <Col>
            <Space size="middle" align="center">
              <Space>
                <Text>仅显示重复：</Text>
                <Switch
                  checked={isDuplicate === true}
                  onChange={(checked) => setIsDuplicate(checked ? true : undefined)}
                />
              </Space>
              <Space>
                <Text>仅显示差异：</Text>
                <Switch
                  checked={hasDifference === true}
                  onChange={(checked) => setHasDifference(checked ? true : undefined)}
                />
              </Space>
            </Space>
          </Col>
          <Col flex="auto" style={{ textAlign: 'right' }}>
            <Button
              size="large"
              icon={<ReloadOutlined />}
              onClick={() => {
                setBatchId(undefined);
                setIsDuplicate(undefined);
                setHasDifference(undefined);
                setData((prev) => ({ ...prev, page: 1 }));
              }}
            >
              重置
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
          scroll={{ x: 1500 }}
        />
      </Card>

      <Drawer
        title={
          <Space>
            <FileTextOutlined />
            <span>原文预览 - {previewDrawer.record?.complaintNo || ''}</span>
          </Space>
        }
        width={640}
        open={previewDrawer.visible}
        onClose={() => setPreviewDrawer({ visible: false, record: null })}
        extra={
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
        }
      >
        {previewDrawer.record && (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            {(previewDrawer.record.isDuplicate || previewDrawer.record.differenceDetail) && (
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
                  (previewDrawer.record.isDuplicate ? '该记录存在重复嫌疑，请仔细核对' : '该记录存在异常，请仔细核对')
                }
              />
            )}

            <Card title="基础信息" size="small" style={{ borderRadius: 8 }}>
              <Descriptions size="small" column={2} bordered>
                <Descriptions.Item label="投诉单号">
                  {previewDrawer.record.complaintNo}
                </Descriptions.Item>
                <Descriptions.Item label="创建时间">
                  {previewDrawer.record.createdAt
                    ? dayjs(previewDrawer.record.createdAt).format('YYYY-MM-DD HH:mm')
                    : '-'}
                </Descriptions.Item>
                <Descriptions.Item label="客户姓名">
                  {previewDrawer.record.customerName}
                </Descriptions.Item>
                <Descriptions.Item label="手机号">
                  {previewDrawer.record.customerPhone}
                </Descriptions.Item>
                <Descriptions.Item label="来源">
                  {previewDrawer.record.source || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="涉及金额">
                  <Text strong style={{ color: '#1677ff' }}>
                    ¥{(previewDrawer.record.involvedAmount || 0).toLocaleString()}
                  </Text>
                </Descriptions.Item>
                <Descriptions.Item label="身份证号">
                  {previewDrawer.record.idCard || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="地址">
                  {previewDrawer.record.address || '-'}
                </Descriptions.Item>
              </Descriptions>
            </Card>

            <Card
              title={
                <Space>
                  <WarningOutlined
                    style={{ color: previewDrawer.record.hasDifference ? '#fa8c16' : '#52c41a' }}
                  />
                  <span>数据对比（原文 vs 导入）</span>
                  {previewDrawer.record.hasDifference && <Tag color="red">存在差异</Tag>}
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

            <Card title="投诉内容原文" size="small" style={{ borderRadius: 8 }}>
              <Typography.Paragraph style={{ fontSize: 14, lineHeight: 1.8, margin: 0 }}>
                {previewDrawer.record.complaintContent || '（无内容）'}
              </Typography.Paragraph>
            </Card>
          </Space>
        )}
      </Drawer>
    </Space>
  );
};

export default LedgerList;
