import React from 'react'
import { Steps, Form, Input, InputNumber, DatePicker, Button, Card, message } from 'antd'
import dayjs from 'dayjs'
import { STAGE_MAP } from '../utils/constants.js'
import { advanceStage } from '../api/index.js'

const stages = ['booking', 'sorting', 'sales']

const stageFormFields = {
  booking: [
    { name: 'actual_weight', label: '实际重量(kg)', type: 'number' },
    { name: 'actual_date', label: '实际日期', type: 'date' },
  ],
  sorting: [
    { name: 'sorting_weight', label: '分拣重量(kg)', type: 'number' },
    { name: 'sorting_date', label: '分拣日期', type: 'date' },
    { name: 'sorting_operator', label: '分拣操作人' },
  ],
  sales: [
    { name: 'sales_weight', label: '销售重量(kg)', type: 'number' },
    { name: 'sales_date', label: '销售日期', type: 'date' },
    { name: 'sales_operator', label: '销售操作人' },
    { name: 'buyer_name', label: '收购方' },
  ],
}

function TaskFlow({ task, onSuccess }) {
  const [form] = Form.useForm()
  const [loading, setLoading] = React.useState(false)
  const currentIndex = stages.indexOf(task?.stage || 'booking')

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      setLoading(true)
      const payload = {
        task_id: task.id,
        stage: nextStage,
      }
      Object.keys(values).forEach((key) => {
        if (values[key] !== undefined && values[key] !== null && values[key] !== '') {
          if (key.includes('_date') && values[key]) {
            payload[key] = dayjs(values[key]).format('YYYY-MM-DD')
          } else {
            payload[key] = values[key]
          }
        }
      })
      await advanceStage(payload)
      message.success('阶段推进成功')
      form.resetFields()
      if (onSuccess) onSuccess()
    } catch (e) {
      if (e?.errorFields) {
        message.warning('请填写完整的阶段信息')
      }
    } finally {
      setLoading(false)
    }
  }

  const renderFormFields = (stageKey) => {
    const fields = stageFormFields[stageKey] || []
    return fields.map((field) => (
      <Form.Item
        key={field.name}
        label={field.label}
        name={field.name}
      >
        {field.type === 'number' && <InputNumber style={{ width: '100%' }} placeholder={`请输入${field.label}`} />}
        {field.type === 'date' && <DatePicker style={{ width: '100%' }} placeholder={`请选择${field.label}`} />}
        {!field.type && <Input placeholder={`请输入${field.label}`} />}
      </Form.Item>
    ))
  }

  const stepItems = stages.map((s, idx) => ({
    title: STAGE_MAP[s]?.label || s,
    description: idx < currentIndex ? '已完成' : idx === currentIndex ? '进行中' : '未开始',
    status: idx < currentIndex ? 'finish' : idx === currentIndex ? 'process' : 'wait',
  }))

  const nextStage = currentIndex < stages.length - 1 ? stages[currentIndex + 1] : null

  return (
    <div className="task-flow">
      <Steps
        current={currentIndex}
        items={stepItems}
        direction="vertical"
        size="small"
      />
      <Card
        size="small"
        title={`当前阶段：${STAGE_MAP[task?.stage]?.label || task?.stage}`}
        style={{ marginTop: 16 }}
        className="stage-form-card"
      >
        <Form form={form} layout="vertical" size="small">
          {renderFormFields(task?.stage)}
          {nextStage && (
            <Form.Item>
              <Button type="primary" onClick={handleSubmit} block loading={loading}>
                推进到下一阶段（{STAGE_MAP[nextStage]?.label}）
              </Button>
            </Form.Item>
          )}
          {!nextStage && (
            <p style={{ color: '#52c41a', textAlign: 'center', margin: 0 }}>
              已完成全部阶段
            </p>
          )}
        </Form>
      </Card>
    </div>
  )
}

export default TaskFlow
