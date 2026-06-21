import React from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';

function AppealListByOrder({ appeals = [] }) {
  const navigate = useNavigate();

  const getStatusClass = (status) => {
    switch (status) {
      case '待受理': return 'status-pending';
      case '受理中': return 'type-normal';
      case '驳回补正': return 'status-exception';
      case '已完成': return 'status-completed';
      default: return '';
    }
  };

  return (
    <div>
      {appeals.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {appeals.map(appeal => (
            <div
              key={appeal.id}
              onClick={() => navigate(`/appeals/${appeal.id}`)}
              style={{
                padding: '12px',
                border: '1px solid #e5e7eb',
                borderRadius: '6px',
                cursor: 'pointer',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.borderColor = '#3b82f6'}
              onMouseLeave={(e) => e.currentTarget.style.borderColor = '#e5e7eb'}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontWeight: '500', fontSize: '13px' }}>申诉 #{appeal.id}</span>
                <span className={`status-tag ${getStatusClass(appeal.status)}`}>
                  {appeal.status}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>
                {appeal.reason?.substring(0, 30)}...
              </div>
              <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                {dayjs(appeal.created_at).format('YYYY-MM-DD HH:mm')}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">暂无申诉记录</div>
      )}
    </div>
  );
}

export default AppealListByOrder;
