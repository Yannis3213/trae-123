import React from 'react'
import { Modal, Form, Input, InputNumber, DatePicker, Row, Col, message } from 'antd'
import dayjs from 'dayjs'
import { correctTask } from '../api/index.js'

const editableFields = [
  { name: 'pond_no', label: '塘口号' },
  { name: 'fish_species', label: '鱼种' },
  { name: 'plan_weight', label: '计划量(kg)', type: 'number' },
  { name: 'actual_weight', label: '实际量(kg)', type: 'number' },
  { name: 'plan_date', label: '计划日期', type: 'date' },
  { name: 'actual_date', label: '实际日期', type: 'date' },
  { name: 'sorting_weight', label: '分拣重量(kg)', type: 'number' },
  { name: 'sorting_date', label: '分拣日期', type: 'date' },
  { name: 'sales_weight', label: '销售重量(kg)', type: 'number' },
  { name: 'sales_date', label: '销售日期', type: 'date' },
  { name: 'buyer_name', label: '收购方' },
]

function CorrectModal({ open, onCancel, onSuccess, taskId, task }) {
  const [form] = Form.useForm()
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    if (open && task) {
      const initialValues = {}
      editableFields.forEach((field) => {
        if (task[field.name] !== undefined && task[field.name] !== null) {
          if (field.type === 'date' && task[field.name]) {
            initialValues[field.name] = dayjs(task[field.name])
          } else {
            initialValues[field.name] = task[field.name]
          }
        }
      })
      form.setFieldsValue(initialValues)
    }
  }, [open, task, form])

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      setLoading(true)
      const taskData = {}
      editableFields.forEach((field) => {
        if (values[field.name] !== undefined && values[field.name] !== null) {
          if (field.type === 'date' && values[field.name]) {
            taskData[field.name] = dayjs(values[field.name]).format('YYYY-MM-DD')
          } else {
            taskData[field.name] = values[field.name]
          }
        }
      })
      await correctTask({
        task_id: taskId,
        correct_reason: values.correct_reason,
        previous_handler_result: values.previous_handler_result,
        task_data: taskData,
      })
      message.success('补正成功')
      form.resetFields()
      if (onSuccess) onSuccess()
    } catch (e) {
      if (e?.errorFields) {
        message.warning('请填写必填项')
      }
    } finally {
      setLoading(false)
    }
  }

  const renderField = (field) => {
    if (field.type === 'number') {
      return <InputNumber style={{ width: '100%' }} placeholder={`请输入${field.label}`} />
    }
    if (field.type === 'date') {
      return <DatePicker style={{ width: '100%' }} placeholder={`请选择${field.label}`} />
    }
    return <Input placeholder={`请输入${field.label}`} />
  }

  return (
    <Modal
      title="补正任务信息"
      open={open}
      onCancel={() => {
        onCancel?.()
        form.resetFields()
      }}
      onOk={handleOk}
      okText="保存补正"
      cancelText="取消"
      width={720}
      maskClosable={false}
      confirmLoading={loading}
    >
      <Form form={form} layout="vertical">
        <Form.Item
          label="上一处理人结果"
          name="previous_handler_result"
          rules={[{ required: true, message: '请填写上一处理人结果' }]}
        >
          <Input.TextArea
            rows={2}
            placeholder="请填写上一处理人结果"
          />
        </Form.Item>
        <Form.Item
          label="补正原因"
          name="correct_reason"
          rules={[{ required: true, message: '请填写补正原因' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder="请填写补正原因及说明"
          />
        </Form.Item>
        <Row gutter={16}>
          {editableFields.map((field) => (
            <Col span={12} key={field.name}>
              <Form.Item label={field.label} name={field.name}>
                {renderField(field)}
              </Form.Item>
            </Col>
          ))}
        </Row>
      </Form>
    </Modal>
  )
}

export default CorrectModal
