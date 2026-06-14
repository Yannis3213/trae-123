import { useState, useEffect } from 'react';
import {
  Modal,
  Form,
  Select,
  Input,
  message,
} from 'antd';
import type { FormInstance } from 'antd';
import type { ExceptionTypeEnum } from '@/types';
import { ExceptionTypeLabelMap } from '@/types';
import { getExceptionTypes } from '@/api/harvest';

const { Option } = Select;
const { TextArea } = Input;

export interface ExceptionReasonFormValues {
  exceptionType: string;
  reason: string;
  remark?: string;
}

interface ExceptionReasonSelectorProps {
  open: boolean;
  title?: string;
  okText?: string;
  cancelText?: string;
  initialValues?: Partial<ExceptionReasonFormValues>;
  onOk: (values: ExceptionReasonFormValues) => Promise<void> | void;
  onCancel: () => void;
  confirmLoading?: boolean;
}

const ExceptionReasonSelector: React.FC<ExceptionReasonSelectorProps> = ({
  open,
  title = '退回原因选择',
  okText = '确认提交',
  cancelText = '取消',
  initialValues,
  onOk,
  onCancel,
  confirmLoading = false,
}) => {
  const [form] = Form.useForm<ExceptionReasonFormValues>();
  const [exceptionTypes, setExceptionTypes] = useState<Array<{ value: string; label: string }>>([]);

  useEffect(() => {
    loadExceptionTypes();
  }, []);

  useEffect(() => {
    if (open) {
      if (initialValues) {
        form.setFieldsValue(initialValues);
      } else {
        form.resetFields();
      }
    }
  }, [open, initialValues]);

  const loadExceptionTypes = async () => {
    try {
      const data = await getExceptionTypes();
      if (data && Array.isArray(data) && data.length > 0) {
        setExceptionTypes(data);
      } else {
        const defaultTypes = Object.entries(ExceptionTypeLabelMap).map(([value, label]) => ({
          value,
          label,
        }));
        setExceptionTypes(defaultTypes);
      }
    } catch (error) {
      console.error('加载异常类型失败:', error);
      const defaultTypes = Object.entries(ExceptionTypeLabelMap).map(([value, label]) => ({
        value,
        label,
      }));
      setExceptionTypes(defaultTypes);
    }
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      await onOk(values);
    } catch (error) {
      if ((error as any)?.errorFields) {
        return;
      }
      console.error('提交失败:', error);
    }
  };

  return (
    <Modal
      title={title}
      open={open}
      onOk={handleOk}
      onCancel={onCancel}
      okText={okText}
      cancelText={cancelText}
      confirmLoading={confirmLoading}
      width={520}
      destroyOnClose
      maskClosable={false}
    >
      <Form
        form={form}
        layout="vertical"
        preserve={false}
      >
        <Form.Item
          label="异常类型"
          name="exceptionType"
          rules={[{ required: true, message: '请选择异常类型' }]}
        >
          <Select placeholder="请选择异常类型" allowClear>
            {exceptionTypes.map((item) => (
              <Option key={item.value} value={item.value}>
                {item.label}
              </Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item
          label="详细原因"
          name="reason"
          rules={[
            { required: true, message: '请填写详细原因' },
            { min: 5, message: '原因描述至少5个字符' },
            { max: 500, message: '原因描述不能超过500个字符' },
          ]}
        >
          <TextArea
            rows={4}
            placeholder="请详细说明异常原因，便于后续处理"
            showCount
            maxLength={500}
          />
        </Form.Item>
        <Form.Item
          label="备注说明"
          name="remark"
          rules={[{ max: 200, message: '备注不能超过200个字符' }]}
        >
          <TextArea
            rows={3}
            placeholder="选填：其他需要补充说明的信息"
            showCount
            maxLength={200}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default ExceptionReasonSelector;
