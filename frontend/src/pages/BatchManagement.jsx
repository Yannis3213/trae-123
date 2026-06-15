import { useState, useEffect } from 'react'
import {
  Card,
  Table,
  Button,
  Space,
  Tag,
  Upload,
  Modal,
  message,
  List,
  Alert,
} from 'antd'
import {
  UploadOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { batchApi } from '../api'
import { useAuth } from '../context/AuthContext'

function BatchManagement() {
  const { hasRole } = useAuth()
  const [loading, setLoading] = useState(false)
  const [batches, setBatches] = useState([])
  const [detailVisible, setDetailVisible] = useState(false)
  const [currentBatch, setCurrentBatch] = useState(null)
  const [importResult, setImportResult] = useState(null)

  useEffect(() => {
    loadBatches()
  }, [])

  const loadBatches = async () => {
    setLoading(true)
    try {
      const data = await batchApi.listBatches()
      setBatches(data || [])
    } catch (e) {
      message.error('加载批次列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleImport = async (file) => {
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await batchApi.import(formData)
      setImportResult(result)
      message.success(`导入完成：成功 ${result.success} 条，失败 ${result.fail} 条`)
      loadBatches()
      Modal.info({
        title: '批量导入结果',
        width: 600,
        content: (
          <div>
            <div style={{ marginBottom: 16 }}>
              <p>批次号：{result.batch_no}</p>
              <p>共 {result.total} 条，成功 {result.success} 条，失败 {result.fail} 条</p>
            </div>
            <List
              size="small"
              bordered
              dataSource={result.results}
              renderItem={(item) => (
                <List.Item>
                  <Space>
                    {item.success ? (
                      <Tag color="green" icon={<CheckCircleOutlined />}>成功</Tag>
                    ) : (
                      <Tag color="red" icon={<CloseCircleOutlined />}>失败</Tag>
                    )}
                    <span>第 {item.row_no} 行</span>
                    {item.ticket_no && <span>- {item.ticket_no}</span>}
                    {item.error_message && (
                      <span style={{ color: '#ff4d4f' }}>{item.error_message}</span>
                    )}
                    {item.error_type && (
                      <Tag color="orange">{item.error_type}</Tag>
                    )}
                  </Space>
                </List.Item>
              )}
            />
          </div>
        ),
      })
    } catch (e) {
      message.error(e.response?.data?.error || '导入失败')
    }
    return false
  }

  const viewDetail = async (batch) => {
    try {
      const data = await batchApi.getBatch(batch.id)
      setCurrentBatch(data)
      setDetailVisible(true)
    } catch (e) {
      message.error('加载批次详情失败')
    }
  }

  const canImport = hasRole(['complaint_registrar', 'complaint_supervisor'])

  const columns = [
    {
      title: '批次号',
      dataIndex: 'batch_no',
      key: 'batch_no',
      width: 180,
      render: (text, record) => (
        <a onClick={() => viewDetail(record)}>{text}</a>
      ),
    },
    {
      title: '文件名',
      dataIndex: 'file_name',
      key: 'file_name',
      ellipsis: true,
    },
    {
      title: '总数',
      dataIndex: 'total_count',
      key: 'total_count',
      width: 80,
    },
    {
      title: '成功',
      dataIndex: 'success_count',
      key: 'success_count',
      width: 80,
      render: (v) => <span style={{ color: '#52c41a' }}>{v}</span>,
    },
    {
      title: '失败',
      dataIndex: 'fail_count',
      key: 'fail_count',
      width: 80,
      render: (v) => <span style={{ color: v > 0 ? '#ff4d4f' : '#8c8c8c' }}>{v}</span>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (s) => (
        <Tag color={s === 'completed' ? 'green' : 'blue'}>
          {s === 'completed' ? '已完成' : s === 'processing' ? '处理中' : s}
        </Tag>
      ),
    },
    {
      title: '导入人',
      dataIndex: 'imported_by_name',
      key: 'imported_by',
      width: 120,
    },
    {
      title: '导入时间',
      dataIndex: 'imported_at',
      key: 'imported_at',
      width: 160,
      render: (t) => dayjs(t).format('YYYY-MM-DD HH:mm:ss'),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_, record) => (
        <Button type="link" onClick={() => viewDetail(record)}>
          详情
        </Button>
      ),
    },
  ]

  return (
    <div>
      <Alert
        message="批量导入说明"
        description={
          <div>
            <p>1. 支持 CSV 格式文件导入，包含标题、内容、客户姓名、客户电话、服务类型等字段</p>
            <p>2. 导入后自动校验：重复工单号、必填字段缺失会被拦截并标记失败</p>
            <p>3. 成功导入的工单自动进入「待派发」状态，可追溯到离线台账、批次号和来源</p>
            <p>4. 批量结果逐条给出成功/失败原因，失败的可修正后重新导入</p>
          </div>
        }
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      <Card>
        <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
          <Space>
            {canImport && (
              <Upload
                accept=".csv"
                showUploadList={false}
                beforeUpload={handleImport}
              >
                <Button type="primary" icon={<UploadOutlined />}>
                  批量导入工单
                </Button>
              </Upload>
            )}
            <Button icon={<ReloadOutlined />} onClick={loadBatches}>
              刷新
            </Button>
          </Space>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={batches}
          loading={loading}
          pagination={{
            pageSize: 10,
            showTotal: (t) => `共 ${t} 个批次`,
          }}
        />
      </Card>

      <Modal
        title={`批次详情 - ${currentBatch?.batch?.batch_no || ''}`}
        open={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDetailVisible(false)}>
            关闭
          </Button>,
        ]}
        width={700}
      >
        {currentBatch && (
          <div>
            <div style={{ marginBottom: 16 }}>
              <p><strong>文件名：</strong>{currentBatch.batch.file_name}</p>
              <p><strong>总数：</strong>{currentBatch.batch.total_count} 条</p>
              <p>
                <strong>成功：</strong>
                <span style={{ color: '#52c41a' }}>{currentBatch.batch.success_count} 条</span>
                <span style={{ marginLeft: 16, color: '#ff4d4f' }}>
                  失败 {currentBatch.batch.fail_count} 条
                </span>
              </p>
              <p><strong>导入人：</strong>{currentBatch.batch.imported_by_name}</p>
              <p><strong>导入时间：</strong>{dayjs(currentBatch.batch.imported_at).format('YYYY-MM-DD HH:mm:ss')}</p>
            </div>
            <div style={{ maxHeight: 400, overflow: 'auto' }}>
              <List
                size="small"
                bordered
                dataSource={currentBatch.records || []}
                renderItem={(item) => (
                  <List.Item key={item.id}>
                    <Space wrap>
                      {item.status === 'success' ? (
                        <Tag color="green" icon={<CheckCircleOutlined />}>成功</Tag>
                      ) : (
                        <Tag color="red" icon={<CloseCircleOutlined />}>失败</Tag>
                      )}
                      <span>第 {item.row_no} 行</span>
                      {item.ticket_no && <Tag>{item.ticket_no}</Tag>}
                      {item.error_message && (
                        <span style={{ color: '#ff4d4f' }}>{item.error_message}</span>
                      )}
                    </Space>
                  </List.Item>
                )}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

export default BatchManagement
