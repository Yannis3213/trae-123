'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { StatisticsData } from '@/lib/types';
import { useUser } from './UserContext';
import Link from 'next/link';

export default function HomePage() {
  const [stats, setStats] = useState<StatisticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { currentUser } = useUser();

  useEffect(() => {
    loadStats();
  }, [currentUser]);

  const loadStats = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getStatistics();
      setStats(data);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  if (error) {
    return (
      <div className="card">
        <div className="alert alert-error">{error}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">月底集中处理排班记录</h1>
        <div className="text-muted">
          当前用户: <strong>{currentUser?.real_name}</strong> ({currentUser?.role_name})
        </div>
      </div>

      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-card-label">全部记录</div>
          <div className="stat-card-value">{stats?.total || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">待确认</div>
          <div className="stat-card-value" style={{ color: '#1890ff' }}>
            {stats?.pending_confirm || 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">待审核</div>
          <div className="stat-card-value" style={{ color: '#722ed1' }}>
            {stats?.pending_review || 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">异常</div>
          <div className="stat-card-value" style={{ color: '#ff4d4f' }}>
            {stats?.exception || 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">已复查</div>
          <div className="stat-card-value" style={{ color: '#fa8c16' }}>
            {stats?.rechecked || 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">已归档</div>
          <div className="stat-card-value" style={{ color: '#52c41a' }}>
            {stats?.archived || 0}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">逾期</div>
          <div className="stat-card-value overdue">{stats?.overdue || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-label">临期预警</div>
          <div className="stat-card-value warning">{stats?.warning || 0}</div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">业务模块</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
          <div style={{ padding: '20px', border: '1px solid #f0f0f0', borderRadius: '8px' }}>
            <h3 style={{ marginBottom: '8px' }}>班次排班</h3>
            <p className="text-muted" style={{ fontSize: '13px', marginBottom: '12px' }}>
              管理各门店月度班次排班登记
            </p>
            <Link href="/records?status=pending_confirm">查看待确认 →</Link>
          </div>
          <div style={{ padding: '20px', border: '1px solid #f0f0f0', borderRadius: '8px' }}>
            <h3 style={{ marginBottom: '8px' }}>考勤确认</h3>
            <p className="text-muted" style={{ fontSize: '13px', marginBottom: '12px' }}>
              确认各门店月度考勤数据
            </p>
            <Link href="/records?status=pending_review">查看待审核 →</Link>
          </div>
          <div style={{ padding: '20px', border: '1px solid #f0f0f0', borderRadius: '8px' }}>
            <h3 style={{ marginBottom: '8px' }}>排班记录登记</h3>
            <p className="text-muted" style={{ fontSize: '13px', marginBottom: '12px' }}>
              排班记录登记、补正、归档管理
            </p>
            <Link href="/records">查看全部记录 →</Link>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">到期预警</h2>
        <div style={{ display: 'flex', gap: '20px' }}>
          <div style={{ flex: 1, padding: '16px', background: '#f6ffed', borderRadius: '8px' }}>
            <div style={{ fontSize: '24px', fontWeight: 600, color: '#52c41a' }}>
              {stats?.normal || 0}
            </div>
            <div className="text-muted" style={{ fontSize: '13px' }}>正常</div>
          </div>
          <div style={{ flex: 1, padding: '16px', background: '#fffbe6', borderRadius: '8px' }}>
            <div style={{ fontSize: '24px', fontWeight: 600, color: '#faad14' }}>
              {stats?.warning || 0}
            </div>
            <div className="text-muted" style={{ fontSize: '13px' }}>临期</div>
          </div>
          <div style={{ flex: 1, padding: '16px', background: '#fff2f0', borderRadius: '8px' }}>
            <div style={{ fontSize: '24px', fontWeight: 600, color: '#ff4d4f' }}>
              {stats?.overdue || 0}
            </div>
            <div className="text-muted" style={{ fontSize: '13px' }}>逾期</div>
          </div>
        </div>
      </div>
    </div>
  );
}
