import React from 'react';
import dayjs from 'dayjs';

function OperationTimeline({ logs = [] }) {
  const getTypeClass = (operationType) => {
    if (operationType?.includes('异常') || operationType?.includes('驳回')) {
      return 'exception';
    }
    if (operationType?.includes('完成') || operationType?.includes('签收')) {
      return 'success';
    }
    return '';
  };

  return (
    <div className="timeline">
      {logs.map((log, index) => (
        <div key={log.id} className={`timeline-item ${getTypeClass(log.operation_type)}`}>
          <div className="timeline-time">
            {dayjs(log.created_at).format('YYYY-MM-DD HH:mm:ss')}
          </div>
          <div className="timeline-title">
            {log.operation_type}
            {log.from_status && log.to_status && (
              <span style={{ marginLeft: '8px', fontWeight: 'normal', fontSize: '12px', color: '#9ca3af' }}>
                {log.from_status} → {log.to_status}
              </span>
            )}
          </div>
          {log.evidence && (
            <div className="timeline-desc">
              <strong>证据：</strong>{log.evidence}
            </div>
          )}
          {log.exception_reason && (
            <div className="timeline-desc" style={{ color: '#ef4444' }}>
              <strong>异常原因：</strong>{log.exception_reason}
            </div>
          )}
          {log.remark && (
            <div className="timeline-desc">
              <strong>备注：</strong>{log.remark}
            </div>
          )}
          <div className="timeline-operator">
            操作人：{log.operator}（{log.operator_role}）
          </div>
        </div>
      ))}
      {logs.length === 0 && (
        <div className="empty-state">暂无操作记录</div>
      )}
    </div>
  );
}

export default OperationTimeline;
