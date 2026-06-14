import { useState, useEffect } from 'react';
import {
  Card,
  Descriptions,
  Tag,
  Button,
  Space,
  List,
  Timeline,
  Tabs,
  Divider,
  Modal,
  Form,
  Select,
  Input,
  message,
} from 'antd';
import {
  ArrowLeftOutlined,
  PaperClipOutlined,
  CheckOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import type { HarvestRecord, HarvestStatus, ProcessingLog, Attachment, AuditNote } from '@/types';
import { HarvestStatusMap, HarvestStatusColor } from '@/types';
import { getHarvestDetail, getHarvestLogs, getAuditNotes, acceptHarvest, passHarvest, rejectHarvest } from '@/api/harvest';
import { useUserStore } from '@/store/userStore';
import dayjs from 'dayjs';

const { TabPane } = Tabs;
const { Option } = Select;
const { TextArea } = Input;

const VerificationDetail = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { user } = useUserStore();
  const [detail, setDetail] = useState<HarvestRecord | null>(null);
  const [logs, setLogs] = useState<ProcessingLog[]>([]);
  const [auditNotes, setAuditNotes] = useState<AuditNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [returnForm] = Form.useForm();

  useEffect(() => {
    if (id) {
      loadDetail();
      loadLogs();
      loadAuditNotes();
    }
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await getHarvestDetail(Number(id));
      setDetail(data);
    } catch (error) {
      console.error('加载详情失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadLogs = async () => {
    try {
      const data = await getHarvestLogs(Number(id));
      setLogs(data);
    } catch (error) {
      console.error('加载处理记录失败:', error);
    }
  };

  const loadAuditNotes = async () => {
    try {
      const data = await getAuditNotes(Number(id));
      setAuditNotes(data);
    } catch (error) {
      console.error('加载审计备注失败:', error);
    }
  };

  const handleAccept = () => {
    Modal.confirm({
      title: '确认接单',
      content: '确定要接取这条采收记录吗？',
      onOk: async () => {
        try {
          await acceptHarvest(Number(id));
          message.success('接单成功');
          loadDetail();
          loadLogs();
        } catch (error) {
          console.error('接单失败:', error);
        }
      },
    });
  };

  const handlePass = () => {
    Modal.confirm({
      title: '确认验收通过',
      content: '确定验收通过这条采收记录吗？',
      onOk: async () => {
        try {
          await passHarvest(Number(id), [], '验收通过');
          message.success('验收通过');
          loadDetail();
          loadLogs();
        } catch (error) {
          console.error('验收通过失败:', error);
        }
      },
    });
  };

  const handleReturn = () => {
    setReturnModalVisible(true);
  };

  const handleReturnConfirm = async () => {
    try {
      const values = await returnForm.validateFields();
      await rejectHarvest(Number(id), values.exceptionType, values.reason, values.remark);
      message.success('已退回补正');
      setReturnModalVisible(false);
      returnForm.resetFields();
      loadDetail();
      loadLogs();
    } catch (error) {
      console.error('退回失败:', error);
    }
  };

  if (!detail) return null;

  const canAccept = user?.role === 'AGRONOMIST' && detail.status === 'PENDING';
  const canOperate = user?.role === 'AGRONOMIST' && detail.status === 'ACCEPTED';

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>
          返回列表
        </Button>
      </div>

      <Card
        title="采收记录核验"
        extra={
          <Space>
            {canAccept && (
              <Button type="primary" icon={<CheckOutlined />} onClick={handleAccept}>
                接单
              </Button>
            )}
            {canOperate && (
              <>
                <Button type="primary" icon={<CheckOutlined />} onClick={handlePass}>
                  验收通过
                </Button>
                <Button danger icon={<RollbackOutlined />} onClick={handleReturn}>
                  退回
                </Button>
              </>
            )}
          </Space>
        }
        loading={loading}
      >
        <Descriptions bordered column={2} style={{ marginBottom: 24 }}>
          <Descriptions.Item label="记录编号">{detail.recordNo}</Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={HarvestStatusColor[detail.status as HarvestStatus]}>
              {HarvestStatusMap[detail.status as HarvestStatus]}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="标题">{detail.title}</Descriptions.Item>
          <Descriptions.Item label="作物类型">{detail.cropType}</Descriptions.Item>
          <Descriptions.Item label="采收日期">{detail.harvestDate}</Descriptions.Item>
          <Descriptions.Item label="数量">
            {detail.quantity} {detail.unit}
          </Descriptions.Item>
          <Descriptions.Item label="田块位置">{detail.fieldLocation}</Descriptions.Item>
          <Descriptions.Item label="当前处理人">{detail.currentHandler}</Descriptions.Item>
          <Descriptions.Item label="创建人">{detail.createdBy}</Descriptions.Item>
          <Descriptions.Item label="版本号">{detail.version}</Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {detail.remark || '无'}
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {dayjs(detail.createdAt).format('YYYY-MM-DD HH:mm:ss')}
          </Descriptions.Item>
          <Descriptions.Item label="更新时间">
            {dayjs(detail.updatedAt).format('YYYY-MM-DD HH:mm:ss')}
          </Descriptions.Item>
        </Descriptions>

        <Divider />

        <Tabs defaultActiveKey="records">
          <TabPane tab="处理记录" key="records">
            <Timeline
              items={logs.map((record) => ({
                color: 'blue',
                children: (
                  <div>
                    <p style={{ fontWeight: 'bold', marginBottom: 4 }}>
                      {record.action}
                    </p>
                    <p style={{ color: '#666', marginBottom: 4 }}>
                      {record.operatorName}
                    </p>
                    {record.fromStatus && (
                      <p style={{ color: '#999', marginBottom: 4 }}>
                        状态：{record.fromStatus} → {record.toStatus}
                      </p>
                    )}
                    {record.remark && <p style={{ color: '#999' }}>备注：{record.remark}</p>}
                    <p style={{ color: '#999', fontSize: 12 }}>
                      {dayjs(record.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                    </p>
                  </div>
                ),
              }))}
            />
          </TabPane>
          <TabPane tab="审计备注" key="audit">
            {auditNotes.length > 0 ? (
              <List
                dataSource={auditNotes}
                renderItem={(item) => (
                  <List.Item key={item.id}>
                    <List.Item.Meta
                      title={
                        <Space>
                          <span>{item.authorName}</span>
                          <span style={{ color: '#999', fontSize: 12 }}>
                            {dayjs(item.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                          </span>
                        </Space>
                      }
                      description={item.note}
                    />
                  </List.Item>
                )}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                暂无审计备注
              </div>
            )}
          </TabPane>
        </Tabs>
      </Card>

      <Modal
        title="退回补正"
        open={returnModalVisible}
        onOk={handleReturnConfirm}
        onCancel={() => {
          setReturnModalVisible(false);
          returnForm.resetFields();
        }}
        okText="确认退回"
        cancelText="取消"
        width={500}
      >
        <Form form={returnForm} layout="vertical">
          <Form.Item
            label="异常类型"
            name="exceptionType"
            rules={[{ required: true, message: '请选择异常类型' }]}
          >
            <Select placeholder="请选择异常类型">
              <Option value="LACK_OF_MATERIAL">缺材料</Option>
              <Option value="OVERDUE">逾期</Option>
              <Option value="OTHER">其他</Option>
            </Select>
          </Form.Item>
          <Form.Item
            label="退回原因"
            name="reason"
            rules={[{ required: true, message: '请填写退回原因' }]}
          >
            <TextArea rows={4} placeholder="请详细说明退回原因" />
          </Form.Item>
          <Form.Item
            label="备注说明"
            name="remark"
          >
            <TextArea rows={3} placeholder="请填写备注说明" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default VerificationDetail;
