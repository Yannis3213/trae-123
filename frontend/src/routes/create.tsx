import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  Form,
  Input,
  Select,
  DatePicker,
  Button,
  Card,
  Space,
  message,
  Typography,
  Divider,
  InputNumber,
  Row,
  Col
} from 'antd';
import {
  ArrowLeftOutlined,
  SaveOutlined,
  FileAddOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useAuth } from '../utils/auth';
import { exceptionOrdersApi } from '../utils/api';
import {
  EXCEPTION_TYPE_NAMES,
  EXCEPTION_LEVEL_NAMES,
  EXCEPTION_LEVELS
} from '../utils/constants';

const { Title, Text } = Typography;
const { TextArea } = Input;

const CreatePage: React.FC = () => {
  const [form] = Form.useForm();
  const { user, isAuthenticated, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: '/login' });
    } else if (!hasPermission('create')) {
      message.error('您无权创建异常单');
      navigate({ to: '/' });
    }
  }, [isAuthenticated]);

  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      const data = {
        transport_order_no: values.transport_order_no,
        customer_name: values.customer_name,
        exception_type: values.exception_type,
        exception_level: values.exception_level,
        description: values.description,
        due_date: values.due_date.format('YYYY-MM-DD HH:mm:ss'),
        evidence_detention: values.detention_content ? {
          type: 'detention_note',
          content: values.detention_content
        } : null,
        reasons: values.reasons?.filter((r: any) => r.reason_detail) || []
      };

      await exceptionOrdersApi.create(data);
      message.success('异常单创建成功');
      navigate({ to: '/' });
    } catch (error: any) {
      message.error(error.response?.data?.error || error.response?.data?.details?.[0] || '创建失败');
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    navigate({ to: '/' });
  };

  if (!isAuthenticated || !hasPermission('create')) {
    return null;
  }

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center' }}>
        <Button icon={<ArrowLeftOutlined />} onClick={goBack} style={{ marginRight: 16 }}>
          返回列表
        </Button>
        <Title level={3} style={{ margin: 0 }}>
          <FileAddOutlined /> 新增运输异常单
        </Title>
      </div>

      <Card>
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{
            exception_level: EXCEPTION_LEVELS.NORMAL,
            due_date: dayjs().add(3, 'day')
          }}
        >
          <Row gutter={24}>
            <Col span={12}>
              <Form.Item
                name="transport_order_no"
                label="运输单号"
                rules={[{ required: true, message: '请输入运输单号' }]}
              >
                <Input placeholder="请输入运输单号" size="large" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="customer_name"
                label="客户名称"
                rules={[{ required: true, message: '请输入客户名称' }]}
              >
                <Input placeholder="请输入客户名称" size="large" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={24}>
            <Col span={12}>
              <Form.Item
                name="exception_type"
                label="异常类型"
                rules={[{ required: true, message: '请选择异常类型' }]}
              >
                <Select placeholder="请选择异常类型" size="large">
                  {Object.entries(EXCEPTION_TYPE_NAMES).map(([value, label]) => (
                    <Select.Option key={value} value={value}>{label}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="exception_level"
                label="紧急程度"
                rules={[{ required: true, message: '请选择紧急程度' }]}
              >
                <Select placeholder="请选择紧急程度" size="large">
                  {Object.entries(EXCEPTION_LEVEL_NAMES).map(([value, label]) => (
                    <Select.Option key={value} value={value}>{label}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="description"
            label="异常描述"
            rules={[{ required: true, message: '请输入异常描述' }]}
          >
            <TextArea
              rows={4}
              placeholder="请详细描述异常情况，包括时间、地点、涉及货物等信息"
              size="large"
            />
          </Form.Item>

          <Form.Item
            name="due_date"
            label="要求完成日期"
            rules={[{ required: true, message: '请选择要求完成日期' }]}
          >
            <DatePicker
              showTime
              style={{ width: '100%' }}
              size="large"
              placeholder="请选择要求完成日期"
            />
          </Form.Item>

          <Divider orientation="left">
            <Text strong>异常滞留证据（可选，登记时可补充）</Text>
          </Divider>

          <Form.Item name="detention_content" label="滞留现场情况说明">
            <TextArea
              rows={3}
              placeholder="请描述异常发生时的现场情况、拍照留证情况、货物状态等"
            />
          </Form.Item>

          <Divider orientation="left">
            <Text strong>初步异常原因（可选）</Text>
          </Divider>

          <Form.List name="reasons">
            {(fields, { add, remove }) => (
              <>
                {fields.map((field, index) => (
                  <Card key={field.key} size="small" style={{ marginBottom: 12 }}>
                    <Row gutter={12}>
                      <Col span={8}>
                        <Form.Item
                          {...field}
                          name={[field.name, 'reason_type']}
                          label="原因类型"
                          style={{ marginBottom: 0 }}
                        >
                          <Select placeholder="选择原因类型">
                            <Select.Option value="traffic">交通事故</Select.Option>
                            <Select.Option value="weather">天气原因</Select.Option>
                            <Select.Option value="equipment">设备故障</Select.Option>
                            <Select.Option value="human">人为失误</Select.Option>
                            <Select.Option value="theft">被盗/丢失</Select.Option>
                            <Select.Option value="temperature">温控异常</Select.Option>
                            <Select.Option value="other">其他原因</Select.Option>
                          </Select>
                        </Form.Item>
                      </Col>
                      <Col span={10}>
                        <Form.Item
                          {...field}
                          name={[field.name, 'reason_detail']}
                          label="原因详情"
                          style={{ marginBottom: 0 }}
                        >
                          <Input placeholder="详细原因说明" />
                        </Form.Item>
                      </Col>
                      <Col span={5}>
                        <Form.Item
                          {...field}
                          name={[field.name, 'responsible_party']}
                          label="责任方"
                          style={{ marginBottom: 0 }}
                        >
                          <Input placeholder="责任方" />
                        </Form.Item>
                      </Col>
                      <Col span={1} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Button type="text" danger onClick={() => remove(field.name)}>删除</Button>
                      </Col>
                    </Row>
                  </Card>
                ))}
                <Button type="dashed" onClick={() => add()} block>
                  + 添加原因
                </Button>
              </>
            )}
          </Form.List>

          <Divider />

          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" size="large" icon={<SaveOutlined />} loading={loading}>
                提交异常单
              </Button>
              <Button size="large" onClick={goBack}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export const Route = createFileRoute('/create')({
  component: CreatePage
});
