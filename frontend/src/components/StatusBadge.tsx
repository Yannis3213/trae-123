const STATUS_MAP = {
  '待提交': { bg: '#f1f5f9', color: '#475569' },
  '处理中': { bg: '#dbeafe', color: '#1d4ed8' },
  '待复核': { bg: '#fef3c7', color: '#92400e' },
  '已退回': { bg: '#fee2e2', color: '#991b1b' },
  '重新提交': { bg: '#e0e7ff', color: '#3730a3' },
  '已完成': { bg: '#dcfce7', color: '#166534' },
};

export default function StatusBadge({ status }) {
  const style = STATUS_MAP[status] || { bg: '#f1f5f9', color: '#475569' };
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
      {status}
    </span>
  );
}
