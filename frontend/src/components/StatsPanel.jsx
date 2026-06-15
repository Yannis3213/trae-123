import React, { useEffect, useState } from 'react';
import { useRole } from '../contexts/RoleContext';
import { getStats } from '../api';

export default function StatsPanel() {
  const { currentRole } = useRole();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, [currentRole]);

  async function fetchStats() {
    setLoading(true);
    try {
      const data = await getStats(currentRole);
      setStats(data);
    } catch (e) {
      console.error('获取统计数据失败:', e);
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <div className="stats-panel loading">加载中...</div>;
  }

  const cards = [
    {
      label: '待审核',
      count: stats?.pending_review ?? 0,
      color: '#1a73e8',
      icon: 'R',
    },
    {
      label: '审核通过',
      count: stats?.approved ?? 0,
      color: '#1e8e3e',
      icon: 'Y',
    },
    {
      label: '已同步',
      count: stats?.synchronized ?? 0,
      color: '#5f6368',
      icon: 'S',
    },
    {
      label: '逾期',
      count: stats?.overdue ?? 0,
      color: '#d93025',
      icon: '⏰',
    },
    {
      label: '缺料',
      count: stats?.missing_materials ?? 0,
      color: '#f9ab00',
      icon: '📋',
    },
    {
      label: '逾期推进失败',
      count: stats?.failed_overdue_advances ?? 0,
      color: '#c5221f',
      icon: '✗',
    },
    {
      label: '越权尝试',
      count: stats?.unauthorized_attempts ?? 0,
      color: '#8430ce',
      icon: '⛔',
    },
    {
      label: '版本冲突',
      count: stats?.version_conflicts ?? 0,
      color: '#e37400',
      icon: '⟲',
    },
  ];

  return (
    <div className="stats-panel">
      {cards.map((card) => (
        <div key={card.label} className="stat-card" style={{ borderTopColor: card.color }}>
          <div className="stat-icon" style={{ color: card.color }}>{card.icon}</div>
          <div className="stat-info">
            <div className="stat-count" style={{ color: card.color }}>{card.count}</div>
            <div className="stat-label">{card.label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
