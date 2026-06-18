import React from 'react'
import { Modal, Form, Input, message } from 'antd'
import { resubmitTask } from '../api/index.js'

function ResubmitModal({ open, onCancel, onSuccess, taskId }) {
  const [form] = Form.useForm()
  const [loading, setLoading] = React.useState(false)

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      setLoading(true)
      await resubmitTask({
        task_id: taskId,
        correct_reason: values.correct_reason,
        return_opinion: values.return_opinion,
        previous_handler_result: values.previous_handler_result,
      })
      message.success('重新提交成功')
      form.resetFields()
      if (onSuccess) onSuccess()
    } catch (e) {
      if (e?.errorFields) {
        message.warning('请填写完整信息')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      title="重新提交任务"
      open={open}
      onCancel={() => {
        onCancel?.()
        form.resetFields()
      }}
      onOk={handleOk}
      okText="确认重新提交"
      cancelText="取消"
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
          label="退回意见"
          name="return_opinion"
          rules={[{ required: true, message: '请填写退回意见' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder="请填写退回意见"
          />
        </Form.Item>
        <Form.Item
          label="补正原因"
          name="correct_reason"
          rules={[{ required: true, message: '请填写补正原因' }]}
        >
          <Input.TextArea
            rows={3}
            placeholder="请详细填写补正内容和原因说明"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default ResubmitModal
