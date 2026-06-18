import React from 'react'
import { Modal, Form, Input, message } from 'antd'
import { returnTask } from '../api/index.js'

function ReturnModal({ open, onCancel, onSuccess, taskId }) {
  const [form] = Form.useForm()
  const [loading, setLoading] = React.useState(false)

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      setLoading(true)
      await returnTask({
        task_id: taskId,
        return_opinion: values.return_opinion,
        previous_handler_result: values.previous_handler_result,
      })
      message.success('退回成功')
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
      title="退回任务"
      open={open}
      onCancel={() => {
        onCancel?.()
        form.resetFields()
      }}
      onOk={handleOk}
      okText="确认退回"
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
            rows={4}
            placeholder="请详细填写退回原因及说明"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default ReturnModal
