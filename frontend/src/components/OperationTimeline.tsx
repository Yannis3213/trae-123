import React from 'react';
import { Timeline, Card, Tag, Descriptions } from 'antd';
import {
  FileTextOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SwapOutlined,
  ArrowUpOutlined,
  ReloadOutlined,
  ExclamationCircleOutlined,
  PaperClipOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { OperationLog, UserRole } from '@/types';
import { getRoleName } from '@/store/user';
import StatusTag from '@/components/StatusTag';

const getOperationIcon = (action: string): React.ReactNode => {
  const lower = action.toLowerCase();
  if (lower.includes('reject') || lower.includes('退回')) {
    return <CloseCircleOutlined style={{ color: '#ff4d4f' }} />;
  }
  if (lower.includes('confirm') || lower.includes('pass') || lower.includes('确认') || lower.includes('通过')) {
    return <CheckCircleOutlined style={{ color: '#52c41a' }} />;
  }
  if (lower.includes('transfer') || lower.includes('转派')) {
    return <SwapOutlined style={{ color: '#722ed1' }} />;
  }
  if (lower.includes('upgrade') || lower.includes('升级') || lower.includes('submit') || lower.includes('提交')) {
    return <ArrowUpOutlined style={{ color: '#1677ff' }} />;
  }
  if (lower.includes('resubmit') || lower.includes('重新')) {
    return <ReloadOutlined style={{ color: '#1677ff' }} />;
  }
  return <FileTextOutlined style={{ color: '#1890ff' }} />;
};

const getDotColor = (action: string): string => {
  const lower = action.toLowerCase();
  if (lower.includes('reject') || lower.includes('退回')) return 'red';
  if (lower.includes('confirm') || lower.includes('pass') || lower.includes('确认') || lower.includes('通过')) return 'green';
  return 'blue';
};

const ROLE_COLOR: Record<UserRole, string> = {
  agent: 'blue',
  supervisor: 'orange',
  manager: 'purple',
};

interface OperationTimelineProps {
  logs: OperationLog[];
}

const OperationTimeline: React.FC<OperationTimelineProps> = ({ logs }) => {
  if (!logs || logs.length === 0) {
    return (
      <Card type="inner" style={{ textAlign: 'center', color: '#999' }}>
        暂无操作记录
      </Card>
    );
  }

  const sortedLogs = [...logs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <Timeline
      mode="left"
      items={sortedLogs.map((log) => ({
        color: getDotColor(log.action),
        dot: getOperationIcon(log.action) || <ExclamationCircleOutlined />,
        label: dayjs(log.createdAt).format('YYYY-MM-DD HH:mm:ss'),
        children: (
          <Card size="small" style={{ marginBottom: 8 }}>
            <div style={{ marginBottom: 8, fontWeight: 600 }}>
              {log.action}
              {log.operatorRole && (
                <Tag
                  color={ROLE_COLOR[log.operatorRole]}
                  style={{ marginLeft: 8 }}
                >
                  {getRoleName(log.operatorRole)}
                </Tag>
              )}
              {log.operatorName && (
                <Tag style={{ marginLeft: 8 }}>{log.operatorName}</Tag>
              )}
            </div>
            <Descriptions size="small" column={2} bordered>
              <Descriptions.Item label="原状态">
                <StatusTag status={log.fromStatus} />
              </Descriptions.Item>
              <Descriptions.Item label="新状态">
                <StatusTag status={log.toStatus} />
              </Descriptions.Item>
            </Descriptions>
            {log.remark && (
              <div style={{ marginTop: 8, color: '#666' }}>
                <strong>备注：</strong>
                {log.remark}
              </div>
            )}
            {log.exceptionReason && (
              <div style={{ marginTop: 8, color: '#ff4d4f' }}>
                <strong>异常原因：</strong>
                {log.exceptionReason}
              </div>
            )}
            {log.extraData && (log.extraData.compensationAmount !== undefined || log.extraData.compensationMethod || log.extraData.result) && (
              <div style={{ marginTop: 8, padding: 12, backgroundColor: '#f6ffed', borderRadius: 8, border: '1px solid #b7eb8f' }}>
                <div style={{ marginBottom: 4, fontWeight: 600, color: '#389e0d' }}>赔付信息</div>
                <Descriptions size="small" column={2} bordered>
                  {log.extraData.result && (
                    <Descriptions.Item label="结案结果">{log.extraData.result}</Descriptions.Item>
                  )}
                  {log.extraData.compensationAmount !== undefined && (
                    <Descriptions.Item label="赔付金额">
                      <span style={{ color: '#cf1322', fontWeight: 600 }}>¥{Number(log.extraData.compensationAmount).toLocaleString()}</span>
                    </Descriptions.Item>
                  )}
                  {log.extraData.compensationMethod && (
                    <Descriptions.Item label="赔付方式">{log.extraData.compensationMethod}</Descriptions.Item>
                  )}
                </Descriptions>
              </div>
            )}
            {log.extraData && (log.extraData.assignedDept || log.extraData.assignedHandler) && (
              <div style={{ marginTop: 8, padding: 12, backgroundColor: '#f9f0ff', borderRadius: 8, border: '1px solid #d3adf7' }}>
                <div style={{ marginBottom: 4, fontWeight: 600, color: '#531dab' }}>转派信息</div>
                <Descriptions size="small" column={2} bordered>
                  {log.extraData.assignedDept && (
                    <Descriptions.Item label="转派部门">{log.extraData.assignedDept}</Descriptions.Item>
                  )}
                  {log.extraData.assignedHandler && (
                    <Descriptions.Item label="转派处理人">{log.extraData.assignedHandler}</Descriptions.Item>
                  )}
                </Descriptions>
              </div>
            )}
            {log.evidenceRef && log.evidenceRef.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <strong>
                  <PaperClipOutlined /> 证据 ({log.evidenceRef.length})：
                </strong>
                <div style={{ marginTop: 4 }}>
                  {log.evidenceRef.map((ev: any, idx: number) => (
                    <a
                      key={idx}
                      href={ev.fileUrl || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ marginRight: 12, color: '#1677ff' }}
                    >
                      {ev.fileName || `证据${idx + 1}`}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </Card>
        ),
      }))}
    />
  );
};

export default OperationTimeline;
