import React, { useState, useEffect } from 'react';
import { orderApi } from '../services/api';
import { StatusBadge, PriorityBadge, buttonStyle, inputStyle, labelStyle, cardStyle } from '../components/UI';
import type { StatsResponse } from '../types';

interface DashboardProps {
  onNavigate: (path: string) => void;
}

export default function Dashboard({ onNavigate }: DashboardProps) {
  const [stats, setStats] = useState<StatsResponse | null>(null);

  useEffect(() => {
    orderApi.getStats().then(setStats).catch(() => {});
  }, []);

  const statusCards = [
    { label: '待接单', key: '待接单', color: '#e6a23c', bg: '#fdf6ec' },
    { label: '已接单', key: '已接单', color: '#409eff', bg: '#ecf5ff' },
    { label: '验收通过', key: '验收通过', color: '#67c23a', bg: '#f0f9eb' },
    { label: '已退回', key: '已退回', color: '#f56c6c', bg: '#fef0f0' },
  ];

  return (
    <div>
      <h2 style={{ fontSize: 20, fontWeight: 600, color: '#303133', marginBottom: 20 }}>
        工作台
      </h2>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 16,
          marginBottom: 24,
        }}
      >
        {statusCards.map((sc) => (
          <div
            key={sc.key}
            onClick={() => onNavigate('/orders?status=' + encodeURIComponent(sc.key))}
            style={{
              ...cardStyle,
              cursor: 'pointer',
              borderLeft: `4px solid ${sc.color}`,
              backgroundColor: sc.bg,
            }}
          >
            <div style={{ fontSize: 13, color: '#909399', marginBottom: 8 }}>{sc.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: sc.color }}>
              {stats?.status_counts?.[sc.key] || 0}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div style={cardStyle}>
          <div style={{ fontSize: 13, color: '#909399', marginBottom: 8 }}>企业服务单总数</div>
          <div style={{ fontSize: 32, fontWeight: 700, color: '#303133' }}>
            {stats?.total_orders || 0}
          </div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: 13, color: '#909399', marginBottom: 8 }}>今日新增</div>
          <div style={{ fontSize: 32, fontWeight: 700, color: '#409eff' }}>
            {stats?.today_orders || 0}
          </div>
        </div>
      </div>

      <div style={{ ...cardStyle, backgroundColor: '#f4f4f5', border: 'none' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: '#606266' }}>
          快捷操作
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button style={buttonStyle('primary')} onClick={() => onNavigate('/orders')}>
            查看企业服务单
          </button>
          <button style={buttonStyle('default')} onClick={() => onNavigate('/batch')}>
            批量导入
          </button>
          <button style={buttonStyle('default')} onClick={() => onNavigate('/batches')}>
            导入历史
          </button>
        </div>
      </div>
    </div>
  );
}
