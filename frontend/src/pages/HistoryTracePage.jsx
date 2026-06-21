import React, { useState } from 'react';
import {
  Card, Form, Input, Button, Table, Tag, Alert, Space, Timeline, Empty,
  Statistic, Row, Col, Badge, Modal, Descriptions, Tooltip,
} from 'antd';
import {
  SearchOutlined, HistoryOutlined, ExclamationCircleOutlined,
  WarningOutlined, FileProtectOutlined, EyeOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { historyApi } from '../services/api.js';
import {
  OrderStatus, OrderStatusLabels, OrderStatusColors,
  ExceptionType, ExceptionTypeLabels,
  renderExamEvidenceTag, renderLensEvidenceTag, renderPickupEvidenceTag,
} from '../types/index.js';
import dayjs from 'dayjs';

export default function HistoryTracePage() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [excModal, setExcModal] = useState(null);

  const handleSearch = async () => {
    const values = await form.validateFields();
    const query = {
      order_no: values.order_no || undefined,
      patient_name: values.patient_name || undefined,
      patient_phone: values.patient_phone || undefined,
      patient_id_card: values.patient_id_card || undefined,
    };

    if (!query.order_no && !query.patient_name && !query.patient_phone && !query.patient_id_card) {
      return;
    }

    setLoading(true);
    try {
      const res = await historyApi.trace(query);
      if (res.success) setResult(res.data);
    } catch (e) {
    } finally {
      setLoading(false);
    }
  };

  const columns = [
    {
      title: '订单号',
      dataIndex: 'order_no',
      width: 180,
      render: (v, r) => (
        <a onClick={() => navigate(`/orders/${r.id}`)}>{v}</a>
      ),
    },
    { title: '患者姓名', dataIndex: 'patient_name', width: 100 },
    { title: '联系电话', dataIndex: 'patient_phone', width: 130 },
    {
      title: '身份证号',
      dataIndex: 'patient_id_card',
      width: 180,
      render: (v) => v || <span style={{ color: '#bfbfbf' }}>—</span>,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (v) => <Tag color={OrderStatusColors[v]}>{OrderStatusLabels[v]}</Tag>,
    },
    {
      title: '验光证据',
      dataIndex: 'exam_evidence_attachments',
      width: 100,
      render: (v) => { const t = renderExamEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    {
      title: '镜片证据',
      dataIndex: 'lens_order_evidence_attachments',
      width: 100,
      render: (v) => { const t = renderLensEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    {
      title: '取镜证据',
      dataIndex: 'pickup_evidence_attachments',
      width: 100,
      render: (v) => { const t = renderPickupEvidenceTag(v); return <Tag color={t.color}>{t.text}</Tag>; },
    },
    { title: '创建人', dataIndex: 'created_by_name', width: 90 },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 160,
      render: (v) => dayjs(v).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '版本',
      dataIndex: 'version',
      width: 70,
      render: (v) => `v${v}`,
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title"><HistoryOutlined style={{ marginRight: 8 }} />历史记录追溯</h2>
          <div style={{ color: '#8c8c8c', fontSize: 13, marginTop: 4 }}>
            查询历史配镜订单，检测重复补录/覆盖写入，查看异常拦截原因
          </div>
        </div>
      </div>

      <Card style={{ marginBottom: 20 }}>
        <Alert
          type="info"
          showIcon
          icon={<FileProtectOutlined />}
          message="重复补录拦截规则"
          description="同一患者（按身份证号优先，或按姓名+手机号组合）在未办结状态下只允许存在一条配镜订单。创建或导入新订单时系统会自动拦截，并给出已存在订单的详情，防止覆盖写入。"
          style={{ marginBottom: 20 }}
        />
        <Form form={form} layout="vertical" onFinish={handleSearch}>
          <Row gutter={20}>
            <Col span={6}>
              <Form.Item label="订单号" name="order_no">
                <Input prefix={<SearchOutlined />} placeholder="模糊搜索订单号" allowClear />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="患者姓名" name="patient_name">
                <Input placeholder="精确匹配姓名" allowClear />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="联系电话" name="patient_phone">
                <Input placeholder="精确匹配手机号" allowClear />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item label="身份证号" name="patient_id_card">
                <Tooltip title="优先按身份证号检测重复补录">
                  <Input placeholder="用于精准检测重复（推荐）" allowClear />
                </Tooltip>
              </Form.Item>
            </Col>
          </Row>
          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={() => { form.resetFields(); setResult(null); }}>重置</Button>
              <Button type="primary" icon={<SearchOutlined />} htmlType="submit" loading={loading}>
                追溯查询
              </Button>
            </Space>
          </div>
        </Form>
      </Card>

      {result && (
        <>
          {result.duplicate_block && result.duplicate_block.blocked && (
            <div className="duplicate-alert" style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#d46b08', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <WarningOutlined style={{ fontSize: 20 }} />
                    重复补录已拦截
                  </h3>
                  <p style={{ marginTop: 12, lineHeight: 1.8, fontSize: 14, color: '#595959' }}>
                    {result.duplicate_block.reason}
                  </p>
                  {result.duplicate_block.existing_order_no && (
                    <div style={{ marginTop: 8 }}>
                      <Button
                        type="primary"
                        size="small"
                        icon={<EyeOutlined />}
                        onClick={() => navigate(`/orders/${result.duplicate_block.existing_order_id}`)}
                      >
                        查看已有订单 {result.duplicate_block.existing_order_no}
                      </Button>
                    </div>
                  )}
                </div>
                <Badge count={result.exception_count || 0} style={{ backgroundColor: '#fa8c16' }} offset={[-10, 0]}>
                  <Space>
                    {result.conflict_exceptions?.length > 0 && (
                      <Button size="small" onClick={() => setExcModal(result)}>
                        <ExclamationCircleOutlined />
                        查看拦截记录
                      </Button>
                    )}
                  </Space>
                </Badge>
              </div>
            </div>
          )}

          {result.orders.length === 0 ? (
            <Empty description="未找到匹配的历史订单" />
          ) : (
            <Card
              title={
                <span>
                  查询结果：共找到 {result.orders.length} 条相关订单
                  {result.duplicate_block?.blocked && (
                    <Tag color="warning" style={{ marginLeft: 12 }}>
                      包含重复记录
                    </Tag>
                  )}
                </span>
              }
            >
              <Table
                dataSource={result.orders}
                columns={columns}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 20, showTotal: (t) => `共 ${t} 条` }}
                scroll={{ x: 1300 }}
              />
            </Card>
          )}

          <Modal
            title={<span><ExclamationCircleOutlined style={{ color: '#fa8c16' }} /> 历史异常拦截记录</span>}
            open={!!excModal}
            onCancel={() => setExcModal(null)}
            footer={<Button onClick={() => setExcModal(null)}>关闭</Button>}
            width={720}
          >
            {excModal && (
              <>
                <Alert
                  type="warning"
                  showIcon
                  message="重复补录/覆盖写入拦截说明"
                  description="下列为历史查询中，对同一患者的重复创建操作进行的拦截记录。每一条均为一次实际被阻止的写入尝试，可审计追溯。"
                  style={{ marginBottom: 20 }}
                />
                {excModal.conflict_exceptions?.length > 0 ? (
                  <Timeline
                    mode="left"
                    items={excModal.conflict_exceptions.map((exc) => ({
                      color: 'orange',
                      label: dayjs(exc.created_at).format('YYYY-MM-DD HH:mm:ss'),
                      children: (
                        <Card size="small" style={{ marginBottom: 8 }}>
                          <Descriptions column={2} size="small">
                            <Descriptions.Item label="异常类型" span={2}>
                              <Tag color="orange">{ExceptionTypeLabels[exc.exception_type] || exc.exception_type}</Tag>
                            </Descriptions.Item>
                            <Descriptions.Item label="异常ID" span={2}>
                              <code style={{ background: '#f5f5f5', padding: '2px 6px', borderRadius: 4 }}>{exc.id}</code>
                            </Descriptions.Item>
                            <Descriptions.Item label="拦截原因" span={2}>
                              <div style={{ lineHeight: 1.8 }}>{exc.reason}</div>
                            </Descriptions.Item>
                          </Descriptions>
                        </Card>
                      ),
                    }))}
                  />
                ) : (
                  <Empty description="暂无异常拦截记录" />
                )}
              </>
            )}
          </Modal>
        </>
      )}

      {!result && (
        <Card>
          <Empty
            image={<HistoryOutlined style={{ fontSize: 64, color: '#d9d9d9' }} />}
            description={
              <div>
                <p style={{ fontSize: 16, color: '#595959', marginBottom: 8 }}>输入查询条件开始追溯</p>
                <p style={{ fontSize: 13, color: '#8c8c8c' }}>
                  支持按订单号、患者姓名、手机号、身份证号查询；按身份证号查询可自动检测重复补录
                </p>
              </div>
            }
          >
          </Empty>

          <DividerPlain />

          <Row gutter={16}>
            <Col span={8}>
              <Card>
                <h4 style={{ margin: 0, color: '#8c8c8c', fontSize: 13 }}>演示样例1：重复补录</h4>
                <p style={{ marginTop: 8, fontSize: 13 }}>
                  查询身份证号 <code>110101199001011234</code>，
                  系统会返回已有的「赵小明」订单，并说明该患者在未办结前不允许重复创建。
                </p>
              </Card>
            </Col>
            <Col span={8}>
              <Card>
                <h4 style={{ margin: 0, color: '#8c8c8c', fontSize: 13 }}>演示样例2：按姓名追溯</h4>
                <p style={{ marginTop: 8, fontSize: 13 }}>
                  查询患者姓名 <code>孙小红</code>，
                  查看该患者的配镜订单及处理时间线。
                </p>
              </Card>
            </Col>
            <Col span={8}>
              <Card>
                <h4 style={{ margin: 0, color: '#8c8c8c', fontSize: 13 }}>演示样例3：按手机号追溯</h4>
                <p style={{ marginTop: 8, fontSize: 13 }}>
                  查询手机号 <code>13700137003</code>，
                  可查看到「周小华」的已办结订单详情。
                </p>
              </Card>
            </Col>
          </Row>
        </Card>
      )}
    </div>
  );
}

function DividerPlain() {
  return (
    <div style={{ height: 1, background: '#f0f0f0', margin: '24px 0' }} />
  );
}
