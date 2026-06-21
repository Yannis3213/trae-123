import React, { useState, useEffect } from 'react';
import { logApi } from '../api';
import dayjs from 'dayjs';

function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const result = await logApi.getStats();
      setStats(result.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div>加载中...</div>;
  }

  const statusMap = {
    '待签收': { label: '待签收', count: 0 },
    '异常回传': { label: '异常回传', count: 0 },
    '签收完成': { label: '签收完成', count: 0 },
  };

  const typeMap = {
    '正常': { label: '正常', count: 0 },
    '缺材料': { label: '缺材料', count: 0 },
    '逾期': { label: '逾期', count: 0 },
    '退回补正': { label: '退回补正', count: 0 },
    '状态冲突': { label: '状态冲突', count: 0 },
  };

  stats?.statusStats?.forEach(s => {
    if (statusMap[s.status]) {
      statusMap[s.status].count = s.count;
    }
  });

  stats?.typeStats?.forEach(t => {
    if (typeMap[t.record_type]) {
      typeMap[t.record_type].count = t.count;
    }
  });

  const appealMap = {
    '待受理': 0,
    '受理中': 0,
    '驳回补正': 0,
    '已完成': 0,
  };
  stats?.appealStats?.forEach(a => {
    if (appealMap[a.status] !== undefined) {
      appealMap[a.status] = a.count;
    }
  });

  return (
    <div>
      <h2 className="page-title">数据概览</h2>

      <div className="stat-cards">
        <div className="stat-card blue">
          <div className="stat-icon">📦</div>
          <div className="stat-value">{stats?.orderCount || 0}</div>
          <div className="stat-label">跨境订单总数</div>
        </div>
        <div className="stat-card yellow">
          <div className="stat-icon">⏳</div>
          <div className="stat-value">{statusMap['待签收'].count}</div>
          <div className="stat-label">待签收</div>
        </div>
        <div className="stat-card red">
          <div className="stat-icon">⚠️</div>
          <div className="stat-value">{statusMap['异常回传'].count}</div>
          <div className="stat-label">异常回传</div>
        </div>
        <div className="stat-card green">
          <div className="stat-icon">✅</div>
          <div className="stat-value">{statusMap['签收完成'].count}</div>
          <div className="stat-label">签收完成</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">订单记录类型分布</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Object.values(typeMap).map(t => (
              <div key={t.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span className={`status-tag type-${t.label === '正常' ? 'normal' : t.label === '缺材料' ? 'missing' : t.label === '逾期' ? 'overdue' : t.label === '退回补正' ? 'returned' : 'conflict'}`}>
                    {t.label}
                  </span>
                  <span style={{ fontSize: '13px', color: '#6b7280' }}>{t.count} 条</span>
                </div>
                <div style={{
                  height: '8px',
                  background: '#f3f4f6',
                  borderRadius: '4px',
                  overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%',
                    width: `${stats?.orderCount ? (t.count / stats.orderCount) * 100 : 0}%`,
                    background: t.label === '正常' ? '#3b82f6'
                      : t.label === '缺材料' ? '#f59e0b'
                      : t.label === '逾期' ? '#ef4444'
                      : t.label === '退回补正' ? '#ec4899'
                      : '#8b5cf6',
                    borderRadius: '4px',
                  }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">申诉处理状态</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {Object.entries(appealMap).map(([label, count]) => (
              <div key={label} style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 12px',
                background: '#f9fafb',
                borderRadius: '6px',
              }}>
                <span style={{ fontSize: '14px', color: '#374151' }}>{label}</span>
                <span style={{
                  fontSize: '16px',
                  fontWeight: '600',
                  color: label === '待受理' ? '#f59e0b'
                    : label === '受理中' ? '#3b82f6'
                    : label === '驳回补正' ? '#ef4444'
                    : '#10b981',
                }}>{count} 条</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">最近操作记录</h3>
        </div>
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>订单号</th>
              <th>操作类型</th>
              <th>状态变更</th>
              <th>操作人</th>
              <th>角色</th>
            </tr>
          </thead>
          <tbody>
            {stats?.recentLogs?.map(log => (
              <tr key={log.id}>
                <td style={{ fontSize: '13px', color: '#6b7280' }}>
                  {dayjs(log.created_at).format('YYYY-MM-DD HH:mm')}
                </td>
                <td style={{ fontFamily: 'monospace', fontSize: '13px' }}>{log.order_no}</td>
                <td>{log.operation_type}</td>
                <td>
                  {log.from_status && <span>{log.from_status}</span>}
                  {log.from_status && log.to_status && <span style={{ margin: '0 6px' }}>→</span>}
                  {log.to_status && (
                    <span className={`status-tag status-${log.to_status === '待签收' ? 'pending' : log.to_status === '异常回传' ? 'exception' : 'completed'}`}>
                      {log.to_status}
                    </span>
                  )}
                </td>
                <td>{log.operator}</td>
                <td><span className="badge">{log.operator_role}</span></td>
              </tr>
            ))}
            {(!stats?.recentLogs || stats.recentLogs.length === 0) && (
              <tr><td colSpan={6} className="empty-state">暂无操作记录</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Dashboard;
