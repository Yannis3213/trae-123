export default function StatusBadge({ status }) {
  const statusMap = {
    pending_correction: { label: '待补正', className: 'status-pending' },
    under_review: { label: '复核中', className: 'status-review' },
    pending_archive: { label: '待归档', className: 'status-archive' },
    completed: { label: '办结', className: 'status-completed' },
  };

  const config = statusMap[status] || { label: status, className: 'bg-gray-100 text-gray-800' };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  );
}
