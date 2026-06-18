import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { stats as statsApi } from '../api';

const styles = {
  container: {
    background: '#fff',
    borderRadius: 8,
    padding: 20,
    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
  },
  title: {
    fontSize: 14,
    fontWeight: 700,
    color: '#1a365d',
    marginBottom: 16,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
    gap: 12,
    marginBottom: 20,
  },
  card: (color) => ({
    background: '#f7fafc',
    borderRadius: 8,
    padding: '12px 14px',
    borderLeft: `3px solid ${color}`,
    cursor: 'pointer',
    transition: 'transform 0.15s, box-shadow 0.15s',
  }),
  label: { fontSize: 12, color: '#718096', marginBottom: 4 },
  count: (color) => ({ fontSize: 22, fontWeight: 700, color }),
  section: {
    marginTop: 20,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 700,
    color: '#4a5568',
    marginBottom: 10,
  },
  exceptionGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
    gap: 10,
  },
  exceptionItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '8px 12px',
    background: '#fff5f5',
    borderRadius: 6,
    fontSize: 13,
  },
  exceptionLabel: { color: '#e53e3e' },
  exceptionCount: { fontWeight: 700, color: '#e53e3e' },
  batchItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '8px 12px',
    background: '#f7fafc',
    borderRadius: 6,
    marginBottom: 6,
    fontSize: 13,
  },
};

const STATUS_COLORS = {
  '待确认': '#3182ce',
  '异常': '#e53e3e',
  '已补正': '#dd6b20',
  '已办理': '#38a169',
  '已复核': '#805ad5',
  '已退回': '#a0aec0',
};

export default function StatsPanel({ onFilterClick }) {
  const [statsData, setStatsData] = useState(null);

  useEffect(() => {
    statsApi.get({}).then(setStatsData).catch(() => {});
  }, []);

  if (!statsData) return null;

  const statusCounts = statsData.status_counts || statsData.by_status || {};
  const exceptionBreakdown = statsData.exception_breakdown || statsData.exception_types || {};
  const recentBatches = statsData.recent_batches || statsData.batches || [];

  return (
    <div style={styles.container}>
      <div style={styles.title}>数据统计概览</div>
      <div style={styles.grid}>
        {Object.entries(STATUS_COLORS).map(([status, color]) => (
          <div
            style={styles.card(color)}
            onClick={() => onFilterClick && onFilterClick(status)}
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
          >
            <div style={styles.label}>{status}</div>
            <div style={styles.count(color)}>{statusCounts[status] || 0}</div>
          </div>
        ))}
      </div>

      {Object.keys(exceptionBreakdown).length > 0 && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>异常分类</div>
          <div style={styles.exceptionGrid}>
            {Object.entries(exceptionBreakdown).map(([type, count]) => (
              <div style={styles.exceptionItem} key={type}>
                <span style={styles.exceptionLabel}>{type}</span>
                <span style={styles.exceptionCount}>{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {recentBatches.length > 0 && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>最近批量导入</div>
          {recentBatches.map((batch, i) => (
            <div style={styles.batchItem} key={i}>
              <span>批次 {batch.batch_id || batch.id}</span>
              <span style={{ color: '#718096' }}>
                成功 {batch.success || 0} / 失败 {batch.fail || batch.failed || 0}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
