import React, { useState } from 'react';
import {
  Form, Input, InputNumber, Select, Button, Card, DatePicker, Col, Row,
  message, Steps, Divider, Alert,
} from 'antd';
import {
  ArrowLeftOutlined, CheckCircleOutlined, EyeOutlined, ShoppingCartOutlined,
  BellOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { ordersApi } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';
import { UserRole } from '../types/index.js';

const { Step } = Steps;

export default function CreateOrderPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [showDuplicate, setShowDuplicate] = useState(null);

  const canCreate = user?.role === UserRole.OPTOMETRIST;

  const handleSubmit = async () => {
    if (!canCreate) {
      message.error('仅验光师可创建配镜订单');
      return;
    }
    try {
      const values = await form.validateFields();
      setLoading(true);

      const examRecord = values.left_sphere != null ? {
        left_sphere: values.left_sphere || 0,
        left_cylinder: values.left_cylinder || 0,
        left_axis: values.left_axis || 0,
        right_sphere: values.right_sphere || 0,
        right_cylinder: values.right_cylinder || 0,
        right_axis: values.right_axis || 0,
        pd: values.pd || 0,
        notes: values.exam_notes || '',
      } : null;

      const lensOrder = values.left_lens_type ? {
        left_lens_type: values.left_lens_type || '',
        right_lens_type: values.right_lens_type || values.left_lens_type || '',
        left_lens_material: values.left_lens_material || '',
        right_lens_material: values.right_lens_material || values.left_lens_material || '',
        frame_model: values.frame_model || '',
        frame_color: values.frame_color || '',
        order_deadline: values.order_deadline
          ? values.order_deadline.toDate().toISOString()
          : dayjs().add(3, 'day').toISOString(),
        ordered_at: values.ordered_at ? values.ordered_at.toDate().toISOString() : null,
        supplier_name: values.supplier_name || '',
      } : null;

      const res = await ordersApi.create({
        patient_name: values.patient_name,
        patient_phone: values.patient_phone,
        patient_id_card: values.patient_id_card || null,
        exam_record: examRecord,
        lens_order: lensOrder,
      });

      if (res.success) {
        message.success('配镜订单创建成功');
        setTimeout(() => navigate(`/orders/${res.data}`), 500);
      }
    } catch (e) {
      if (e.response?.status === 409 && e.response?.data?.message) {
        setShowDuplicate(e.response.data.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    { title: '患者信息', icon: <EyeOutlined /> },
    { title: '验光档案', icon: <EyeOutlined /> },
    { title: '镜片订购', icon: <ShoppingCartOutlined /> },
    { title: '取镜通知', icon: <BellOutlined /> },
  ];

  const nextStep = () => {
    if (step < steps.length - 1) setStep(step + 1);
  };
  const prevStep = () => {
    if (step > 0) setStep(step - 1);
  };

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>返回</Button>
          <h2 className="page-title">新建配镜订单</h2>
        </div>
        <Button onClick={handleSubmit} type="primary" loading={loading}>
          <CheckCircleOutlined /> 创建订单
        </Button>
      </div>

      {showDuplicate && (
        <Alert
          type="warning"
          showIcon
          message="重复补录拦截"
          description={showDuplicate}
          closable
          onClose={() => setShowDuplicate(null)}
          style={{ marginBottom: 20 }}
        />
      )}

      {!canCreate && (
        <Alert
          type="error"
          showIcon
          message="权限不足"
          description="仅验光师角色可以创建配镜订单，请切换账号后重试。"
          style={{ marginBottom: 20 }}
        />
      )}

      <Steps current={step} items={steps} style={{ marginBottom: 24 }} onChange={setStep} />

      <Card>
        <Form form={form} layout="vertical" size="large">
          {step === 0 && (
            <div className="form-section">
              <div className="form-section-title">
                <EyeOutlined style={{ color: '#1677ff' }} />
                患者基本信息
              </div>
              <Row gutter={20}>
                <Col span={8}>
                  <Form.Item
                    label="患者姓名"
                    name="patient_name"
                    rules={[{ required: true, message: '请输入患者姓名' }]}
                  >
                    <Input placeholder="请输入患者姓名" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item
                    label="联系电话"
                    name="patient_phone"
                    rules={[
                      { required: true, message: '请输入联系电话' },
                      { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号码' },
                    ]}
                  >
                    <Input placeholder="请输入11位手机号" maxLength={11} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item
                    label="身份证号（可选）"
                    name="patient_id_card"
                    rules={[
                      { pattern: /(^\d{15}$)|(^\d{17}(\d|X|x)$)/, message: '请输入正确的身份证号' },
                    ]}
                  >
                    <Input placeholder="用于历史追溯重复检测" maxLength={18} />
                  </Form.Item>
                </Col>
              </Row>
            </div>
          )}

          {step === 1 && (
            <div className="form-section">
              <div className="form-section-title">
                <EyeOutlined style={{ color: '#1677ff' }} />
                验光档案（球镜/柱镜/轴位）
              </div>
              <div className="eye-grid">
                <div className="eye-col">
                  <div className="eye-col-title">左眼（OS）</div>
                  <Row gutter={12}>
                    <Col span={8}>
                      <Form.Item label="球镜 (DS)" name="left_sphere">
                        <InputNumber style={{ width: '100%' }} step={0.25} min={-20} max={20} placeholder="如 -2.50" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item label="柱镜 (DC)" name="left_cylinder">
                        <InputNumber style={{ width: '100%' }} step={0.25} min={-10} max={0} placeholder="如 -0.50" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item label="轴位 (°)" name="left_axis">
                        <InputNumber style={{ width: '100%' }} min={0} max={180} placeholder="0-180" />
                      </Form.Item>
                    </Col>
                  </Row>
                </div>
                <div className="eye-col">
                  <div className="eye-col-title">右眼（OD）</div>
                  <Row gutter={12}>
                    <Col span={8}>
                      <Form.Item label="球镜 (DS)" name="right_sphere">
                        <InputNumber style={{ width: '100%' }} step={0.25} min={-20} max={20} placeholder="如 -3.00" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item label="柱镜 (DC)" name="right_cylinder">
                        <InputNumber style={{ width: '100%' }} step={0.25} min={-10} max={0} placeholder="如 -0.75" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item label="轴位 (°)" name="right_axis">
                        <InputNumber style={{ width: '100%' }} min={0} max={180} placeholder="0-180" />
                      </Form.Item>
                    </Col>
                  </Row>
                </div>
              </div>
              <Row gutter={20}>
                <Col span={8}>
                  <Form.Item label="瞳距 (mm)" name="pd">
                    <InputNumber style={{ width: '100%' }} min={50} max={80} step={0.5} placeholder="如 62.0" />
                  </Form.Item>
                </Col>
                <Col span={16}>
                  <Form.Item label="验光备注" name="exam_notes">
                    <Input.TextArea rows={2} placeholder="验光过程中的特殊说明" />
                  </Form.Item>
                </Col>
              </Row>
            </div>
          )}

          {step === 2 && (
            <div className="form-section">
              <div className="form-section-title">
                <ShoppingCartOutlined style={{ color: '#52c41a' }} />
                镜片与镜架订购信息
              </div>
              <Row gutter={20}>
                <Col span={8}>
                  <Form.Item label="左眼镜片类型" name="left_lens_type">
                    <Select options={[
                      { value: '单光', label: '单光' },
                      { value: '双光', label: '双光' },
                      { value: '渐进多焦点', label: '渐进多焦点' },
                      { value: '抗蓝光', label: '抗蓝光' },
                      { value: '变色', label: '变色' },
                    ]} placeholder="选择镜片类型" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="右眼镜片类型" name="right_lens_type">
                    <Select options={[
                      { value: '单光', label: '单光' },
                      { value: '双光', label: '双光' },
                      { value: '渐进多焦点', label: '渐进多焦点' },
                      { value: '抗蓝光', label: '抗蓝光' },
                      { value: '变色', label: '变色' },
                    ]} placeholder="默认同左眼" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="供应商" name="supplier_name">
                    <Input placeholder="镜片供应商名称" />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={20}>
                <Col span={8}>
                  <Form.Item label="左眼镜片材质" name="left_lens_material">
                    <Select options={[
                      { value: '树脂1.56', label: '树脂 1.56（普通）' },
                      { value: '树脂1.61', label: '树脂 1.61（超薄）' },
                      { value: '树脂1.67', label: '树脂 1.67（特薄）' },
                      { value: '树脂1.74', label: '树脂 1.74（最薄）' },
                      { value: 'PC镜片', label: 'PC 镜片（防冲击）' },
                      { value: '玻璃', label: '玻璃镜片' },
                    ]} placeholder="选择镜片材质" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="右眼镜片材质" name="right_lens_material">
                    <Select options={[
                      { value: '树脂1.56', label: '树脂 1.56（普通）' },
                      { value: '树脂1.61', label: '树脂 1.61（超薄）' },
                      { value: '树脂1.67', label: '树脂 1.67（特薄）' },
                      { value: '树脂1.74', label: '树脂 1.74（最薄）' },
                      { value: 'PC镜片', label: 'PC 镜片（防冲击）' },
                      { value: '玻璃', label: '玻璃镜片' },
                    ]} placeholder="默认同左眼" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="订购截止日期" name="order_deadline">
                    <DatePicker style={{ width: '100%' }} disabledDate={(d) => d && d.isBefore(dayjs())} />
                  </Form.Item>
                </Col>
              </Row>
              <Row gutter={20}>
                <Col span={8}>
                  <Form.Item label="镜架型号" name="frame_model">
                    <Input placeholder="如 FR-A1001" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="镜架颜色" name="frame_color">
                    <Input placeholder="如 黑色/金色/透明" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item label="已下单时间" name="ordered_at">
                    <DatePicker showTime style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
            </div>
          )}

          {step === 3 && (
            <div className="form-section">
              <div className="form-section-title">
                <BellOutlined style={{ color: '#fa8c16' }} />
                取镜通知信息（运营主管处理时填写）
              </div>
              <Alert
                type="info"
                showIcon
                message="取镜通知通常在镜片到货后，由运营主管填写"
                description="此处可先留空，在订单进入复核中状态后，由运营主管在订单详情页补全。"
                style={{ marginBottom: 20 }}
              />
              <div style={{ color: '#8c8c8c', textAlign: 'center', padding: '40px 0' }}>
                <BellOutlined style={{ fontSize: 48, color: '#d9d9d9' }} />
                <p style={{ marginTop: 12 }}>取镜通知模块在订单办结环节填写</p>
              </div>
            </div>
          )}
        </Form>

        <Divider />

        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Button onClick={prevStep} disabled={step === 0}>
            上一步
          </Button>
          <Space>
            {step < steps.length - 1 ? (
              <Button type="primary" onClick={nextStep}>下一步</Button>
            ) : (
              <Button type="primary" onClick={handleSubmit} loading={loading}>
                <CheckCircleOutlined /> 创建配镜订单
              </Button>
            )}
          </Space>
        </div>
      </Card>
    </div>
  );
}
