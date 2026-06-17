import { Card, Table, Tag, Button, Typography, Row, Col, Statistic, Space, Alert } from 'antd';
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import type { BatchArchiveResult } from '@/types';

const { Title, Text } = Typography;

const BatchResult = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const result = (location.state as { result?: BatchArchiveResult })?.result;

  if (!result) {
    return (
      <div>
        <div style={{ marginBottom: 16 }}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
            返回列表
          </Button>
        </div>
        <Alert
          message="未找到批量结果"
          description="请从列表页面进行批量归档操作后查看结果"
          type="warning"
          showIcon
        />
      </div>
    );
  }

  const columns = [
    {
      title: '单据号',
      dataIndex: 'formNo',
      key: 'formNo',
      render: (text?: string) => <span style={{ fontFamily: 'monospace' }}>{text || '-'}</span>,
    },
    {
      title: '处理结果',
      dataIndex: 'success',
      key: 'success',
      render: (success: boolean) =>
        success ? (
          <Tag icon={<CheckCircleOutlined />} color="success">
            成功
          </Tag>
        ) : (
          <Tag icon={<CloseCircleOutlined />} color="error">
            失败
          </Tag>
        ),
    },
    {
      title: '备注',
      dataIndex: 'message',
      key: 'message',
      render: (text?: string) => text || '-',
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/')}>
          返回列表
        </Button>
      </div>

      <Card
        title={
          <Space>
            <FileTextOutlined />
            <Title level={4} style={{ margin: 0 }}>
              批量归档结果
            </Title>
          </Space>
        }
      >
        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          <Col span={8}>
            <Card size="small" style={{ textAlign: 'center' }}>
              <Statistic
                title="处理总数"
                value={result.total}
                valueStyle={{ color: '#1890ff' }}
              />
            </Card>
          </Col>
          <Col span={8}>
            <Card size="small" style={{ textAlign: 'center' }}>
              <Statistic
                title="成功数"
                value={result.success}
                valueStyle={{ color: '#52c41a' }}
                prefix={<CheckCircleOutlined />}
              />
            </Card>
          </Col>
          <Col span={8}>
            <Card size="small" style={{ textAlign: 'center' }}>
              <Statistic
                title="失败数"
                value={result.failed}
                valueStyle={{ color: '#ff4d4f' }}
                prefix={<CloseCircleOutlined />}
              />
            </Card>
          </Col>
        </Row>

        <Title level={5} style={{ marginBottom: 16 }}>
          详细结果
        </Title>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={result.items}
          pagination={false}
          size="middle"
        />

        <div style={{ marginTop: 24, textAlign: 'center' }}>
          <Space>
            <Button onClick={() => navigate('/')}>返回列表</Button>
            <Button type="primary" onClick={() => navigate('/')}>
              继续操作
            </Button>
          </Space>
        </div>
      </Card>
    </div>
  );
};

export default BatchResult;
