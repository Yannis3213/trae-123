import React from 'react'
import {
  Form,
  Input,
  InputNumber,
  Select,
  Button,
  Table,
  Tag,
  Space,
  Row,
  Col,
  message,
  Modal,
  Upload,
  DatePicker,
} from 'antd'
import {
  PlusOutlined,
  ImportOutlined,
  ExportOutlined,
  SearchOutlined,
  CheckOutlined,
  CloseOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import {
  getTasks,
  verifyTasks,
  createTask,
  batchImportTasks,
  exportTasks,
} from '../api/index.js'
import {
  STATUS_MAP,
  STAGE_MAP,
  STATUS_OPTIONS,
  STAGE_OPTIONS,
  SOURCE_OPTIONS,
  SOURCE_MAP,
} from '../utils/constants.js'
import { getUser, getToken } from '../utils/auth.js'

function TaskList() {
  const navigate = useNavigate()
  const [form] = Form.useForm()
  const [createForm] = Form.useForm()
  const [loading, setLoading] = React.useState(false)
  const [data, setData] = React.useState([])
  const [total, setTotal] = React.useState(0)
  const [selectedRowKeys, setSelectedRowKeys] = React.useState([])
  const [importModalVisible, setImportModalVisible] = React.useState(false)
  const [createModalVisible, setCreateModalVisible] = React.useState(false)
  const [importLoading, setImportLoading] = React.useState(false)
  const [pagination, setPagination] = React.useState({ page: 1, page_size: 10 })
  const user = getUser()

  const userRole = user?.role || ''
  const canVerify = userRole === 'water_engineer' || userRole === 'base_manager'

  const fetchData = React.useCallback(async () => {
    setLoading(true)
    try {
      const values = form.getFieldsValue()
      const params = {
        ...values,
        page: pagination.page,
        page_size: pagination.page_size,
      }
      if (params.plan_date) {
        params.plan_date = dayjs(params.plan_date).format('YYYY-MM-DD')
      }
      const res = await getTasks(params)
      const items = res?.items || res?.data?.items || res?.list || []
      setData(items)
      setTotal(res?.total || res?.data?.total || items.length || 0)
    } catch (e) {
    } finally {
      setLoading(false)
    }
  }, [pagination, form])

  React.useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleSearch = () => {
    setPagination({ page: 1, page_size: pagination.page_size })
  }

  const handleReset = () => {
    form.resetFields()
    setPagination({ page: 1, page_size: pagination.page_size })
  }

  const handleTableChange = (pag) => {
    setPagination({ page: pag.current, page_size: pag.pageSize })
  }

  const handleBatchVerify = (passed) => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择任务')
      return
    }
    const title = passed
      ? `确认批量核验通过 ${selectedRowKeys.length} 条任务？`
      : `确认批量核验失败 ${selectedRowKeys.length} 条任务？`
    Modal.confirm({
      title,
      onOk: async () => {
        try {
          await verifyTasks({
            task_ids: selectedRowKeys,
            passed,
          })
          message.success(passed ? '批量核验通过成功' : '批量核验失败成功')
          setSelectedRowKeys([])
          fetchData()
        } catch (e) {
        }
      },
    })
  }

  const handleExport = async () => {
    const token = getToken()
    const values = form.getFieldsValue()
    const params = new URLSearchParams()
    Object.keys(values).forEach((key) => {
      if (values[key] !== undefined && values[key] !== null && values[key] !== '') {
        if (key === 'plan_date' && values[key]) {
          params.append(key, dayjs(values[key]).format('YYYY-MM-DD'))
        } else {
          params.append(key, String(values[key]))
        }
      }
    })
    const url = exportTasks() + (params.toString() ? `?${params.toString()}` : '')
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const blob = await res.blob()
      const blobUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = `fishing_tasks_${dayjs().format('YYYYMMDDHHmmss')}.xlsx`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(blobUrl)
      message.success('导出成功')
    } catch (e) {
      message.error('导出失败')
    }
  }

  const handleCreate = async () => {
    try {
      const values = await createForm.validateFields()
      const payload = { ...values }
      if (payload.plan_date) {
        payload.plan_date = dayjs(payload.plan_date).format('YYYY-MM-DD')
      }
      await createTask(payload)
      message.success('创建任务成功')
      setCreateModalVisible(false)
      createForm.resetFields()
      fetchData()
    } catch (e) {
      if (e?.errorFields) {
        message.warning('请填写必填项')
      }
    }
  }

  const handleImport = async (file) => {
    setImportLoading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await batchImportTasks(formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      message.success(
        `导入完成：成功 ${res?.success_count || 0} 条，失败 ${res?.failed_count || 0} 条`
      )
      setImportModalVisible(false)
      fetchData()
    } catch (e) {
    } finally {
      setImportLoading(false)
    }
    return false
  }

  const columns = [
    {
      title: '任务单号',
      dataIndex: 'task_no',
      fixed: 'left',
      width: 160,
      render: (text, record) => (
        <a onClick={() => navigate(`/tasks/${record.id}`)}>{text}</a>
      ),
    },
    {
      title: '塘口号',
      dataIndex: 'pond_no',
      width: 100,
    },
    {
      title: '鱼种',
      dataIndex: 'fish_species',
      width: 100,
    },
    {
      title: '计划量(kg)',
      dataIndex: 'plan_weight',
      width: 110,
      render: (val) => (val !== undefined && val !== null ? Number(val).toFixed(2) : '-'),
    },
    {
      title: '实际量(kg)',
      dataIndex: 'actual_weight',
      width: 110,
      render: (val) => (val !== undefined && val !== null ? Number(val).toFixed(2) : '-'),
    },
    {
      title: '计划日期',
      dataIndex: 'plan_date',
      width: 110,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (status) => {
        const conf = STATUS_MAP[status] || {}
        return <Tag color={conf.color}>{conf.label || status}</Tag>
      },
    },
    {
      title: '阶段',
      dataIndex: 'stage',
      width: 100,
      render: (stage) => {
        const conf = STAGE_MAP[stage] || {}
        return <Tag color={conf.color}>{conf.label || stage}</Tag>
      },
    },
    {
      title: '来源',
      dataIndex: 'source',
      width: 100,
      render: (source) => SOURCE_MAP[source]?.label || source,
    },
    {
      title: '差异标记',
      dataIndex: 'has_diff',
      width: 100,
      render: (val) =>
        val ? <Tag color="red">有差异</Tag> : <Tag color="green">一致</Tag>,
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 170,
      render: (val) => val ? dayjs(val).format('YYYY-MM-DD HH:mm:ss') : '-',
    },
    {
      title: '创建人',
      dataIndex: 'created_by_name',
      width: 100,
    },
    {
      title: '操作',
      fixed: 'right',
      width: 100,
      render: (_, record) => (
        <Button type="link" onClick={() => navigate(`/tasks/${record.id}`)}>
          详情
        </Button>
      ),
    },
  ]

  const rowSelection = {
    selectedRowKeys,
    onChange: setSelectedRowKeys,
    getCheckboxProps: () => ({ disabled: false }),
  }

  return (
    <div className="page-container">
      <div className="filter-card">
        <Form form={form} layout="inline">
          <Row gutter={16} style={{ width: '100%' }}>
            <Col span={6}>
              <Form.Item name="status" label="状态">
                <Select placeholder="请选择状态" allowClear options={STATUS_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="stage" label="阶段">
                <Select placeholder="请选择阶段" allowClear options={STAGE_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="source" label="来源">
                <Select placeholder="请选择来源" allowClear options={SOURCE_OPTIONS} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="keyword" label="关键词">
                <Input placeholder="任务单号/塘口号/鱼种" allowClear />
              </Form.Item>
            </Col>
          </Row>
          <Row>
            <Col span={24} style={{ textAlign: 'right' }}>
              <Space>
                <Button icon={<SearchOutlined />} type="primary" onClick={handleSearch}>
                  查询
                </Button>
                <Button icon={<ReloadOutlined />} onClick={handleReset}>
                  重置
                </Button>
              </Space>
            </Col>
          </Row>
        </Form>
      </div>

      <div className="table-card">
        <div className="table-toolbar">
          <Space wrap>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateModalVisible(true)}>
              创建任务
            </Button>
            <Button icon={<ImportOutlined />} onClick={() => setImportModalVisible(true)}>
              批量导入
            </Button>
            <Button icon={<ExportOutlined />} onClick={handleExport}>
              导出
            </Button>
            {canVerify && (
              <>
                <Button type="primary" icon={<CheckOutlined />} onClick={() => handleBatchVerify(true)}>
                  批量核验通过
                </Button>
                <Button danger icon={<CloseOutlined />} onClick={() => handleBatchVerify(false)}>
                  批量核验失败
                </Button>
              </>
            )}
            {selectedRowKeys.length > 0 && (
              <span className="selected-info">已选择 {selectedRowKeys.length} 项</span>
            )}
          </Space>
        </div>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={data}
          columns={columns}
          rowSelection={rowSelection}
          scroll={{ x: 1600 }}
          pagination={{
            current: pagination.page,
            pageSize: pagination.page_size,
            total,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 条`,
            onChange: handleTableChange,
          }}
        />
      </div>

      <Modal
        title="创建任务"
        open={createModalVisible}
        onCancel={() => {
          setCreateModalVisible(false)
          createForm.resetFields()
        }}
        onOk={handleCreate}
        okText="创建"
        cancelText="取消"
        maskClosable={false}
        className="create-modal"
      >
        <Form form={createForm} layout="vertical">
          <Form.Item
            label="塘口号"
            name="pond_no"
            rules={[{ required: true, message: '请输入塘口号' }]}
          >
            <Input placeholder="请输入塘口号" />
          </Form.Item>
          <Form.Item
            label="鱼种"
            name="fish_species"
            rules={[{ required: true, message: '请输入鱼种' }]}
          >
            <Input placeholder="请输入鱼种" />
          </Form.Item>
          <Form.Item
            label="计划量(kg)"
            name="plan_weight"
            rules={[{ required: true, message: '请输入计划量' }]}
          >
            <InputNumber style={{ width: '100%' }} placeholder="请输入计划量(kg)" />
          </Form.Item>
          <Form.Item
            label="计划日期"
            name="plan_date"
            rules={[{ required: true, message: '请选择计划日期' }]}
          >
            <DatePicker style={{ width: '100%' }} placeholder="请选择计划日期" />
          </Form.Item>
          <Form.Item
            label="操作人"
            name="operator"
            rules={[{ required: true, message: '请输入操作人' }]}
          >
            <Input placeholder="请输入操作人" />
          </Form.Item>
          <Form.Item
            label="来源"
            name="source"
            rules={[{ required: true, message: '请选择来源' }]}
            initialValue="online"
          >
            <Select options={SOURCE_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="批量导入任务"
        open={importModalVisible}
        onCancel={() => setImportModalVisible(false)}
        footer={null}
        maskClosable={false}
      >
        <Upload.Dragger
          name="file"
          multiple={false}
          beforeUpload={handleImport}
          showUploadList={false}
          accept=".xlsx,.xls,.csv"
        >
          <p className="ant-upload-drag-icon">
            <ImportOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
          <p className="ant-upload-hint">支持 Excel、CSV 文件格式</p>
        </Upload.Dragger>
        {importLoading && <p style={{ textAlign: 'center', marginTop: 12 }}>导入中...</p>}
      </Modal>
    </div>
  )
}

export default TaskList
