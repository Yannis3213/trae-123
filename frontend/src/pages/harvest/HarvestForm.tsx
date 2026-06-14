import { useState, useEffect } from 'react';
import {
  Card,
  Form,
  Input,
  InputNumber,
  DatePicker,
  Select,
  Button,
  Space,
  Upload,
  message,
  Row,
  Col,
} from 'antd';
import { ArrowLeftOutlined, UploadOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import type { UploadProps } from 'antd';
import { getHarvestDetail, createHarvest, updateHarvest } from '@/api/harvest';
import dayjs from 'dayjs';

const { TextArea } = Input;
const { Option } = Select;

const HarvestForm = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [fileList, setFileList] = useState<any[]>([]);
  const isEdit = !!id;

  useEffect(() => {
    if (isEdit) {
      loadDetail();
    }
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const record = await getHarvestDetail(Number(id));
      if (record) {
        form.setFieldsValue({
          ...record,
          harvestDate: dayjs(record.harvestDate),
        });
      }
    } catch (error) {
      console.error('加载详情失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const uploadProps: UploadProps = {
    fileList,
    onChange: ({ fileList: newFileList }) => setFileList(newFileList),
    beforeUpload: () => {
      return false;
    },
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setLoading(true);

      const formData = {
        ...values,
        harvestDate: values.harvestDate?.format('YYYY-MM-DD'),
      };

      if (isEdit) {
        await updateHarvest(Number(id), { ...formData, version: 1 });
        message.success('保存成功');
      } else {
        await createHarvest(formData);
        message.success('创建成功');
      }
      navigate('/harvest');
    } catch (error) {
      console.error('提交失败:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
          返回
        </Button>
      </div>

      <Card title={isEdit ? '编辑采收记录' : '新增采收记录'} loading={loading}>
        <Form
          form={form}
          layout="vertical"
          initialValues={{ unit: '公斤' }}
        >
          <Row gutter={24}>
            <Col span={12}>
              <Form.Item
                label="标题"
                name="title"
                rules={[{ required: true, message: '请输入标题' }]}
              >
                <Input placeholder="请输入标题" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="作物类型"
                name="cropType"
                rules={[{ required: true, message: '请输入作物类型' }]}
              >
                <Input placeholder="请输入作物类型" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={24}>
            <Col span={12}>
              <Form.Item
                label="采收日期"
                name="harvestDate"
                rules={[{ required: true, message: '请选择采收日期' }]}
              >
                <DatePicker style={{ width: '100%' }} placeholder="请选择采收日期" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="田块位置"
                name="fieldLocation"
                rules={[{ required: true, message: '请输入田块位置' }]}
              >
                <Input placeholder="请输入田块位置" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={24}>
            <Col span={12}>
              <Form.Item
                label="数量"
                name="quantity"
                rules={[{ required: true, message: '请输入数量' }]}
              >
                <InputNumber
                  min={0}
                  style={{ width: '100%' }}
                  placeholder="请输入数量"
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="单位"
                name="unit"
                rules={[{ required: true, message: '请选择单位' }]}
              >
                <Select placeholder="请选择单位">
                  <Option value="公斤">公斤</Option>
                  <Option value="吨">吨</Option>
                  <Option value="斤">斤</Option>
                  <Option value="袋">袋</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={24}>
            <Col span={12}>
              <Form.Item
                label="当前处理人"
                name="currentHandler"
                rules={[{ required: true, message: '请输入当前处理人' }]}
              >
                <Input placeholder="请输入当前处理人姓名" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="备注" name="remark">
            <TextArea rows={4} placeholder="请输入备注信息" />
          </Form.Item>

          <Form.Item label="附件上传" name="attachments">
            <Upload {...uploadProps} multiple>
              <Button icon={<UploadOutlined />}>点击上传</Button>
            </Upload>
            <p style={{ color: '#999', fontSize: 12, marginTop: 8 }}>
              支持上传图片、PDF等文件，支持多文件上传
            </p>
          </Form.Item>

          <Form.Item>
            <Space>
              <Button type="primary" loading={loading} onClick={handleSubmit}>
                提交
              </Button>
              <Button onClick={() => navigate(-1)}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default HarvestForm;
