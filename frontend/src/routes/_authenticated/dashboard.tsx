import React, { useEffect, useState } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Requisition, statusLabelMap, statusColorMap, statusGroupMap } from '../../types';

export const Route = createFileRoute('/_authenticated/dashboard')({
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [counts, setCounts] = useState({ pending: 0, failed: 0, completed: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await api.getRequisitions();
      setRequisitions(data.items || []);
      setCounts(data.counts || { pending: 0, failed: 0, completed: 0 });
    } catch (err: any) {
      console.error('加载失败:', err);
    } finally {
      setLoading(false);
    }
  };

  const pendingItems = requisitions.filter((r) => statusGroupMap[r.status] === 'pending');
  const failedItems = requisitions.filter((r) => statusGroupMap[r.status] === 'failed');
  const completedItems = requisitions.filter((r) => statusGroupMap[r.status] === 'completed');

  const canCreate = user?.role === 'optometrist';

  const goToDetail = (id: number) => {
    navigate({ to: '/requisitions/$id', params: { id: String(id) } });
  };

  const renderRequisitionItem = (req: Requisition) => (
    <div
      key={req.id}
      className="requisition-item"
      onClick={() => goToDetail(req.id)}
    >
      <div className="requisition-info">
        <div className="req-no">{req.requisition_no}</div>
        <div className="req-meta">
          创建人：{req.creator_name} · {req.created_at?.slice(0, 10)}
          {req.current_handler && ` · 当前处理：${req.current_handler}`}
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
          {req.status_label || statusLabelMap[req.status]}
        </span>
      </div>
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">耗材申领单队列</h1>
        {canCreate && (
          <Link to="/requisitions/new" className="btn btn-primary" style={{ textDecoration: 'none' }}>
            + 新建申领单
          </Link>
        )}
      </div>

      {loading ? (
        <div className="page-loading">加载中...</div>
      ) : (
        <>
          <div className="dashboard-stats">
            <div className="stat-card pending">
              <div className="stat-label">待核验 / 处理中</div>
              <div className="stat-value">{counts.pending}</div>
            </div>
            <div className="stat-card failed">
              <div className="stat-label">核验失败</div>
              <div className="stat-value">{counts.failed}</div>
            </div>
            <div className="stat-card completed">
              <div className="stat-label">核验完成</div>
              <div className="stat-value">{counts.completed}</div>
            </div>
          </div>

          <div className="queue-section">
            <div className="queue-header">
              <h3>
                待核验 <span className="count-badge">{pendingItems.length}</span>
              </h3>
            </div>
            {pendingItems.length === 0 ? (
              <div className="empty-state">暂无待处理申领单</div>
            ) : (
              pendingItems.map(renderRequisitionItem)
            )}
          </div>

          <div className="queue-section">
            <div className="queue-header">
              <h3>
                核验失败 <span className="count-badge">{failedItems.length}</span>
              </h3>
            </div>
            {failedItems.length === 0 ? (
              <div className="empty-state">暂无核验失败申领单</div>
            ) : (
              failedItems.map(renderRequisitionItem)
            )}
          </div>

          <div className="queue-section">
            <div className="queue-header">
              <h3>
                核验完成 <span className="count-badge">{completedItems.length}</span>
              </h3>
            </div>
            {completedItems.length === 0 ? (
              <div className="empty-state">暂无已完成申领单</div>
            ) : (
              completedItems.map(renderRequisitionItem)
            )}
          </div>
        </>
      )}
    </div>
  );
}
