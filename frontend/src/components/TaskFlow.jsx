import React from 'react'
import { Steps, Form, Input, InputNumber, DatePicker, Button, Card, message, Descriptions } from 'antd'
import dayjs from 'dayjs'
import { STAGE_MAP } from '../utils/constants.js'
import { advanceStage } from '../api/index.js'
import { getUser } from '../utils/auth.js'

const stages = ['booking', 'sorting', 'sales']

const targetStageFormFields = {
  sorting: [
    { name: 'actual_weight', label: '实际捕捞量(kg)', type: 'number', required: true },
    { name: 'actual_date', label: '实际捕捞日期', type: 'date' },
    { name: 'sorting_weight', label: '分拣入库量(kg)', type: 'number', required: true },
    { name: 'sorting_date', label: '分拣日期', type: 'date' },
    { name: 'sorting_operator', label: '分拣操作人' },
  ],
  sales: [
    { name: 'sales_weight', label: '销售交接量(kg)', type: 'number', required: true },
    { name: 'sales_date', label: '销售日期', type: 'date', required: true },
    { name: 'sales_operator', label: '销售交接人', required: true },
    { name: 'buyer_name', label: '收购方', required: true },
  ],
}

function TaskFlow({ task, onSuccess }) {
  const [form] = Form.useForm()
  const [loading, setLoading] = React.useState(false)
  const currentIndex = stages.indexOf(task?.stage || 'booking')
  const nextStage = currentIndex < stages.length - 1 ? stages[currentIndex + 1] : null
  const user = getUser()
  const canAdvance = user?.role === 'pond_admin' && task?.status === 'pending_verify'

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
      message.success(`已推进到${STAGE_MAP[nextStage]?.label}阶段`)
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
    const fields = targetStageFormFields[stageKey] || []
    return fields.map((field) => (
      <Form.Item
        key={field.name}
        label={field.label}
        name={field.name}
        rules={field.required ? [{ required: true, message: `请填写${field.label}` }] : []}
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

  const currentStageData = []
  if (task?.stage === 'booking' || currentIndex > 0) {
    currentStageData.push({ label: '计划量(kg)', value: task?.plan_weight })
    if (task?.actual_weight) currentStageData.push({ label: '实际量(kg)', value: task?.actual_weight })
    if (task?.actual_date) currentStageData.push({ label: '实际日期', value: task?.actual_date })
  }
  if (currentIndex >= 1 && task?.sorting_weight) {
    currentStageData.push({ label: '分拣量(kg)', value: task?.sorting_weight })
    if (task?.sorting_date) currentStageData.push({ label: '分拣日期', value: task?.sorting_date })
    if (task?.sorting_operator) currentStageData.push({ label: '分拣操作人', value: task?.sorting_operator })
  }
  if (currentIndex >= 2 && task?.sales_weight) {
    currentStageData.push({ label: '销售量(kg)', value: task?.sales_weight })
    if (task?.sales_date) currentStageData.push({ label: '销售日期', value: task?.sales_date })
    if (task?.sales_operator) currentStageData.push({ label: '销售交接人', value: task?.sales_operator })
    if (task?.buyer_name) currentStageData.push({ label: '收购方', value: task?.buyer_name })
  }

  return (
    <div className="task-flow">
      <Steps
        current={currentIndex}
        items={stepItems}
        direction="vertical"
        size="small"
      />

      {currentStageData.length > 0 && (
        <Descriptions column={2} size="small" bordered style={{ marginTop: 12 }}>
          {currentStageData.map((item, idx) => (
            <Descriptions.Item key={idx} label={item.label}>
              {item.value !== undefined && item.value !== null ? String(item.value) : '-'}
            </Descriptions.Item>
          ))}
        </Descriptions>
      )}

      {nextStage && canAdvance && (
        <Card
          size="small"
          title={`推进到：${STAGE_MAP[nextStage]?.label}（请填写目标阶段信息）`}
          style={{ marginTop: 16 }}
          className="stage-form-card"
        >
          <Form form={form} layout="vertical" size="small">
            {renderFormFields(nextStage)}
            <Form.Item>
              <Button type="primary" onClick={handleSubmit} block loading={loading}>
                确认推进到{STAGE_MAP[nextStage]?.label}阶段
              </Button>
            </Form.Item>
          </Form>
        </Card>
      )}

      {!nextStage && (
        <Card size="small" style={{ marginTop: 16 }}>
          <p style={{ color: '#52c41a', textAlign: 'center', margin: 0, fontWeight: 'bold' }}>
            已完成全部阶段，等待基地负责人确认
          </p>
        </Card>
      )}

      {nextStage && !canAdvance && (
        <Card size="small" style={{ marginTop: 16 }}>
          <p style={{ color: '#999', textAlign: 'center', margin: 0 }}>
            {task?.status === 'verify_failed'
              ? '任务核验失败，请先补正或重新提交后才能推进阶段'
              : '当前状态不允许推进阶段'}
          </p>
        </Card>
      )}
    </div>
  )
}

export default TaskFlow
