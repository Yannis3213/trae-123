import { useState } from 'react'
import {
  Form,
  Input,
  Button,
  Upload,
  Space,
  Card,
  message,
  Select,
  DatePicker,
  Checkbox,
  Row,
  Col
} from 'antd'
import {
  UploadOutlined,
  InboxOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { PRIORITY, PRIORITY_TEXT } from '../utils/constants'

const { TextArea } = Input
const { Dragger } = Upload

function TicketRectifyForm({ onSubmit, onCancel, submitting = false, initialValues = {} }) {
  const [form] = Form.useForm()
  const [fileList, setFileList] = useState(
    initialValues.evidence_urls?.map((url, i) => ({
      uid: i,
      name: `证据文件${i + 1}`,
      status: 'done',
      url
    })) || []
  )

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const evidence_urls = fileList.map((f) => f.url || `/uploads/${Date.now()}-${f.name}`)
      onSubmit({
        title: values.title,
        customer_name: values.customer_name,
        customer_contact: values.customer_contact,
        demand_desc: values.demand_desc,
        priority: values.priority,
        due_date: values.due_date ? dayjs(values.due_date).format('YYYY-MM-DD') : undefined,
        delivery_id: values.delivery_id,
        evidence_urls,
        anomaly_reason: values.anomaly_reason,
        remark: values.remark,
        submit_now: values.submit_now || false
      })
    } catch (err) {
      if (err.errorFields) {
        message.warning('请填写必填项')
      }
    }
  }

  const uploadProps = {
    fileList,
    onChange: ({ fileList: newList }) => {
      setFileList(
        newList.map((f) => {
          if (f.status === 'done' && !f.url) {
            return { ...f, url: `/mock-uploads/${Date.now()}-${f.name}` }
          }
          return f
        })
      )
    },
    beforeUpload: () => {
      return false
    },
    customRequest: ({ file, onSuccess }) => {
      setTimeout(() => {
        onSuccess('ok')
        message.success(`${file.name} 上传成功（模拟）`)
      }, 500)
    }
  }

  const priorityOptions = Object.entries(PRIORITY_TEXT).map(([value, label]) => ({
    value,
    label
  }))

  return (
    <Card title="补正信息表单" style={{ marginBottom: 16 }}>
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          title: initialValues.title,
          customer_name: initialValues.customer_name,
          customer_contact: initialValues.customer_contact,
          demand_desc: initialValues.demand_desc,
          priority: initialValues.priority || PRIORITY.MEDIUM,
          due_date: initialValues.due_date ? dayjs(initialValues.due_date) : undefined,
          delivery_id: initialValues.delivery_id,
          anomaly_reason: initialValues.anomaly_reason,
          remark: '',
          submit_now: false
        }}
      >
        <Row gutter={16}>
          <Col span={24}>
            <Form.Item
              label="需求标题"
              name="title"
            >
              <Input placeholder="请输入需求标题（可选，不填则不修改）" maxLength={100} showCount />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label="客户名称"
              name="customer_name"
            >
              <Input placeholder="请输入客户名称（可选）" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label="客户联系人"
              name="customer_contact"
            >
              <Input placeholder="请输入客户联系人（可选）" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label="优先级"
              name="priority"
            >
              <Select options={priorityOptions} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label="截止日期"
              name="due_date"
            >
              <DatePicker
                style={{ width: '100%' }}
                disabledDate={(current) => current && current < dayjs().startOf('day')}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label="交付顾问ID"
              name="delivery_id"
            >
              <Input placeholder="请输入交付顾问ID（可选）" />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item label="需求描述" name="demand_desc">
              <TextArea rows={3} placeholder="请详细描述需求内容（可选）..." />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          label="异常原因说明"
          name="anomaly_reason"
        >
          <TextArea
            rows={3}
            placeholder="如存在异常情况，请在此说明（可选）..."
          />
        </Form.Item>

        <Form.Item label="证据附件">
          <Dragger {...uploadProps} multiple>
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">点击或拖拽文件到此区域上传</p>
            <p className="ant-upload-hint">
              支持多文件上传，作为补正的证据材料（模拟上传）
            </p>
          </Dragger>
        </Form.Item>

        <Form.Item label="操作备注" name="remark">
          <TextArea rows={2} placeholder="请输入操作备注（可选）..." />
        </Form.Item>

        <Form.Item name="submit_now" valuePropName="checked">
          <Checkbox>补正后立即提交办理</Checkbox>
        </Form.Item>

        <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
          <Space>
            <Button onClick={onCancel} disabled={submitting}>
              取消
            </Button>
            <Button
              type="primary"
              onClick={handleSubmit}
              loading={submitting}
            >
              提交补正
            </Button>
          </Space>
        </Form.Item>
      </Form>
    </Card>
  )
}

export default TicketRectifyForm
