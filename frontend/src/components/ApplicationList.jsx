import React, { useEffect, useState } from 'react';
import { useRole } from '../contexts/RoleContext';
import { getApplications } from '../api';

const STATUS_FILTERS = [
  { key: '', label: '全部' },
  { key: 'pending_review', label: '待审核' },
  { key: 'approved', label: '审核通过' },
  { key: 'synchronized', label: '已同步' },
  { key: 'returned', label: '已退回' },
];

const PRIORITY_MAP = {
  normal: { label: '普通', className: 'badge-priority-normal' },
  urgent: { label: '紧急', className: 'badge-priority-urgent' },
  critical: { label: '特急', className: 'badge-priority-critical' },
};

const STATUS_MAP = {
  pending_review: { label: '待审核', className: 'badge-status-pending' },
  approved: { label: '审核通过', className: 'badge-status-approved' },
  synchronized: { label: '已同步', className: 'badge-status-synced' },
  returned: { label: '已退回', className: 'badge-status-returned' },
};

const EXCEPTION_MAP = {
  missing_materials: { label: '缺料', className: 'badge-exception-missing' },
  overdue: { label: '逾期', className: 'badge-exception-overdue' },
  returned: { label: '退回', className: 'badge-exception-returned' },
};

export default function ApplicationList({ onSelect, refreshTrigger }) {
  const { currentRole } = useRole();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 10;

  useEffect(() => {
    fetchApplications();
  }, [currentRole, statusFilter, page, refreshTrigger]);

  useEffect(() => {
    setPage(1);
  }, [currentRole, statusFilter]);

  async function fetchApplications() {
    setLoading(true);
    try {
      const params = { role: currentRole, page, page_size: pageSize };
      if (statusFilter) params.status = statusFilter;
      if (keyword) params.keyword = keyword;
      const data = await getApplications(params);
      setApplications(data.data || []);
      setTotal(data.total || 0);
    } catch (e) {
      console.error('获取申请列表失败:', e);
    } finally {
      setLoading(false);
    }
  }

  function handleSearch() {
    setPage(1);
    fetchApplications();
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') {
      handleSearch();
    }
  }

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="application-list">
      <div className="filter-bar">
        <div className="status-filters">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              className={`filter-btn ${statusFilter === f.key ? 'filter-btn-active' : ''}`}
              onClick={() => setStatusFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="search-bar">
          <input
            type="text"
            placeholder="搜索员工姓名/工号"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={handleKeyDown}
            className="search-input"
          />
          <button className="search-btn" onClick={handleSearch}>搜索</button>
        </div>
      </div>

      {loading ? (
        <div className="loading-text">加载中...</div>
      ) : (
        <>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>员工姓名</th>
                  <th>工号</th>
                  <th>部门</th>
                  <th>岗位</th>
                  <th>试用期截止</th>
                  <th>优先级</th>
                  <th>责任人</th>
                  <th>当前处理人</th>
                  <th>状态</th>
                  <th>异常标签</th>
                </tr>
              </thead>
              <tbody>
                {applications.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="empty-row">暂无数据</td>
                  </tr>
                ) : (
                  applications.map((app) => (
                    <tr key={app.id} className="data-row" onClick={() => onSelect(app.id)}>
                      <td>{app.employee_name}</td>
                      <td>{app.employee_id}</td>
                      <td>{app.department}</td>
                      <td>{app.position}</td>
                      <td>{app.probation_end_date}</td>
                      <td>
                        <span className={`badge ${PRIORITY_MAP[app.priority]?.className || ''}`}>
                          {PRIORITY_MAP[app.priority]?.label || app.priority}
                        </span>
                      </td>
                      <td>{app.responsible_person || '-'}</td>
                      <td>{app.current_handler || '-'}</td>
                      <td>
                        <span className={`badge ${STATUS_MAP[app.status]?.className || ''}`}>
                          {STATUS_MAP[app.status]?.label || app.status}
                        </span>
                      </td>
                      <td>
                        <div className="exception-tags">
                          {(app.exception_tags || []).map((tag, i) => (
                            <span key={i} className={`badge ${EXCEPTION_MAP[tag]?.className || 'badge-exception-other'}`}>
                              {EXCEPTION_MAP[tag]?.label || tag}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <button
                className="page-btn"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                上一页
              </button>
              <span className="page-info">
                第 {page} / {totalPages} 页 (共 {total} 条)
              </span>
              <button
                className="page-btn"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
