import React, { useEffect, useState } from 'react';
import { useRole } from '../contexts/RoleContext';
import { getApplications, batchProcess } from '../api';

export default function BatchProcess({ onRefresh }) {
  const { currentRole, currentHandler } = useRole();
  const [applications, setApplications] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [comment, setComment] = useState('');
  const [results, setResults] = useState(null);

  useEffect(() => {
    fetchApplications();
  }, [currentRole, statusFilter]);

  async function fetchApplications() {
    setLoading(true);
    try {
      const params = { role: currentRole, page: 1, page_size: 100 };
      if (statusFilter) params.status = statusFilter;
      const data = await getApplications(params);
      setApplications(data.data || []);
    } catch (e) {
      console.error('获取申请列表失败:', e);
    } finally {
      setLoading(false);
    }
  }

  function toggleSelect(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function selectAll() {
    setSelectedIds(applications.map((app) => app.id));
  }

  function deselectAll() {
    setSelectedIds([]);
  }

  function getActions() {
    switch (currentRole) {
      case 'hr_specialist':
        return [{ action: 'submit', label: '批量提交' }];
      case 'compensation_supervisor':
        return [
          { action: 'approve', label: '批量审核通过' },
          { action: 'return', label: '批量退回' },
        ];
      case 'hrbp_lead':
        return [
          { action: 'sync', label: '批量同步归档' },
          { action: 'force_advance_overdue', label: '逾期批量推进' },
        ];
      default:
        return [];
    }
  }

  async function executeBatch(action) {
    if (selectedIds.length === 0) {
      setResults([{ success: false, reason: '请先选择申请' }]);
      return;
    }
    try {
      const data = await batchProcess({
        application_ids: selectedIds,
        action,
        role: currentRole,
        handler: currentHandler,
        comment,
      });
      setResults(
        (data.results || []).map((r) => ({
          application_id: r.application_id,
          employee_name: r.employee_name || '',
          success: r.success,
          message: r.message || '',
        }))
      );
      onRefresh();
      fetchApplications();
      setSelectedIds([]);
    } catch (e) {
      setResults([{ success: false, message: e.message }]);
    }
  }

  const actions = getActions();

  return (
    <div className="batch-process">
      <div className="batch-toolbar">
        <div className="batch-filter">
          <label>状态筛选: </label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="form-select">
            <option value="">全部</option>
            <option value="pending_review">待审核</option>
            <option value="approved">审核通过</option>
            <option value="synchronized">已同步</option>
            <option value="returned">已退回</option>
          </select>
        </div>
        <div className="batch-select-actions">
          <button className="btn btn-secondary btn-sm" onClick={selectAll}>全选</button>
          <button className="btn btn-secondary btn-sm" onClick={deselectAll}>取消全选</button>
          <span className="selected-count">已选择 {selectedIds.length} 项</span>
        </div>
      </div>

      {loading ? (
        <div className="loading-text">加载中...</div>
      ) : (
        <div className="batch-list">
          {applications.length === 0 ? (
            <div className="empty-text">暂无数据</div>
          ) : (
            applications.map((app) => (
              <label key={app.id} className="batch-item">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(app.id)}
                  onChange={() => toggleSelect(app.id)}
                />
                <span className="batch-item-name">{app.employee_name}</span>
                <span className="batch-item-dept">{app.department}</span>
                <span className="batch-item-status">{app.status}</span>
              </label>
            ))
          )}
        </div>
      )}

      <div className="batch-actions">
        <textarea
          placeholder="批量处理意见(可选)"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          className="form-textarea"
          rows="2"
        />
        <div className="batch-action-buttons">
          {actions.map((act) => (
            <button key={act.action} className="btn btn-primary" onClick={() => executeBatch(act.action)}>
              {act.label}
            </button>
          ))}
        </div>
      </div>

      {results && (
        <div className="batch-results">
          <h4>处理结果</h4>
          {results.map((r, i) => (
            <div key={i} className={`batch-result-item ${r.success ? 'result-success' : 'result-failure'}`}>
              {r.application_id ? `[${r.application_id}] ` : ''}
              {r.employee_name ? `${r.employee_name}: ` : ''}
              {r.success ? '成功' : `失败 - ${r.message}`}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
