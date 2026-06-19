const STATUS_MAP = {
  pending: { label: '待确认', color: '#f59e0b', bg: '#fef3c7' },
  dispatching: { label: '调度中', color: '#3b82f6', bg: '#dbeafe' },
  reviewing: { label: '待复核', color: '#8b5cf6', bg: '#ede9fe' },
  confirmed: { label: '已复查', color: '#10b981', bg: '#d1fae5' },
  exception: { label: '异常', color: '#ef4444', bg: '#fee2e2' },
  returned: { label: '退回补正', color: '#f97316', bg: '#fff7ed' },
}

const EXCEPTION_MAP = {
  material: { label: '材料问题', color: '#f59e0b' },
  permission: { label: '权限问题', color: '#8b5cf6' },
  timeout: { label: '时限问题', color: '#ef4444' },
  status_conflict: { label: '状态冲突', color: '#f97316' },
}

export function StatusBadge({ status }) {
  const info = STATUS_MAP[status] || { label: status, color: '#6b7280', bg: '#f3f4f6' }
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 10px',
        borderRadius: '9999px',
        fontSize: '12px',
        fontWeight: 600,
        color: info.color,
        backgroundColor: info.bg,
        whiteSpace: 'nowrap',
      }}
    >
      {info.label}
    </span>
  )
}

export function ExceptionBadge({ type }) {
  const info = EXCEPTION_MAP[type] || { label: type, color: '#6b7280' }
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 10px',
        borderRadius: '9999px',
        fontSize: '12px',
        fontWeight: 600,
        color: info.color,
        backgroundColor: '#fef3c7',
        whiteSpace: 'nowrap',
      }}
    >
      {info.label}
    </span>
  )
}

export { STATUS_MAP, EXCEPTION_MAP }
