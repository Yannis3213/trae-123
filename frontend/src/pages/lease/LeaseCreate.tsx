import { useState, useEffect } from 'react';
import {
  Card,
  Form,
  Input,
  InputNumber,
  DatePicker,
  Button,
  Select,
  Space,
  Row,
  Col,
  Steps,
  message,
  Upload,
  Divider,
  Alert,
  Tag,
} from 'antd';
import { ArrowLeftOutlined, UploadOutlined, SaveOutlined, PaperClipOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { createLease } from '@/api/lease';
import { getRoomList } from '@/api/room';
import { useAuthStore } from '@/store/authStore';
import { Room, UserRole } from '@/types';

const { Step } = Steps;
const { Option } = Select;

const ALLOWED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const LeaseCreate = () => {
  const navigate = useNavigate();
  const { userInfo } = useAuthStore();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [availableRooms, setAvailableRooms] = useState<Room[]>([]);
  const [fileList, setFileList] = useState<any[]>([]);

  const role = userInfo?.role;
  useEffect(() => {
    if (role !== UserRole.RENTAL_CLERK && role !== UserRole.ADMIN) {
      message.error('仅租务专员或管理员可创建租约申请');
      setTimeout(() => navigate('/lease-applications'), 1500);
    }
  }, [role, navigate]);

  useEffect(() => {
    (async () => {
      try {
        const res = await getRoomList();
        setRooms(res.data || []);
        setAvailableRooms((res.data || []).filter((r) => r.status === '空房'));
      } catch (e) {}
    })();
  }, []);

  const selectedRoomNo = Form.useWatch('roomNo', form);
  const leaseMonths = Form.useWatch('leaseMonths', form);
  const startDate = Form.useWatch('startDate', form);

  useEffect(() => {
    const room = rooms.find((r) => r.roomNo === selectedRoomNo);
    if (room) {
      form.setFieldsValue({
        roomType: room.roomType,
        monthlyRent: room.monthlyRent
      });
    }
  }, [selectedRoomNo, rooms, form]);

  useEffect(() => {
    if (startDate && leaseMonths) {
      const end = dayjs(startDate).add(leaseMonths, 'month').subtract(1, 'day');
      form.setFieldsValue({ endDate: end.format('YYYY-MM-DD') });
    }
  }, [startDate, leaseMonths, form]);

  const handleBeforeUpload = (file: File) => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      message.error(`不支持的文件类型: ${file.type}`);
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_FILE_SIZE) {
      message.error(`文件大小不能超过20MB: ${file.name}`);
      return Upload.LIST_IGNORE;
    }
    return false;
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setLoading(true);

      const attachments = fileList
        .filter((f) => f.originFileObj)
        .map((f) => ({
          fileName: f.name,
          fileType: f.type || f.originFileObj?.type || 'application/octet-stream',
          fileSize: f.size || f.originFileObj?.size || 0,
        }));

      const payload = {
        tenantName: values.tenantName,
        idCardNo: values.idCardNo,
        phone: values.phone,
        roomNo: values.roomNo,
        roomType: values.roomType,
        monthlyRent: values.monthlyRent,
        leaseMonths: values.leaseMonths,
        startDate: values.startDate.format('YYYY-MM-DD'),
        endDate: values.endDate,
        remark: values.remark,
        attachments: attachments.length > 0 ? attachments : undefined,
      };
      const res = await createLease(payload);
      message.success('租约申请创建成功，已进入【待审核】状态');
      navigate(`/lease-applications/${res.data.id}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/lease-applications')}>
          返回列表
        </Button>
      </Space>

      <Card title="新建租约申请（登记阶段）">
        <Steps
          size="small"
          current={0}
          style={{ marginBottom: 24 }}
          items={[
            { title: '租务专员建单', status: 'process' },
            { title: '维修协调员推进' },
            { title: '门店经理复核归档' }
          ]}
        />
        <Alert
          showIcon
          type="info"
          message="建单后自动进入【待审核】状态、【租客签约】阶段"
          description="租务专员负责入口数据（租客签约信息），维修协调员负责房态确认过程核对，门店经理负责入住交接最终证据与复核。"
          style={{ marginBottom: 24 }}
        />
        <Form form={form} layout="vertical" style={{ maxWidth: 1000 }}>
          <Divider orientation="left">租客签约信息（入口数据）</Divider>
          <Row gutter={24}>
            <Col span={8}>
              <Form.Item label="租客姓名" name="tenantName" rules={[{ required: true, message: '请输入租客姓名' }]}>
                <Input placeholder="请输入租客姓名" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                label="身份证号"
                name="idCardNo"
                rules={[
                  { required: true, message: '请输入身份证号' },
                  { len: 18, message: '身份证号为18位' }
                ]}
              >
                <Input placeholder="18位身份证号" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                label="手机号"
                name="phone"
                rules={[
                  { required: true, message: '请输入手机号' },
                  { pattern: /^1[3-9]\d{9}$/, message: '请输入正确手机号' }
                ]}
              >
                <Input placeholder="11位手机号" />
              </Form.Item>
            </Col>
          </Row>
          <Divider orientation="left">房屋与租约信息</Divider>
          <Row gutter={24}>
            <Col span={8}>
              <Form.Item label="选择房间（仅空房可选）" name="roomNo" rules={[{ required: true, message: '请选择房间' }]}>
                <Select placeholder="请选择房号" showSearch>
                  {availableRooms.map((r) => (
                    <Option key={r.id} value={r.roomNo}>
                      {r.roomNo}（{r.building}/{r.floor}，{r.roomType}，¥{r.monthlyRent}/月）
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="户型" name="roomType" rules={[{ required: true, message: '请输入户型' }]}>
                <Input placeholder="如：一居室" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="月租金(元)" name="monthlyRent" rules={[{ required: true, message: '请输入月租金' }]}>
                <InputNumber style={{ width: '100%' }} min={0} placeholder="月租金" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="租期(月)" name="leaseMonths" rules={[{ required: true, message: '请输入租期' }]}>
                <InputNumber style={{ width: '100%' }} min={1} max={120} placeholder="租期（月）" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="起租日" name="startDate" rules={[{ required: true, message: '请选择起租日' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="到期日（自动计算）" name="endDate" rules={[{ required: true, message: '请确认到期日' }]}>
                <Input placeholder="起租日+租期自动计算" />
              </Form.Item>
            </Col>
          </Row>
          <Divider orientation="left">
            <Space>
              <PaperClipOutlined />
              附件与备注
            </Space>
          </Divider>
          <Row gutter={24}>
            <Col span={12}>
              <Form.Item
                label={
                  <Space>
                    附件上传
                    <Tag color="blue">{fileList.length} 个文件</Tag>
                  </Space>
                }
              >
                <Upload
                  listType="text"
                  beforeUpload={handleBeforeUpload}
                  multiple
                  maxCount={10}
                  fileList={fileList}
                  onChange={({ fileList: newFileList }) => setFileList(newFileList)}
                  onRemove={(file) => {
                    const index = fileList.indexOf(file);
                    const newFileList = fileList.slice();
                    newFileList.splice(index, 1);
                    setFileList(newFileList);
                  }}
                >
                  <Button icon={<UploadOutlined />}>选择附件（最多10个，单个不超过20MB）</Button>
                </Upload>
                <div style={{ marginTop: 8, color: '#888', fontSize: 12 }}>
                  支持 PDF、Word、Excel、图片、文本文件
                </div>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="备注" name="remark">
                <Input.TextArea rows={4} placeholder="备注说明" />
              </Form.Item>
            </Col>
          </Row>
          <Divider />
          <Form.Item>
            <Space>
              <Button type="primary" icon={<SaveOutlined />} size="large" loading={loading} onClick={handleSubmit}>
                提交租约申请（待审核）
              </Button>
              <Button size="large" onClick={() => navigate('/lease-applications')}>
                取消
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default LeaseCreate;
