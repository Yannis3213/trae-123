export default function ExceptionList({ exceptions, compact = false }) {
  const formatDate = (dateStr) => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }

  const getTypeInfo = (type) => {
    switch (type) {
      case 'missing_materials':
        return { name: '缺材料', color: '#d97706', bg: '#fef3c7' }
      case 'overdue':
        return { name: '逾期', color: '#dc2626', bg: '#fee2e2' }
      case 'returned':
        return { name: '退回', color: '#4f46e5', bg: '#e0e7ff' }
      case 'concurrent_conflict':
        return { name: '并发冲突', color: '#7c3aed', bg: '#f3e8ff' }
      default:
        return { name: type, color: '#666', bg: '#f0f0f0' }
    }
  }

  if (!exceptions || exceptions.length === 0) {
    return <div style={{ color: '#999', padding: compact ? '0' : '20px', textAlign: 'center', fontSize: '13px' }}>暂无异常记录</div>
  }

  if (compact) {
    return (
      <div className="exception-list compact">
        {exceptions.map(exc => {
          const info = getTypeInfo(exc.exception_type)
          return (
            <div key={exc.id} className="exception-item compact">
              <span className="exc-type" style={{ background: info.bg, color: info.color }}>
                {info.name}
              </span>
              <span className="exc-desc">{exc.description}</span>
              {exc.resolved && <span className="exc-resolved">已解决</span>}
            </div>
          )
        })}
        <style jsx>{`
          .exception-list {
            display: flex;
            flex-direction: column;
            gap: 8px;
          }
          .exception-item.compact {
            display: flex;
            align-items: center;
            gap: 10px;
            font-size: 12px;
          }
          .exc-type {
            padding: 2px 8px;
            border-radius: 4px;
            font-weight: 500;
            flex-shrink: 0;
          }
          .exc-desc {
            flex: 1;
            color: #4b5563;
          }
          .exc-resolved {
            color: #52c41a;
            font-weight: 500;
          }
        `}</style>
      </div>
    )
  }

  return (
    <div className="exception-list">
      {exceptions.map(exc => {
        const info = getTypeInfo(exc.exception_type)
        return (
          <div key={exc.id} className={`exception-item ${exc.resolved ? 'resolved' : ''}`}>
            <div className="exc-header">
              <span className="exc-type" style={{ background: info.bg, color: info.color }}>
                {info.name}
              </span>
              {exc.resolved ? (
                <span className="exc-status resolved">已解决</span>
              ) : (
                <span className="exc-status unresolved">未解决</span>
              )}
            </div>
            <div className="exc-desc">{exc.description}</div>
            <div className="exc-footer">
              <span>创建时间：{formatDate(exc.created_at)}</span>
              {exc.resolved && exc.resolved_at && (
                <span>解决时间：{formatDate(exc.resolved_at)}</span>
              )}
            </div>
          </div>
        )
      })}

      <style jsx>{`
        .exception-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .exception-item {
          padding: 14px 16px;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          background: #fff;
        }
        .exception-item.resolved {
          opacity: 0.7;
        }
        .exc-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
        }
        .exc-type {
          padding: 3px 10px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: 600;
        }
        .exc-status {
          font-size: 12px;
          font-weight: 500;
        }
        .exc-status.unresolved {
          color: #f5222d;
        }
        .exc-status.resolved {
          color: #52c41a;
        }
        .exc-desc {
          font-size: 13px;
          color: #4b5563;
          margin-bottom: 8px;
          line-height: 1.5;
        }
        .exc-footer {
          display: flex;
          gap: 16px;
          font-size: 12px;
          color: #9ca3af;
        }
      `}</style>
    </div>
  )
}
