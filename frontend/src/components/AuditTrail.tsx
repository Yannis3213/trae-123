import React from 'react';
import type { ProcessingRecord, AuditNote, ExceptionReason } from '../types';
import { STATUS_LABELS, ERROR_TYPE_LABELS } from '../types';

interface Props {
  formId: number;
  records: ProcessingRecord[];
  notes: AuditNote[];
  exceptions: ExceptionReason[];
}

interface TrailEvent {
  type: string;
  time: string;
  action: string;
  operator: string;
  detail: string;
  from_status?: string;
  to_status?: string;
  resolved?: boolean;
}

export default function AuditTrail({ formId, records, notes, exceptions }: Props) {
  const getTrailEvents = (): TrailEvent[] => {
    const events: TrailEvent[] = [];

    records.forEach((r) => {
      events.push({
        type: 'processing',
        time: r.created_at,
        action: r.action,
        operator: r.operator_name || '系统',
        detail: r.remark || '',
        from_status: r.from_status,
        to_status: r.to_status,
      });
    });

    notes.forEach((n) => {
      events.push({
        type: 'audit_note',
        time: n.created_at,
        action: n.note_type,
        operator: n.operator_name || '系统',
        detail: n.content,
      });
    });

    exceptions.forEach((e) => {
      events.push({
        type: 'exception',
        time: e.created_at,
        action: e.reason_type,
        operator: '系统',
        detail: e.description,
        resolved: e.resolved,
      });
    });

    events.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    return events;
  };

  const trailEvents = getTrailEvents();

  const getActionLabel = (action: string) => {
    const labels: Record<string, string> = {
      create: '创建',
      submit: '提交审核',
      approve: '审核通过',
      archive: '复核归档',
      request_correction: '退回补正',
      cancel: '取消',
      reject: '驳回',
      update: '更新',
      import: '批量导入',
      checkin: '签到',
      review: '审核备注',
      correction: '补正备注',
    };
    return labels[action] || action;
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'processing': return '🔄';
      case 'audit_note': return '📝';
      case 'exception': return '⚠️';
      default: return '📌';
    }
  };

  const getTypeColor = (type: string, resolved?: boolean) => {
    switch (type) {
      case 'processing': return '#3b82f6';
      case 'audit_note': return '#8b5cf6';
      case 'exception': return resolved ? '#10b981' : '#ef4444';
      default: return '#6b7280';
    }
  };

  return (
    <div className="card">
      <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '20px' }}>
        审计轨迹 <span style={{ fontSize: '13px', color: '#6b7280', fontWeight: 400 }}>(共 {trailEvents.length} 条记录)</span>
      </h3>

      {trailEvents.length === 0 ? (
        <div className="empty-state">暂无审计记录</div>
      ) : (
        <div style={{ position: 'relative', paddingLeft: '30px' }}>
          <div
            style={{
              position: 'absolute',
              left: '11px',
              top: '8px',
              bottom: '8px',
              width: '2px',
              background: '#e5e7eb',
            }}
          />

          {trailEvents.map((event, index) => (
            <div
              key={index}
              style={{
                position: 'relative',
                marginBottom: '20px',
                paddingLeft: '20px',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '-23px',
                  top: '2px',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  background: 'white',
                  border: `2px solid ${getTypeColor(event.type, event.resolved)}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                }}
              >
                {getTypeIcon(event.type)}
              </div>

              <div style={{ background: '#f9fafb', padding: '12px 16px', borderRadius: '6px', border: '1px solid #e5e7eb' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ fontWeight: 500 }}>
                    {getActionLabel(event.action)}
                    {event.from_status && event.to_status && (
                      <span style={{ fontSize: '12px', color: '#6b7280', marginLeft: '8px' }}>
                        {STATUS_LABELS[event.from_status] || event.from_status} → {STATUS_LABELS[event.to_status] || event.to_status}
                      </span>
                    )}
                    {event.type === 'exception' && (
                      <span className={event.resolved ? 'tag tag-success' : 'tag tag-danger'} style={{ marginLeft: '8px' }}>
                        {ERROR_TYPE_LABELS[event.action] || event.action}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                    {new Date(event.time).toLocaleString('zh-CN')}
                  </div>
                </div>
                <div style={{ fontSize: '13px', color: '#6b7280' }}>
                  操作人：{event.operator}
                </div>
                {event.detail && (
                  <div style={{ fontSize: '13px', color: '#374151', marginTop: '6px', paddingTop: '6px', borderTop: '1px dashed #e5e7eb' }}>
                    {event.detail}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
