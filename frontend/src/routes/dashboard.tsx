import { createRoute, useRouter } from '@tanstack/react-router';
import { Route as rootRoute } from './__root';
import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Requisition, statusLabelMap, statusColorMap, RequisitionListResponse } from '../types';

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<RequisitionListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const result = await api.getRequisitions();
      setData(result as RequisitionListResponse);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getPendingRequisitions = () => {
    if (!data) return [];
    const pendingStatuses = ['draft', 'pending_verification', 'returned_for_correction', 'doctor_verified', 'supervisor_reviewed'];
    return data.items.filter((item) => pendingStatuses.includes(item.status));
  };

  const getFailedRequisitions = () => {
    if (!data) return [];
    return data.items.filter((item) => item.status === 'verification_failed');
  };

  const getCompletedRequisitions = () => {
    if (!data) return [];
    return data.items.filter((item) => item.status === 'verification_completed');
  };

  if (loading) {
    return <div>加载中...</div>;
  }

  return (
    <div>
      <h1 className="page-title">耗材申领单队列</h1>

      <div className="dashboard-stats">
        <div className="stat-card pending">
          <div className="stat-label">待核验</div>
          <div className="stat-value">{data?.counts.pending || 0}</div>
        </div>
        <div className="stat-card failed">
          <div className="stat-label">核验失败</div>
          <div className="stat-value">{data?.counts.failed || 0}</div>
        </div>
        <div className="stat-card completed">
          <div className="stat-label">核验完成</div>
          <div className="stat-value">{data?.counts.completed || 0}</div>
        </div>
      </div>

      <div className="queue-section">
        <div className="queue-header">
          <h3>
            <span style={{ color: '#f59e0b' }}>⏳</span>
            待核验
            <span className="count-badge">{getPendingRequisitions().length}</span>
          </h3>
        </div>
        <div className="queue-list">
          {getPendingRequisitions().length === 0 ? (
            <div className="empty-state">暂无待核验申领单</div>
          ) : (
            getPendingRequisitions().map((req) => (
              <div
                key={req.id}
                className="requisition-item"
                onClick={() => router.navigate({ to: '/requisitions/$id', params: { id: String(req.id) } })}
              >
                <div className="requisition-info">
                  <div className="req-no">{req.requisition_no}</div>
                  <div className="req-meta">
                    创建人: {req.creator_name} · {req.import_source || '手动创建'} · {new Date(req.created_at).toLocaleString('zh-CN')}
                  </div>
                </div>
                <div className="requisition-right">
                  {req.is_overdue ? <span className="overdue-badge">已逾期</span> : null}
                  {req.has_diff ? <span className="diff-badge">有差异</span> : null}
                  <span
                    className="status-badge"
                    style={{
                      background: statusColorMap[req.status] + '20',
                      color: statusColorMap[req.status],
                    }}
                  >
                    {statusLabelMap[req.status]}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="queue-section">
        <div className="queue-header">
          <h3>
            <span style={{ color: '#ef4444' }}>❌</span>
            核验失败
            <span className="count-badge">{getFailedRequisitions().length}</span>
          </h3>
        </div>
        <div className="queue-list">
          {getFailedRequisitions().length === 0 ? (
            <div className="empty-state">暂无核验失败申领单</div>
          ) : (
            getFailedRequisitions().map((req) => (
              <div
                key={req.id}
                className="requisition-item"
                onClick={() => router.navigate({ to: '/requisitions/$id', params: { id: String(req.id) } })}
              >
                <div className="requisition-info">
                  <div className="req-no">{req.requisition_no}</div>
                  <div className="req-meta">
                    创建人: {req.creator_name} · {new Date(req.created_at).toLocaleString('zh-CN')}
                  </div>
                </div>
                <div className="requisition-right">
                  <span
                    className="status-badge"
                    style={{
                      background: statusColorMap[req.status] + '20',
                      color: statusColorMap[req.status],
                    }}
                  >
                    {statusLabelMap[req.status]}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="queue-section">
        <div className="queue-header">
          <h3>
            <span style={{ color: '#22c55e' }}>✅</span>
            核验完成
            <span className="count-badge">{getCompletedRequisitions().length}</span>
          </h3>
        </div>
        <div className="queue-list">
          {getCompletedRequisitions().length === 0 ? (
            <div className="empty-state">暂无核验完成申领单</div>
          ) : (
            getCompletedRequisitions().map((req) => (
              <div
                key={req.id}
                className="requisition-item"
                onClick={() => router.navigate({ to: '/requisitions/$id', params: { id: String(req.id) } })}
              >
                <div className="requisition-info">
                  <div className="req-no">{req.requisition_no}</div>
                  <div className="req-meta">
                    创建人: {req.creator_name} · {new Date(req.updated_at).toLocaleString('zh-CN')}
                  </div>
                </div>
                <div className="requisition-right">
                  <span
                    className="status-badge"
                    style={{
                      background: statusColorMap[req.status] + '20',
                      color: statusColorMap[req.status],
                    }}
                  >
                    {statusLabelMap[req.status]}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
