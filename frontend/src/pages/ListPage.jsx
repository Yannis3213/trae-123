import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  request, STATUS_LABELS, STATUS_COLORS, ROLE_LABELS,
  PRIORITY_LABELS, PRIORITY_COLORS, EXCEPTION_LABELS, formatDateTime,
} from '../api.js';

export default function ListPage({ currentUser, showToast }) {
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({ status: '', priority: '', keyword: '', mine: '1' });
  const [selectedIds, setSelectedIds] = useState([]);
  const [batchAction, setBatchAction] = useState(null);
  const [batchResult, setBatchResult] = useState(null);

  const fetchData = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams(filters).toString();
      const [listData, statsData] = await Promise.all([
        request(`/api/budget-adjustments?${qs}`),
        request('/api/stats/summary'),
      ]);
      setList(listData.list || []);
      setStats(statsData);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [currentUser, filters]);

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === list.length) setSelectedIds([]);
    else setSelectedIds(list.map(x => x.id));
  };

  const getAvailableActions = () => {
    if (!currentUser || !selectedIds.length) return [];
    const actions = [];
    if (currentUser.role === 'requester') {
      const canSubmit = list.some(x => selectedIds.includes(x.id) && ['draft', 'returned'].includes(x.status));
      if (canSubmit) actions.push({ key: 'submit', label: '提交' });
      const canResubmit = list.some(x => selectedIds.includes(x.id) && x.status === 'returned');
      if (canResubmit) actions.push({ key: 'resubmit', label: '重新提交' });
    }
    if (currentUser.role === 'accountant') {
      const canConfirm = list.some(x => selectedIds.includes(x.id) && ['submitted', 'resubmitted'].includes(x.status) && x.current_handler_id === currentUser.id);
      if (canConfirm) actions.push({ key: 'confirm', label: '部门确认' });
      const canReturn = list.some(x => selectedIds.includes(x.id) && ['submitted', 'resubmitted'].includes(x.status));
      if (canReturn) actions.push({ key: 'return', label: '退回' });
    }
    if (currentUser.role === 'manager') {
      const canApprove = list.some(x => selectedIds.includes(x.id) && x.status === 'dept_confirmed' && x.current_handler_id === currentUser.id);
      if (canApprove) actions.push({ key: 'approve', label: '审批通过' });
      const canEffect = list.some(x => selectedIds.includes(x.id) && x.status === 'approved');
      if (canEffect) actions.push({ key: 'effect', label: '确认生效' });
      const canReturn = list.some(x => selectedIds.includes(x.id) && ['submitted', 'resubmitted', 'dept_confirmed'].includes(x.status));
      if (canReturn) actions.push({ key: 'return', label: '退回' });
    }
    return actions;
  };

  const doBatchAction = async (action) => {
    const needReturnReason = action === 'return';
    if (needReturnReason) {
      const reason = prompt('请填写退回原因（必填）：');
      if (!reason) return;
      try {
        const res = await request('/api/budget-adjustments/batch-action', {
          method: 'POST',
          body: JSON.stringify({ ids: selectedIds, action, return_reason: reason }),
        });
        setBatchResult(res);
        showToast(`批量${action}完成：成功 ${res.success} 条，失败 ${res.failed} 条`, res.failed ? 'info' : 'success');
        setSelectedIds([]);
        fetchData();
      } catch (e) {
        showToast(e.message, 'error');
      }
    } else {
      try {
        const res = await request('/api/budget-adjustments/batch-action', {
          method: 'POST',
          body: JSON.stringify({ ids: selectedIds, action }),
        });
        setBatchResult(res);
        showToast(`批量${action}完成：成功 ${res.success} 条，失败 ${res.failed} 条`, res.failed ? 'info' : 'success');
        setSelectedIds([]);
        fetchData();
      } catch (e) {
        showToast(e.message, 'error');
      }
    }
  };

  const statCards = [
    { label: '待提交', value: stats.draft || 0, color: '' },
    { label: '已退回', value: stats.returned || 0, color: 'red' },
    { label: '重新提交', value: stats.resubmitted || 0, color: 'orange' },
    { label: '已提交/待确认', value: (stats.submitted || 0) + (stats.resubmitted || 0), color: '' },
    { label: '已确认/待审批', value: stats.dept_confirmed || 0, color: 'purple' },
    { label: '已生效', value: stats.effective || 0, color: 'green' },
  ];

  return (
    <div>
      <div className="page-header">
        <div className="page-title">预算调整单列表</div>
        {currentUser?.role === 'requester' && (
          <button className="btn btn-primary" onClick={() => navigate('/detail/new')}>+ 新建预算调整单</button>
        )}
      </div>

      <div className="stats-grid">
        {statCards.map((s, i) => (
          <div key={i} className={`stat-card ${s.color}`}>
            <div className="stat-label">{s.label}</div>
            <div className="stat-value">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="filter-bar">
          <select
            className="select"
            value={filters.status}
            onChange={e => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">全部状态</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
          <select
            className="select"
            value={filters.priority}
            onChange={e => setFilters({ ...filters, priority: e.target.value })}
          >
            <option value="">全部优先级</option>
            {Object.entries(PRIORITY_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
          <input
            className="input"
            placeholder="搜索单据号/标题/部门"
            value={filters.keyword}
            onChange={e => setFilters({ ...filters, keyword: e.target.value })}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={filters.mine === '1'}
              onChange={e => setFilters({ ...filters, mine: e.target.checked ? '1' : '' })}
            />
            只看我的
          </label>
          <button className="btn btn-sm" onClick={() => { setFilters({ status: '', priority: '', keyword: '', mine: '1' }); }}>重置</button>
        </div>

        {selectedIds.length > 0 && (
          <div style={{ padding: '12px', background: '#e6f4ff', borderRadius: 4, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13 }}>已选择 <strong>{selectedIds.length}</strong> 条</span>
            {getAvailableActions().map(a => (
              <button
                key={a.key}
                className={`btn btn-sm ${a.key === 'return' ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => doBatchAction(a.key)}
              >
                批量{a.label}
              </button>
            ))}
            <button className="btn btn-sm" onClick={() => setSelectedIds([])}>取消选择</button>
          </div>
        )}

        <table>
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input type="checkbox" checked={selectedIds.length === list.length && list.length > 0} onChange={toggleSelectAll} />
              </th>
              <th>单据号</th>
              <th>标题</th>
              <th>部门</th>
              <th>责任人</th>
              <th>优先级</th>
              <th>截止时间</th>
              <th>当前处理人</th>
              <th>状态</th>
              <th>异常</th>
              <th>更新时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={12} className="empty">加载中...</td></tr>}
            {!loading && list.length === 0 && <tr><td colSpan={12} className="empty">暂无数据</td></tr>}
            {list.map(item => (
              <tr key={item.id}>
                <td>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(item.id)}
                    onChange={() => toggleSelect(item.id)}
                  />
                </td>
                <td>
                  <span onClick={() => navigate(`/detail/${item.id}`)} style={{ color: '#1677ff', cursor: 'pointer' }}>
                    {item.doc_no}
                  </span>
                  {item.batch_no && <div style={{ fontSize: 11, color: '#8c8c8c', marginTop: 2 }}>批次: {item.batch_no}</div>}
                </td>
                <td>{item.title}</td>
                <td>{item.department}</td>
                <td>{item.responsible_person}</td>
                <td>
                  <span className="tag priority-tag" style={{ color: PRIORITY_COLORS[item.priority] }}>
                    {PRIORITY_LABELS[item.priority]}
                  </span>
                </td>
                <td>
                  <div>{formatDateTime(item.deadline)}</div>
                  {item.overdue && <span className="tag exception-tag overdue" style={{ marginTop: 4 }}>已逾期</span>}
                </td>
                <td>{item.handler_name || '-'}</td>
                <td>
                  <span className="tag status-tag" style={{ background: STATUS_COLORS[item.status] }}>
                    {STATUS_LABELS[item.status]}
                  </span>
                  {item.version > 1 && <span style={{ marginLeft: 4, fontSize: 11, color: '#8c8c8c' }}>v{item.version}</span>}
                </td>
                <td>
                  {item.exception_tags?.map(t => (
                    <span
                      key={t}
                      className={`tag exception-tag ${t === 'missing_attachment' || t === 'overdue' ? 'missing' : ''}`}
                      style={{ marginRight: 4, marginBottom: 4 }}
                    >
                      {EXCEPTION_LABELS[t] || t}
                    </span>
                  ))}
                </td>
                <td>{formatDateTime(item.updated_at)}</td>
                <td>
                  <div className="row-actions">
                    <button className="btn btn-sm" onClick={() => navigate(`/detail/${item.id}`)}>详情</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {batchResult && (
        <div className="modal-mask" onClick={() => setBatchResult(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <strong>批量处理结果 - {batchResult.batch_no}</strong>
              <span style={{ cursor: 'pointer', color: '#8c8c8c' }} onClick={() => setBatchResult(null)}>×</span>
            </div>
            <div className="modal-body">
              <div className="batch-result">
                <div className="batch-result-item success">
                  <div className="num">{batchResult.success}</div>
                  <div className="txt">成功</div>
                </div>
                <div className="batch-result-item fail">
                  <div className="num">{batchResult.failed}</div>
                  <div className="txt">失败</div>
                </div>
              </div>
              <div className="section-title">逐条明细</div>
              <div className="result-detail-list">
                {batchResult.results.map((r, i) => (
                  <div key={i} className={`row ${r.success ? 'success' : 'fail'}`}>
                    <div style={{ flex: 1 }}>
                      {r.doc_no || r.id || '未知单据'}
                    </div>
                    <div className="status-col" style={{ fontWeight: 500 }}>
                      {r.success ? '✓ 成功' : `✗ ${r.error_message || '失败'}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setBatchResult(null)}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
