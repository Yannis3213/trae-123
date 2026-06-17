import { useEffect, useState } from 'react';
import { getStats } from '../api';

const FIELD_LABELS = {
  reporter_name: '报修人',
  reporter_phone: '联系电话',
  reporter_address: '报修地址',
};

export default function StatsPanel() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    getStats()
      .then(setStats)
      .catch(() => {});
  }, []);

  if (!stats) return null;

  const byStatus = stats.by_status || {};
  const items = [
    { key: 'total', label: '总计', value: stats.total ?? 0, cls: '' },
    { key: 'pending', label: '待审核', value: byStatus['待审核'] ?? 0, cls: 'pending' },
    { key: 'approved', label: '审核通过', value: byStatus['审核通过'] ?? 0, cls: 'approved' },
    { key: 'synced', label: '已同步', value: byStatus['已同步'] ?? 0, cls: 'synced' },
    { key: 'overdue', label: '逾期', value: stats.overdue_count ?? 0, cls: 'overdue' },
    { key: 'lack_evidence', label: '缺证据', value: stats.evidence_missing ?? 0, cls: 'lack-evidence' },
  ];

  return (
    <div className="stats-grid">
      {items.map((it) => (
        <div key={it.key} className={`stat-card ${it.cls}`}>
          <div className="stat-value">{it.value}</div>
          <div className="stat-label">{it.label}</div>
        </div>
      ))}
    </div>
  );
}
