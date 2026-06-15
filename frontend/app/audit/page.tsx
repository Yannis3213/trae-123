'use client';

import React, { useState, useEffect } from 'react';
import AppLayout from '../AppLayout';
import Link from 'next/link';
import { api } from '@/lib/api';
import { ApiResponse, PaginationData, ProcessingRecord } from '@/types';

export default function AuditPage() {
  const [records, setRecords] = useState<ProcessingRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage] = useState(50);

  const [actionFilter, setActionFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    loadRecords();
  }, [page, actionFilter, startDate, endDate]);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, per_page: perPage };
      if (actionFilter) params.action = actionFilter;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;

      const res = (await api.audit.allTrails(params)) as ApiResponse<PaginationData<ProcessingRecord>>;
      if (res.success && res.data) {
        setRecords(res.data.items);
        setTotal(res.data.total);
      }
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(total / perPage);

  const actions = [
    { key: '', name: '全部' },
    { key: 'submit', name: '提交' },
    { key: 'resubmit', name: '重新提交' },
    { key: 'review', name: '材料审核' },
    { key: 'site_check', name: '现场核查' },
    { key: 'return', name: '退回' },
    { key: 'confirm', name: '确认签收' },
  ];

  return (
    <AppLayout>
      <h1 className="page-title">审计轨迹</h1>
      <p className="page-subtitle">全量操作记录追踪，用于审计商户备案单的全流程处理</p>

      <div className="card">
        <div className="filter-bar">
          <div className="filter-item">
            <span className="filter-label">操作类型</span>
            <select
              className="filter-input"
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
            >
              {actions.map(a => (
                <option key={a.key} value={a.key}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="filter-item">
            <span className="filter-label">开始日期</span>
            <input
              type="date"
              className="filter-input"
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
            />
          </div>
          <div className="filter-item">
            <span className="filter-label">结束日期</span>
            <input
              type="date"
              className="filter-input"
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
            />
          </div>
          <div style={{ flex: 1 }} />
          <button className="btn btn-secondary btn-sm" onClick={() => {
            setActionFilter('');
            setStartDate('');
            setEndDate('');
            setPage(1);
          }}>重置</button>
          <button className="btn btn-primary btn-sm" onClick={loadRecords}>查询</button>
        </div>

        {loading && <div style={{ textAlign: 'center', padding: 20 }}>加载中...</div>}
        {!loading && records.length === 0 && <div className="empty-state">暂无操作记录</div>}

        {records.length > 0 && (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>时间</th>
                  <th>备案单号</th>
                  <th>操作</th>
                  <th>状态变更</th>
                  <th>结果</th>
                  <th>操作人</th>
                  <th>角色</th>
                  <th>备注</th>
                </tr>
              </thead>
              <tbody>
                {records.map(r => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.created_at}</td>
                    <td>
                      <Link href={`/filing/${r.filing_id}`} style={{ color: 'var(--primary)' }}>
                        查看 #{r.filing_id}
                      </Link>
                    </td>
                    <td><strong>{r.action_name}</strong></td>
                    <td>
                      {r.from_status_name && r.to_status_name ? (
                        <span>
                          <span style={{ color: 'var(--gray-400)' }}>{r.from_status_name}</span>
                          <span style={{ margin: '0 6px' }}>→</span>
                          <span>{r.to_status_name}</span>
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td>
                      {r.result === 'success' ? (
                        <span style={{ color: 'var(--success)' }}>成功</span>
                      ) : r.result === 'fail' ? (
                        <span style={{ color: 'var(--danger)' }}>失败</span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td>{r.operator_name}</td>
                    <td>{r.operator_role_name}</td>
                    <td style={{ fontSize: 13, color: 'var(--gray-600)', maxWidth: 300 }}>{r.remark || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="pagination">
            <button className="page-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let p = i + 1;
              if (totalPages > 5) {
                if (page > 3) p = page - 2 + i;
                if (page > totalPages - 2) p = totalPages - 4 + i;
              }
              return (
                <button
                  key={p}
                  className={`page-btn ${page === p ? 'active' : ''}`}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              );
            })}
            <button className="page-btn" disabled={page === totalPages} onClick={() => setPage(page + 1)}>下一页</button>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
