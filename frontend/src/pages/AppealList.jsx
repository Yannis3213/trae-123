import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { appealApi } from '../api';
import dayjs from 'dayjs';
import Toast from '../components/Toast';

function AppealList() {
  const navigate = useNavigate();
  const [appeals, setAppeals] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    loadAppeals();
  }, [page, pageSize, statusFilter, keyword]);

  const loadAppeals = async () => {
    setLoading(true);
    try {
      const result = await appealApi.getList({
        status: statusFilter,
        order_no: keyword,
        page,
        pageSize,
      });
      setAppeals(result.data.list);
      setTotal(result.data.total);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const getStatusClass = (status) => {
    switch (status) {
      case '待受理': return 'status-pending';
      case '受理中': return 'type-normal';
      case '驳回补正': return 'status-exception';
      case '已完成': return 'status-completed';
      default: return '';
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  const steps = [
    { label: '提交', status: '待受理' },
    { label: '受理', status: '受理中' },
    { label: '驳回补正', status: '驳回补正' },
    { label: '完成', status: '已完成' },
  ];

  const getStepIndex = (status) => {
    if (status === '已完成') return 3;
    if (status === '驳回补正') return 2;
    if (status === '受理中') return 1;
    return 0;
  };

  return (
    <div>
      <h2 className="page-title">异常申诉列表</h2>

      <div className="card">
        <div className="filter-bar">
          <div className="form-group">
            <label className="form-label">申诉状态</label>
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            >
              <option value="all">全部状态</option>
              <option value="待受理">待受理</option>
              <option value="受理中">受理中</option>
              <option value="驳回补正">驳回补正</option>
              <option value="已完成">已完成</option>
            </select>
          </div>
          <div className="form-group" style={{ flex: 1, minWidth: '200px' }}>
            <label className="form-label">订单号搜索</label>
            <input
              type="text"
              className="form-input"
              placeholder="输入订单号搜索"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setPage(1)}
            />
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>申诉ID</th>
              <th>关联订单</th>
              <th>申诉原因</th>
              <th>状态</th>
              <th>当前阶段</th>
              <th>责任人</th>
              <th>提交人</th>
              <th>提交时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {appeals.map(appeal => (
              <tr key={appeal.id}>
                <td style={{ fontFamily: 'monospace' }}>#{appeal.id}</td>
                <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>
                  {appeal.order_no}
                </td>
                <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {appeal.reason}
                </td>
                <td>
                  <span className={`status-tag ${getStatusClass(appeal.status)}`}>
                    {appeal.status}
                  </span>
                </td>
                <td style={{ fontSize: '13px', color: '#059669' }}>
                  {appeal.current_stage}
                </td>
                <td style={{ fontSize: '13px' }}>
                  {appeal.responsible_person}
                </td>
                <td>{appeal.submitter}</td>
                <td style={{ fontSize: '13px', color: '#6b7280' }}>
                  {dayjs(appeal.created_at).format('YYYY-MM-DD HH:mm')}
                </td>
                <td>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => navigate(`/appeals/${appeal.id}`)}
                  >
                    详情
                  </button>
                </td>
              </tr>
            ))}
            {appeals.length === 0 && (
              <tr><td colSpan={9} className="empty-state">暂无数据</td></tr>
            )}
          </tbody>
        </table>

        <div className="pagination">
          <div className="pagination-info">
            共 {total} 条，第 {page} / {totalPages || 1} 页
          </div>
          <div className="pagination-btns">
            <button
              className="pagination-btn"
              onClick={() => setPage(page - 1)}
              disabled={page <= 1}
            >
              &lt;
            </button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (page <= 3) {
                pageNum = i + 1;
              } else if (page >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = page - 2 + i;
              }
              return (
                <button
                  key={pageNum}
                  className={`pagination-btn ${pageNum === page ? 'active' : ''}`}
                  onClick={() => setPage(pageNum)}
                >
                  {pageNum}
                </button>
              );
            })}
            <button
              className="pagination-btn"
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages}
            >
              &gt;
            </button>
          </div>
        </div>
      </div>

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}

export default AppealList;
