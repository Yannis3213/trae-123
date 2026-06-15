import React, { useEffect, useState } from 'react';
import { useRole } from '../contexts/RoleContext';
import { getApplications, batchProcess, getWarningQueue } from '../api';

const STATUS_MAP = {
  pending_review: '待审核',
  approved: '审核通过',
  returned: '已退回',
  synchronized: '已同步',
};

const PRIORITY_MAP = {
  normal: '普通',
  urgent: '紧急',
  critical: '特急',
};

export default function BatchProcess({ onRefresh }) {
  const { currentRole, currentHandler } = useRole();
  const [applications, setApplications] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [comment, setComment] = useState('');
  const [results, setResults] = useState(null);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    fetchApplications();
  }, [currentRole, statusFilter]);

  async function fetchApplications() {
    setLoading(true);
    try {
      const params = { role: currentRole };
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

  function getVersionsMap() {
    const map = {};
    for (const app of applications) {
      map[app.id] = app.version;
    }
    return map;
  }

  function deselectAll() {
    setSelectedIds([]);
  }

  function getActions() {
    switch (currentRole) {
      case 'hr_specialist':
        return [{ action: 'submit', label: '批量提交', type: 'primary' }];
      case 'compensation_supervisor':
        return [
          { action: 'approve', label: '批量审核通过', type: 'success' },
          { action: 'return', label: '批量退回', type: 'warning' },
        ];
      case 'hrbp_lead':
        return [
          { action: 'sync', label: '批量同步归档', type: 'primary' },
          { action: 'force_advance_overdue', label: '逾期批量推进', type: 'danger' },
        ];
      default:
        return [];
    }
  }

  async function executeBatch(action) {
    if (selectedIds.length === 0) {
      alert('请先选择至少一条申请');
      return;
    }

    const actionLabel = getActions().find((a) => a.action === action)?.label || action;
    if (!window.confirm(`确定要对选中的 ${selectedIds.length} 条申请执行「${actionLabel}」吗？`)) {
      return;
    }

    setProcessing(true);
    setResults(null);
    try {
      const versionsMap = getVersionsMap();
      const items = selectedIds.map((id) => ({
        application_id: id,
        version: versionsMap[id] ?? 1,
      }));
      const data = await batchProcess({
        items,
        action,
        role: currentRole,
        handler: currentHandler,
        comment,
      });

      const resultList = (data.results || []).map((r) => ({
        application_id: r.application_id,
        employee_name: r.employee_name || '',
        success: r.success,
        message: r.message || '',
      }));

      setResults(resultList);
      setSelectedIds([]);
      fetchApplications();
      if (onRefresh) onRefresh();
    } catch (e) {
      setResults([{ success: false, message: e.message, employee_name: '', application_id: '' }]);
    } finally {
      setProcessing(false);
    }
  }

  const actions = getActions();

  const successCount = results ? results.filter((r) => r.success).length : 0;
  const failCount = results ? results.filter((r) => !r.success).length : 0;

  return (
    <div className="batch-process">
      <div className="batch-toolbar">
        <div className="batch-filter">
          <label>状态筛选: </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="form-select"
          >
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
          <span className="selected-count">已选择 {selectedIds.length} 项 / 共 {applications.length} 项</span>
        </div>
      </div>

      {loading ? (
        <div className="loading-text">加载中...</div>
      ) : (
        <div className="batch-list">
          {applications.length === 0 ? (
            <div className="empty-text">暂无数据</div>
          ) : (
            applications.map((app) => {
              const isOverdue = app.exception_tags && app.exception_tags.includes('overdue');
              const isMissing = app.exception_tags && app.exception_tags.includes('missing_materials');
              return (
                <label key={app.id} className={`batch-item ${isOverdue ? 'batch-item-overdue' : ''}`}>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(app.id)}
                    onChange={() => toggleSelect(app.id)}
                  />
                  <div className="batch-item-info">
                    <div className="batch-item-main">
                      <span className="batch-item-name">{app.employee_name}</span>
                      <span className={`priority-tag priority-${app.priority}`}>
                        {PRIORITY_MAP[app.priority] || app.priority}
                      </span>
                      <span className={`status-tag status-${app.status}`}>
                        {STATUS_MAP[app.status] || app.status}
                      </span>
                    </div>
                    <div className="batch-item-sub">
                      <span>{app.employee_id}</span>
                      <span>{app.department}</span>
                      <span>截止: {app.probation_end_date}</span>
                      <span>处理人: {app.current_handler || '-'}</span>
                      {isOverdue && <span className="batch-tag batch-tag-danger">逾期</span>}
                      {isMissing && <span className="batch-tag batch-tag-warning">缺材料</span>}
                    </div>
                  </div>
                </label>
              );
            })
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
            <button
              key={act.action}
              className={`btn btn-${act.type}`}
              onClick={() => executeBatch(act.action)}
              disabled={processing || selectedIds.length === 0}
            >
              {processing ? '处理中...' : act.label}
            </button>
          ))}
        </div>
      </div>

      {results && (
        <div className="batch-results">
          <div className="batch-results-header">
            <h4>处理结果</h4>
            <div className="batch-results-summary">
              <span className="result-summary success">成功: {successCount}</span>
              <span className="result-summary failure">失败: {failCount}</span>
              <span className="result-summary total">总计: {results.length}</span>
            </div>
          </div>
          <div className="batch-results-list">
            {results.map((r, i) => (
              <div
                key={i}
                className={`batch-result-item ${r.success ? 'result-success' : 'result-failure'}`}
              >
                <div className="result-item-header">
                  <span className={`result-icon ${r.success ? 'icon-success' : 'icon-failure'}`}>
                    {r.success ? 'OK' : 'X'}
                  </span>
                  <span className="result-item-name">
                    {r.employee_name || '未知'}
                    {r.application_id && ` (${r.application_id})`}
                  </span>
                  {r.failure_type && (
                    <span className="result-failure-type">{r.failure_type}</span>
                  )}
                  {r.requested_version > 0 && (
                    <span className="result-version">
                      v{r.requested_version}
                      {!r.success && r.current_version > 0 && ` → 当前v${r.current_version}`}
                      {r.success && r.current_version > 0 && `→v${r.current_version}`}
                    </span>
                  )}
                </div>
                <div className="result-item-message">
                  {r.success ? '操作成功' : r.message}
                </div>
                {r.failure_type && (
                  <div className="result-item-detail">
                    <span className="result-detail-label">失败类型:</span>
                    <span className="result-detail-value">{r.failure_type}</span>
                    {r.requested_version > 0 && (
                      <>
                        <span className="result-detail-label">版本:</span>
                        <span className="result-detail-value">请求 v{r.requested_version} / 当前 v{r.current_version}</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
