const PRIORITY_MAP = {
  '紧急': { bg: '#fee2e2', color: '#dc2626' },
  '高': { bg: '#ffedd5', color: '#ea580c' },
  '普通': { bg: '#dbeafe', color: '#2563eb' },
  '低': { bg: '#f1f5f9', color: '#64748b' },
};

export default function PriorityBadge({ priority }) {
  const style = PRIORITY_MAP[priority] || { bg: '#f1f5f9', color: '#64748b' };
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 10px',
      borderRadius: '12px',
      fontSize: '12px',
      fontWeight: 500,
      backgroundColor: style.bg,
      color: style.color,
    }}>
      {priority}
    </span>
  );
}
