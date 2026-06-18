import { useState, useEffect } from 'react';
import { useApi } from './ApiProvider';

export default function StatsDashboard() {
  const api = useApi();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await api('/stats');
        setStats(res);
      } catch (e) {
        console.error(e);
      }
    };
    fetchStats();
  }, [api]);

  if (!stats) return <div style={{ textAlign: 'center', padding: '32px', color: '#94a3b8' }}>加载中...</div>;

  const cards = [
    { label: '总数', value: stats.total || 0, color: '#2563eb' },
    { label: '待处理', value: stats.pending || 0, color: '#ea580c' },
    { label: '已完成', value: stats.completed || 0, color: '#16a34a' },
    { label: '已退回', value: stats.returned || 0, color: '#dc2626' },
  ];

  const statusDist = stats.status_distribution || {};
  const priorityDist = stats.priority_distribution || {};
  const maxStatusVal = Math.max(...Object.values(statusDist), 1);
  const maxPriorityVal = Math.max(...Object.values(priorityDist), 1);

  const statusColors = {
    '待提交': '#475569', '处理中': '#2563eb', '待复核': '#f59e0b',
    '已退回': '#dc2626', '重新提交': '#7c3aed', '已完成': '#16a34a',
  };

  const priorityColors = {
    '紧急': '#dc2626', '高': '#ea580c', '普通': '#2563eb', '低': '#64748b',
  };

  const sectionStyle = { backgroundColor: '#fff', borderRadius: '8px', padding: '20px', marginBottom: '16px', border: '1px solid #e2e8f0' };
  const sectionTitle = { fontSize: '16px', fontWeight: 600, color: '#1e293b', marginBottom: '14px' };

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '16px' }}>
        {cards.map(c => (
          <div key={c.label} style={sectionStyle}>
            <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '4px' }}>{c.label}</div>
            <div style={{ fontSize: '28px', fontWeight: 700, color: c.color }}>{c.value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
        <div style={sectionStyle}>
          <h3 style={sectionTitle}>状态分布</h3>
          {Object.entries(statusDist).map(([key, val]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', color: '#475569', width: '60px', textAlign: 'right' }}>{key}</span>
              <div style={{ flex: 1, backgroundColor: '#f1f5f9', borderRadius: '4px', height: '20px', overflow: 'hidden' }}>
                <div style={{
                  height: '100%', borderRadius: '4px',
                  width: `${(val as number / maxStatusVal) * 100}%`,
                  backgroundColor: statusColors[key] || '#94a3b8',
                  transition: 'width 0.3s',
                }} />
              </div>
              <span style={{ fontSize: '13px', color: '#475569', width: '30px' }}>{val as number}</span>
            </div>
          ))}
        </div>
        <div style={sectionStyle}>
          <h3 style={sectionTitle}>优先级分布</h3>
          {Object.entries(priorityDist).map(([key, val]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', color: '#475569', width: '60px', textAlign: 'right' }}>{key}</span>
              <div style={{ flex: 1, backgroundColor: '#f1f5f9', borderRadius: '4px', height: '20px', overflow: 'hidden' }}>
                <div style={{
                  height: '100%', borderRadius: '4px',
                  width: `${(val as number / maxPriorityVal) * 100}%`,
                  backgroundColor: priorityColors[key] || '#94a3b8',
                  transition: 'width 0.3s',
                }} />
              </div>
              <span style={{ fontSize: '13px', color: '#475569', width: '30px' }}>{val as number}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>快速筛选</h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {['待提交','处理中','待复核','已退回','重新提交','已完成'].map(s => (
            <a key={s} href={`/requisitions?status=${encodeURIComponent(s)}`} style={{
              padding: '6px 14px', borderRadius: '6px', fontSize: '13px', textDecoration: 'none',
              backgroundColor: (statusColors[s] || '#475569') + '18', color: statusColors[s] || '#475569',
            }}>{s}</a>
          ))}
        </div>
      </div>
    </div>
  );
}
