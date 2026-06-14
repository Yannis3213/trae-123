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
  Divider,
  Tag,
  Tooltip,
  List,
  Modal,
} from 'antd';
import {
  ArrowLeftOutlined,
  UploadOutlined,
  DeleteOutlined,
  EyeOutlined,
  DownloadOutlined,
  PlusOutlined,
  PaperClipOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import type { UploadProps, UploadFile } from 'antd';
import type { Attachment, AttachmentCategoryEnum } from '@/types';
import { AttachmentCategoryLabelMap } from '@/types';
import {
  getHarvestDetail,
  createHarvest,
  updateHarvest,
  getAttachments,
  addAttachment,
  deleteAttachment,
} from '@/api/harvest';
import dayjs from 'dayjs';

const { TextArea } = Input;
const { Option } = Select;

interface TempAttachment {
  uid: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  category: AttachmentCategoryEnum;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const HarvestForm = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savedRecordId, setSavedRecordId] = useState<number | null>(null);
  const [existingAttachments, setExistingAttachments] = useState<Attachment[]>([]);
  const [tempAttachments, setTempAttachments] = useState<TempAttachment[]>([]);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [addForm] = Form.useForm();
  const [tempFile, setTempFile] = useState<UploadFile | null>(null);
  const [currentVersion, setCurrentVersion] = useState<number>(1);

  const isEdit = !!id;

  useEffect(() => {
    if (isEdit) {
      loadDetail();
    }
  }, [id]);

  useEffect(() => {
    if (savedRecordId || (isEdit && id)) {
      loadExistingAttachments();
    }
  }, [savedRecordId, id, isEdit]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const record = await getHarvestDetail(Number(id));
      if (record) {
        form.setFieldsValue({
          ...record,
          harvestDate: dayjs(record.harvestDate),
        });
        setSavedRecordId(Number(id));
        setCurrentVersion(record.version || 1);
      }
    } catch (error) {
      console.error('加载详情失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadExistingAttachments = async () => {
    try {
      const recordId = savedRecordId || Number(id);
      if (recordId) {
        const data = await getAttachments(recordId);
        setExistingAttachments(data || []);
      }
    } catch (error) {
      console.error('加载附件失败:', error);
    }
  };

  const uploadProps: UploadProps = {
    maxCount: 1,
    beforeUpload: (file) => {
      setTempFile(file as UploadFile);
      addForm.setFieldsValue({
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSize: file.size,
      });
      return false;
    },
    onRemove: () => {
      setTempFile(null);
    },
  };

  const handleAddModalOpen = () => {
    setTempFile(null);
    addForm.resetFields();
    addForm.setFieldsValue({ category: 'EVIDENCE' });
    setAddModalVisible(true);
  };

  const handleAddTempConfirm = async () => {
    try {
      const values = await addForm.validateFields();
      const mockFileUrl = values.fileUrl || `https://example.com/files/${Date.now()}-${values.fileName}`;
      const fileSize = values.fileSize || tempFile?.size || 1024 * 1024;
      const fileType = values.fileType || tempFile?.type || 'application/octet-stream';

      if (savedRecordId || (isEdit && id)) {
        const recordId = savedRecordId || Number(id);
        try {
          await addAttachment(recordId, {
            fileName: values.fileName,
            fileType,
            fileSize,
            fileUrl: mockFileUrl,
            category: values.category,
          });
          message.success('附件添加成功');
          setAddModalVisible(false);
          addForm.resetFields();
          setTempFile(null);
          loadExistingAttachments();
          return;
        } catch (error) {
          console.error('调用API添加附件失败，转为临时附件:', error);
        }
      }

      const newTemp: TempAttachment = {
        uid: `temp-${Date.now()}`,
        fileName: values.fileName,
        fileType,
        fileSize,
        fileUrl: mockFileUrl,
        category: values.category,
      };
      setTempAttachments((prev) => [...prev, newTemp]);
      message.success('附件已添加（提交记录后保存）');
      setAddModalVisible(false);
      addForm.resetFields();
      setTempFile(null);
    } catch (error) {
      console.error('添加附件失败:', error);
    }
  };

  const handleRemoveTemp = (uid: string) => {
    setTempAttachments((prev) => prev.filter((item) => item.uid !== uid));
  };

  const handleDeleteExisting = (attachment: Attachment) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除附件「${attachment.fileName}」吗？`,
      onOk: async () => {
        try {
          await deleteAttachment(savedRecordId || Number(id), attachment.id);
          message.success('删除成功');
          loadExistingAttachments();
        } catch (error) {
          console.error('删除附件失败:', error);
        }
      },
    });
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const formData = {
        ...values,
        harvestDate: values.harvestDate?.format('YYYY-MM-DD'),
      };

      let recordId = savedRecordId;

      if (isEdit) {
        await updateHarvest(Number(id), { ...formData, version: currentVersion });
        message.success('保存成功');
        recordId = Number(id);
      } else {
        const created = await createHarvest(formData);
        message.success('创建成功');
        recordId = created.id;
        setSavedRecordId(recordId);
      }

      if (tempAttachments.length > 0 && recordId) {
        try {
          for (const temp of tempAttachments) {
            await addAttachment(recordId, {
              fileName: temp.fileName,
              fileType: temp.fileType,
              fileSize: temp.fileSize,
              fileUrl: temp.fileUrl,
              category: temp.category,
            });
          }
          message.success(`附加保存 ${tempAttachments.length} 个附件`);
          setTempAttachments([]);
          loadExistingAttachments();
        } catch (error) {
          console.error('保存临时附件失败:', error);
        }
      }

      setTimeout(() => {
        navigate('/harvest');
      }, 500);
    } catch (error) {
      console.error('提交失败:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const renderAttachmentItem = (
    item: TempAttachment | Attachment,
    isExisting: boolean = false
  ) => {
    const attachment = item as any;
    const id = isExisting ? attachment.id : attachment.uid;
    return (
      <List.Item
        key={id}
        style={{ padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}
        extra={
          !isExisting ? (
            <Button
              type="link"
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => handleRemoveTemp(attachment.uid)}
            >
              移除
            </Button>
          ) : (
            <Button
              type="link"
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => handleDeleteExisting(attachment as Attachment)}
            >
              删除
            </Button>
          )
        }
      >
        <List.Item.Meta
          title={
            <Space>
              <PaperClipOutlined />
              <span>{attachment.fileName}</span>
              <Tooltip title="预览">
                <Button
                  type="link"
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => window.open(attachment.fileUrl, '_blank')}
                />
              </Tooltip>
              <Tooltip title="下载">
                <Button
                  type="link"
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={() => window.open(attachment.fileUrl, '_blank')}
                />
              </Tooltip>
            </Space>
          }
          description={
            <Space>
              <Tag
                color={
                  attachment.category === 'EVIDENCE'
                    ? 'blue'
                    : attachment.category === 'RECEIPT'
                    ? 'green'
                    : 'default'
                }
              >
                {AttachmentCategoryLabelMap[attachment.category]}
              </Tag>
              <span style={{ color: '#999' }}>{formatFileSize(attachment.fileSize)}</span>
              {isExisting && (
                <span style={{ color: '#999' }}>
                  上传人：{(attachment as Attachment).uploadedBy || '-'}
                </span>
              )}
            </Space>
          }
        />
      </List.Item>
    );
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

          <Divider orientation="left">
            <Space>
              <PaperClipOutlined />
              附件管理
              {tempAttachments.length > 0 && (
                <Tag color="orange">待提交 {tempAttachments.length}</Tag>
              )}
            </Space>
          </Divider>

          <Form.Item label="附件列表">
            <div style={{ marginBottom: 12 }}>
              <Button
                type="dashed"
                icon={<PlusOutlined />}
                onClick={handleAddModalOpen}
                block
              >
                新增附件
              </Button>
            </div>

            {existingAttachments.length === 0 && tempAttachments.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: 40,
                  color: '#999',
                  border: '1px dashed #d9d9d9',
                  borderRadius: 4,
                }}
              >
                暂无附件，点击上方按钮添加
              </div>
            ) : (
              <List
                style={{ border: '1px solid #f0f0f0', borderRadius: 4 }}
                dataSource={[...tempAttachments, ...existingAttachments]}
                renderItem={(item) =>
                  renderAttachmentItem(item, 'id' in item && typeof item.id === 'number')
                }
              />
            )}
          </Form.Item>

          <Form.Item>
            <Space>
              <Button type="primary" loading={submitting} onClick={handleSubmit}>
                提交
              </Button>
              <Button onClick={() => navigate(-1)}>取消</Button>
            </Space>
          </Form.Item>
        </Form>
      </Card>

      <Modal
        title="新增附件"
        open={addModalVisible}
        onOk={handleAddTempConfirm}
        onCancel={() => {
          setAddModalVisible(false);
          addForm.resetFields();
          setTempFile(null);
        }}
        okText="确认添加"
        cancelText="取消"
        width={520}
      >
        <Form form={addForm} layout="vertical">
          <Form.Item label="上传文件">
            <Upload {...uploadProps}>
              <Button icon={<UploadOutlined />}>选择文件（可选）</Button>
            </Upload>
          </Form.Item>
          <Form.Item
            label="文件名"
            name="fileName"
            rules={[{ required: true, message: '请输入文件名' }]}
          >
            <Input placeholder="请输入文件名" />
          </Form.Item>
          <Form.Item
            label="附件分类"
            name="category"
            rules={[{ required: true, message: '请选择附件分类' }]}
          >
            <Select placeholder="请选择附件分类">
              <Option value="EVIDENCE">证据附件</Option>
              <Option value="RECEIPT">收据凭证</Option>
              <Option value="OTHER">其他</Option>
            </Select>
          </Form.Item>
          <Form.Item label="文件URL（模拟）" name="fileUrl">
            <Input placeholder="留空则自动生成模拟URL" />
          </Form.Item>
          <Form.Item name="fileType" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="fileSize" hidden>
            <InputNumber />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default HarvestForm;
