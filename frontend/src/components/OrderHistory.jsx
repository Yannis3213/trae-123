export default function OrderHistory({ history }) {
  const formatDate = (dateStr) => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'pending_review': return 'status-pending'
      case 'correction': return 'status-correction'
      case 'handling': return 'status-handling'
      case 'review': return 'status-review'
      case 'archived': return 'status-archived'
      case 'returned': return 'status-returned'
      default: return ''
    }
  }

  const getRoleBadgeClass = (role) => {
    switch (role) {
      case 'inquiry_registrar': return 'role-registrar'
      case 'inquiry_supervisor': return 'role-supervisor'
      case 'b2b_reviewer': return 'role-reviewer'
      default: return ''
    }
  }

  const getStatusName = (status) => {
    switch (status) {
      case 'pending_review': return '待审核'
      case 'correction': return '补正中'
      case 'handling': return '办理中'
      case 'review': return '复核中'
      case 'archived': return '已归档'
      case 'returned': return '已退回'
      default: return status || '无'
    }
  }

  const getRoleName = (role) => {
    switch (role) {
      case 'inquiry_registrar': return '询价登记员'
      case 'inquiry_supervisor': return '询价审核主管'
      case 'b2b_reviewer': return 'B2B批发平台复核负责人'
      default: return role
    }
  }

  if (!history || history.length === 0) {
    return <div style={{ color: '#999', padding: '20px', textAlign: 'center' }}>暂无状态历史</div>
  }

  return (
    <div className="timeline">
      {history.map((item, idx) => (
        <div key={item.id} className="timeline-item">
          <div className="timeline-dot"></div>
          <div className="timeline-content">
            <div className="timeline-header">
              <span className="timeline-action">{item.action_name}</span>
              <span className="timeline-time">{formatDate(item.created_at)}</span>
            </div>
            <div className="timeline-meta">
              <span className={`role-badge ${getRoleBadgeClass(item.operator_role)}`}>
                {getRoleName(item.operator_role)}
              </span>
              <span className="operator-name">{item.operator_name}</span>
            </div>
            <div className="timeline-status">
              {item.from_status ? (
                <>
                  <span className={`status-tag ${getStatusBadgeClass(item.from_status)}`}>
                    {getStatusName(item.from_status)}
                  </span>
                  <span className="arrow">→</span>
                </>
              ) : null}
              <span className={`status-tag ${getStatusBadgeClass(item.to_status)}`}>
                {getStatusName(item.to_status)}
              </span>
            </div>
            {item.remark && (
              <div className="timeline-remark">{item.remark}</div>
            )}
          </div>
        </div>
      ))}

      <style jsx>{`
        .timeline {
          padding: 10px 0;
        }
        .timeline-item {
          display: flex;
          gap: 16px;
          padding-bottom: 20px;
          position: relative;
        }
        .timeline-item:last-child {
          padding-bottom: 0;
        }
        .timeline-dot {
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: #1890ff;
          margin-top: 6px;
          flex-shrink: 0;
          position: relative;
          z-index: 1;
        }
        .timeline-item:not(:last-child)::before {
          content: '';
          position: absolute;
          left: 5px;
          top: 18px;
          bottom: 0;
          width: 2px;
          background: #e5e7eb;
        }
        .timeline-content {
          flex: 1;
        }
        .timeline-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 6px;
        }
        .timeline-action {
          font-size: 14px;
          font-weight: 600;
          color: #1f2937;
        }
        .timeline-time {
          font-size: 12px;
          color: #9ca3af;
        }
        .timeline-meta {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }
        .role-badge {
          padding: 2px 8px;
          border-radius: 10px;
          font-size: 11px;
          font-weight: 500;
        }
        .role-registrar { background: #e6f7ff; color: #1890ff; }
        .role-supervisor { background: #f6ffed; color: #52c41a; }
        .role-reviewer { background: #fff7e6; color: #fa8c16; }
        .operator-name {
          font-size: 12px;
          color: #6b7280;
        }
        .timeline-status {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 6px;
        }
        .status-tag {
          padding: 3px 10px;
          border-radius: 10px;
          font-size: 11px;
          font-weight: 500;
        }
        .status-pending { background: #e6f7ff; color: #1890ff; }
        .status-correction { background: #fff7e6; color: #fa8c16; }
        .status-handling { background: #f6ffed; color: #52c41a; }
        .status-review { background: #e6f4ff; color: #1677ff; }
        .status-archived { background: #f0f0f0; color: #595959; }
        .status-returned { background: #fff1f0; color: #f5222d; }
        .arrow {
          color: #9ca3af;
          font-size: 12px;
        }
        .timeline-remark {
          font-size: 12px;
          color: #6b7280;
          padding: 8px 10px;
          background: #f9fafb;
          border-radius: 6px;
        }
      `}</style>
    </div>
  )
}
