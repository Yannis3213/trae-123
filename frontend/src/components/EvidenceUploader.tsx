import { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Upload,
  Select,
  Modal,
  Form,
  message,
  Space,
  Tag,
  Checkbox,
  Tooltip,
  Input,
  InputNumber,
} from 'antd';
import {
  UploadOutlined,
  DeleteOutlined,
  EyeOutlined,
  DownloadOutlined,
} from '@ant-design/icons';
import type { UploadProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Attachment, AttachmentCategoryEnum } from '@/types';
import { AttachmentCategoryLabelMap } from '@/types';
import { getAttachments, addAttachment, deleteAttachment } from '@/api/harvest';
import { useUserStore } from '@/store/userStore';
import dayjs from 'dayjs';

const { Option } = Select;

interface EvidenceUploaderProps {
  recordId: number;
  readonly?: boolean;
  showSelect?: boolean;
  selectedIds?: number[];
  onSelectedChange?: (ids: number[]) => void;
  onRefresh?: () => void;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const EvidenceUploader: React.FC<EvidenceUploaderProps> = ({
  recordId,
  readonly = false,
  showSelect = false,
  selectedIds = [],
  onSelectedChange,
  onRefresh,
}) => {
  const { user } = useUserStore();
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [addForm] = Form.useForm();
  const [tempFile, setTempFile] = useState<any>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>(selectedIds);

  useEffect(() => {
    if (recordId) {
      loadAttachments();
    }
  }, [recordId]);

  useEffect(() => {
    setSelectedRowKeys(selectedIds);
  }, [selectedIds]);

  const loadAttachments = async () => {
    setLoading(true);
    try {
      const data = await getAttachments(recordId);
      setAttachments(data || []);
    } catch (error) {
      console.error('加载附件列表失败:', error);
      setAttachments([]);
    } finally {
      setLoading(false);
    }
  };

  const handleAddModalOpen = () => {
    setTempFile(null);
    addForm.resetFields();
    addForm.setFieldsValue({ category: 'EVIDENCE' });
    setAddModalVisible(true);
  };

  const uploadProps: UploadProps = {
    maxCount: 1,
    beforeUpload: (file) => {
      setTempFile(file);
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

  const handleAddConfirm = async () => {
    try {
      const values = await addForm.validateFields();
      if (!tempFile && !values.fileUrl) {
        message.warning('请上传文件或填写文件URL');
        return;
      }

      const mockFileUrl = values.fileUrl || `https://example.com/files/${Date.now()}-${values.fileName}`;
      const fileSize = values.fileSize || tempFile?.size || 1024 * 1024;
      const fileType = values.fileType || tempFile?.type || 'application/octet-stream';

      await addAttachment(recordId, {
        fileName: values.fileName,
        fileType,
        fileSize,
        fileUrl: mockFileUrl,
        category: values.category,
      });

      message.success('附件上传成功');
      setAddModalVisible(false);
      addForm.resetFields();
      setTempFile(null);
      loadAttachments();
      onRefresh?.();
    } catch (error) {
      console.error('上传附件失败:', error);
    }
  };

  const handleDelete = (attachment: Attachment) => {
    Modal.confirm({
      title: '确认删除',
      content: `确定要删除附件「${attachment.fileName}」吗？`,
      onOk: async () => {
        try {
          await deleteAttachment(recordId, attachment.id);
          message.success('删除成功');
          loadAttachments();
          onRefresh?.();
          if (showSelect && selectedRowKeys.includes(attachment.id)) {
            const newKeys = selectedRowKeys.filter((key) => key !== attachment.id);
            setSelectedRowKeys(newKeys);
            onSelectedChange?.(newKeys.map(Number));
          }
        } catch (error) {
          console.error('删除附件失败:', error);
        }
      },
    });
  };

  const handleSelectChange = (keys: React.Key[]) => {
    setSelectedRowKeys(keys);
    onSelectedChange?.(keys.map(Number));
  };

  const columns: ColumnsType<Attachment> = [
    {
      title: '文件名',
      dataIndex: 'fileName',
      key: 'fileName',
      render: (val, record) => (
        <Space>
          <span>{val}</span>
          <Tooltip title="预览">
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => window.open(record.fileUrl, '_blank')}
            />
          </Tooltip>
          <Tooltip title="下载">
            <Button
              type="link"
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => window.open(record.fileUrl, '_blank')}
            />
          </Tooltip>
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'category',
      key: 'category',
      width: 100,
      render: (val: AttachmentCategoryEnum) => (
        <Tag color={val === 'EVIDENCE' ? 'blue' : val === 'RECEIPT' ? 'green' : 'default'}>
          {AttachmentCategoryLabelMap[val]}
        </Tag>
      ),
    },
    {
      title: '大小',
      dataIndex: 'fileSize',
      key: 'fileSize',
      width: 100,
      render: (val) => formatFileSize(val),
    },
    {
      title: '上传人',
      dataIndex: 'uploadedBy',
      key: 'uploadedBy',
      width: 100,
    },
    {
      title: '上传时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 160,
      render: (val) => dayjs(val).format('YYYY-MM-DD HH:mm:ss'),
    },
  ];

  if (!readonly) {
    columns.push({
      title: '操作',
      key: 'action',
      width: 80,
      fixed: 'right',
      render: (_, record) => (
        <Button
          type="link"
          size="small"
          danger
          icon={<DeleteOutlined />}
          onClick={() => handleDelete(record)}
        />
      ),
    });
  }

  const rowSelection = showSelect
    ? {
        selectedRowKeys,
        onChange: handleSelectChange,
        getCheckboxProps: (record: Attachment) => ({
          disabled: readonly,
        }),
      }
    : undefined;

  return (
    <div>
      {!readonly && (
        <div style={{ marginBottom: 16 }}>
          <Button type="primary" icon={<UploadOutlined />} onClick={handleAddModalOpen}>
            新增附件
          </Button>
          {showSelect && (
            <span style={{ marginLeft: 16, color: '#666' }}>
              已选择 {selectedRowKeys.length} 个证据附件
            </span>
          )}
        </div>
      )}

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={attachments}
        rowSelection={rowSelection}
        pagination={{
          pageSize: 10,
          showSizeChanger: true,
          showTotal: (total) => `共 ${total} 个附件`,
        }}
        locale={{ emptyText: '暂无附件' }}
      />

      <Modal
        title="新增附件"
        open={addModalVisible}
        onOk={handleAddConfirm}
        onCancel={() => {
          setAddModalVisible(false);
          addForm.resetFields();
          setTempFile(null);
        }}
        okText="确认上传"
        cancelText="取消"
        width={520}
      >
        <Form form={addForm} layout="vertical">
          <Form.Item label="上传文件" required>
            <Upload {...uploadProps}>
              <Button icon={<UploadOutlined />}>选择文件</Button>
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

export default EvidenceUploader;
