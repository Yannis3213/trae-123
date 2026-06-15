'use client';

import React, { useState, useEffect } from 'react';
import { Card, List, Tag, Space, Typography, Button } from 'antd';
import { ClockCircleOutlined, WarningOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { WarningQueueResponse, WarningStatus, WARNING_STATUS_COLORS } from '@/lib/types';
import { warningApi } from '@/lib/api';
import dayjs from 'dayjs';
import { useRouter } from 'next/navigation';

const { Text, Title } = Typography;

export default function WarningQueuePanel({ refreshKey = 0 }: { refreshKey?: number }) {
  const [data, setData] = useState<WarningQueueResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const loadData = async () => {
    setLoading(true);
    try {
      const response = await warningApi.get();
      setData(response.data);
    } catch (error) {
      console.error('Failed to load warning queue', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshKey]);

  const renderWarningList = (
    items: any[],
    type: WarningStatus,
    icon: React.ReactNode,
    title: string,
    color: string
  ) => (
    <Card
      size="small"
      title={
        <Space>
          {icon}
          <Text style={{ color }} strong>
            {title} ({items.length})
          </Text>
        </Space>
      }
      style={{ borderTop: `3px solid ${color}` }}
    >
      {items.length === 0 ? (
        <Text type="secondary" style={{ display: 'block', textAlign: 'center', padding: 16 }}>
          暂无数据
        </Text>
      ) : (
        <List
          size="small"
          dataSource={items}
          renderItem={(item) => (
            <List.Item
              actions={[
                <Button
                  type="link"
                  size="small"
                  onClick={() => router.push(`/contracts/${item.id}`)}
                >
                  查看
                </Button>,
              ]}
            >
              <List.Item.Meta
                title={
                  <Space>
                    <Text strong>{item.contract_no}</Text>
                    <Tag color={color}>{item.status_name}</Tag>
                  </Space>
                }
                description={
                  <div>
                    <div style={{ fontSize: 12, color: '#333' }}>{item.contract_name}</div>
                    <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
                      <Space split={<Text type="secondary">|</Text>}>
                        <span>阶段：{item.current_stage_name}</span>
                        <span>
                          截止：{dayjs(item.deadline).format('YYYY-MM-DD HH:mm')}
                        </span>
                        <span>
                          {item.days_left >= 0
                            ? `剩余 ${item.days_left} 天`
                            : `已逾期 ${Math.abs(item.days_left)} 天`}
                        </span>
                      </Space>
                    </div>
                    <div style={{ fontSize: 12, color: '#888', marginTop: 2 }}>
                      责任人：{item.responsible_person}
                    </div>
                  </div>
                }
              />
            </List.Item>
          )}
        />
      )}
    </Card>
  );

  if (!data) {
    return null;
  }

  return (
    <div style={{ marginBottom: 24 }}>
      <Title level={5} style={{ marginBottom: 16 }}>
        到期预警队列
        <Button type="link" size="small" onClick={loadData}>
          刷新
        </Button>
      </Title>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
        {renderWarningList(
          data.normal,
          WarningStatus.NORMAL,
          <CheckCircleOutlined style={{ color: '#52c41a' }} />,
          '正常',
          '#52c41a'
        )}
        {renderWarningList(
          data.approaching,
          WarningStatus.APPROACHING,
          <ClockCircleOutlined style={{ color: '#fa8c16' }} />,
          '临期',
          '#fa8c16'
        )}
        {renderWarningList(
          data.overdue,
          WarningStatus.OVERDUE,
          <WarningOutlined style={{ color: '#ff4d4f' }} />,
          '逾期',
          '#ff4d4f'
        )}
      </div>
    </div>
  );
}
