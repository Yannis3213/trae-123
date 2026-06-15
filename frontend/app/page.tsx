'use client';

import React, { useState, useEffect, useCallback } from 'react';
import AppLayout from '../AppLayout';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { MerchantFiling, Statistics, ApiResponse, PaginationData, User } from '@/types';

const stageTabs = [
  { key: '', label: '全部' },
  { key: 'filing', label: '商户备案' },
  { key: 'review', label: '材料审核' },
  { key: 'site_check', label: '现场核查' },
  { key: 'confirm', label: '确认签收' },
];

const roleTabs = [
  { key: '', label: '全部状态' },
  { key: 'pending_sign', label: '待签收' },
  { key: 'reviewing', label: '材料审核中' },
  { key: 'site_checking', label: '现场核查中' },
  { key: 'exception_return', label: '异常回传' },
  { key: 'sign_complete', label: '签收完成' },
];

export default function FilingListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const [filings, setFilings] = useState<MerchantFiling[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage] = useState(20);

  const [activeTab, setActiveTab] = useState(searchParams.get('workflow_stage') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [exceptionOnly, setExceptionOnly] = useState(false);
  const [myTodoOnly, setMyTodoOnly] = useState(false);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [batchAction, setBatchAction] = useState('');
  const [showBatchDialog, setShowBatchDialog] = useState(false);
  const [batchRemark, setBatchRemark] = useState('');
  const [batchApprove, setBatchApprove] = useState(true);
  const [batchReturnReason, setBatchReturnReason] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [availableActions, setAvailableActions] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = {
        page,
        per_page: perPage,
      };
      if (activeTab) params.workflow_stage = activeTab;
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (keyword) params.keyword = keyword;
      if (exceptionOnly) params.has_exception = 'true';
      if (myTodoOnly && user) params.current_handler_id = user.id;

      const res = (await api.filing.list(params)) as ApiResponse<PaginationData<MerchantFiling>>;
      if (res.success && res.data) {
        setFilings(res.data.items);
        setTotal(res.data.total);
      }

      const statRes = (await api.filing.statistics()) as ApiResponse<Statistics>;
      if (statRes.success && statRes.data) {
        setStatistics(statRes.data);
      }
    } finally {
      setLoading(false);
    }
  }, [page, perPage, activeTab, statusFilter, priorityFilter, keyword, exceptionOnly, myTodoOnly, user]);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [loadData, user]);

  useEffect(() => {
    if (!user) return;
    const actions: string[] = [];
    if (user.role === 'community_worker') {
      actions.push('submit');
    }
    if (user.role === 'street_clerk') {
      actions.push('review', 'site_check', 'return');
    }
    if (user.role === 'leader') {
      actions.push('confirm', 'return');
    }
    setAvailableActions(actions);
  }, [user]);

  const getActionLabel = (action: string) => {
    const map: Record<string, string> = {
      submit: '批量提交',
      review: '批量审核材料',
      site_check: '批量现场核查',
      confirm: '批量签收',
      return: '批量退回',
    };
    return map[action] || action;
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(filings.map((f) => f.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    }
  };

  const handleBatchAction = async () => {
    if (!batchAction) return;
    try {
      const data: any = {
        filing_ids: selectedIds,
        action: batchAction,
        remark: batchRemark,
      };
      if (batchAction === 'return') {
        data.approve = false;
        data.return_reason = batchReturnReason;
      } else {
        data.approve = batchApprove;
        if (!batchApprove) {
          data.return_reason = batchReturnReason;
        }
      }

      const res = (await api.batch.process(data)) as ApiResponse<any>;
      if (res.success) {
        setMessage({ type: 'success', text: res.message || '批量操作成功' });
        setShowBatchDialog(false);
        setSelectedIds([]);
        setBatchAction('');
        setBatchRemark('');
        setBatchReturnReason('');
        loadData();
      } else {
        setMessage({ type: 'error', text: res.error || '批量操作失败' });
      }
    } catch (e) {
      setMessage({ type: 'error', text: '操作异常' });
    }

    setTimeout(() => setMessage(null), 3000);
  };

  const totalPages = Math.ceil(total / perPage);

  return (
    <AppLayout>
      <h1 className="page-title">商户备案单列表</h1>
      <p className="page-subtitle">管理街道商户备案单的提交、审核、核查与签收全流程</p>

      {statistics && (
        <div className="stat-cards">
          <div className="stat-card">
            <div className="stat-label">备案单总数</div>
            <div className="stat-value">{statistics.total}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">待我处理</div>
            <div className="stat-value" style={{ color: 'var(--primary)' }}>{statistics.my_todo}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">异常备案</div>
            <div className="stat-value" style={{ color: 'var(--danger)' }}>{statistics.exception_count}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">超时逾期</div>
            <div className="stat-value" style={{ color: 'var(--warning)' }}>{statistics.overdue_count}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">已签收完成</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{statistics.by_status.sign_complete?.count || 0}</div>
          </div>
        </div>
      )}

      <div className="tabs">
        {stageTabs.map((tab) => (
          <button
            key={tab.key}
            className={`tab ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(tab.key);
              setPage(1);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {message && (
        <div className={`alert alert-${message.type}`}>{message.text}</div>
      )}

      <div className="filter-bar">
        <div className="filter-item">
          <span className="filter-label">状态</span>
          <select
            className="filter-input"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">全部</option>
            {roleTabs.filter(t => t.key).map(t => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>
        </div>
        <div className="filter-item">
          <span className="filter-label">优先级</span>
          <select
            className="filter-input"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">全部</option>
            <option value="high">高</option>
            <option value="normal">中</option>
            <option value="low">低</option>
          </select>
        </div>
        <div className="filter-item">
          <span className="filter-label">关键字</span>
          <input
            className="filter-input"
            placeholder="备案号/商户名/统一信用代码"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPage(1);
                loadData();
              }
            }}
          />
        </div>
        <div className="filter-item" style={{ justifyContent: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={exceptionOnly}
              onChange={(e) => setExceptionOnly(e.target.checked)}
            />
            仅异常
          </label>
        </div>
        <div className="filter-item" style={{ justifyContent: 'center' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={myTodoOnly}
              onChange={(e) => setMyTodoOnly(e.target.checked)}
            />
            仅我的待办
          </label>
        </div>
        <div style={{ flex: 1 }} />
        <button className="btn btn-secondary btn-sm" onClick={() => {
          setStatusFilter('');
          setPriorityFilter('');
          setKeyword('');
          setExceptionOnly(false);
          setMyTodoOnly(false);
          setPage(1);
        }}>
          重置
        </button>
        <button className="btn btn-primary btn-sm" onClick={loadData}>查询</button>
      </div>

      <div className="toolbar">
        <div className="toolbar-left">
          {selectedIds.length > 0 && (
            <>
              <span style={{ fontSize: 13, color: 'var(--gray-600)' }}>已选 {selectedIds.length} 项</span>
              <select
                className="filter-input"
                style={{ minWidth: 120 }}
                value={batchAction}
                onChange={(e) => setBatchAction(e.target.value)}
              >
                <option value="">选择批量操作</option>
                {availableActions.map(a => (
                  <option key={a} value={a}>{getActionLabel(a)}</option>
                ))}
              </select>
              <button
                className="btn btn-primary btn-sm"
                disabled={!batchAction}
                onClick={() => setShowBatchDialog(true)}
              >
                执行
              </button>
            </>
          )}
        </div>
        <div className="toolbar-right">
          <button className="btn btn-primary btn-sm" onClick={() => router.push('/batch')}>
            📦 批量导入
          </button>
        </div>
      </div>

      <div className="table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={selectedIds.length === filings.length && filings.length > 0}
                  onChange={handleSelectAll}
                />
              </th>
              <th>备案单号</th>
              <th>商户名称</th>
              <th>类型</th>
              <th>责任人</th>
              <th>优先级</th>
              <th>截止时间</th>
              <th>当前处理人</th>
              <th>工作区</th>
              <th>状态</th>
              <th>异常标签</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={12} style={{ textAlign: 'center', padding: 40, color: 'var(--gray-400)' }}>
                  加载中...
                </td>
              </tr>
            )}
            {!loading && filings.length === 0 && (
              <tr>
                <td colSpan={12}>
                  <div className="empty-state">暂无数据</div>
                </td>
              </tr>
            )}
            {filings.map((f) => (
              <tr key={f.id}>
                <td>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={selectedIds.includes(f.id)}
                    onChange={(e) => handleSelectOne(f.id, e.target.checked)}
                  />
                </td>
                <td>
                  <Link href={`/filing/${f.id}`} style={{ color: 'var(--primary)' }}>
                    {f.filing_no}
                  </Link>
                </td>
                <td>
                  <strong>{f.merchant_name}</strong>
                  <div style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 2 }}>
                    {f.legal_person} · {f.contact_phone}
                  </div>
                </td>
                <td>{f.merchant_type || '-'}</td>
                <td>{f.responsible_person || '-'}</td>
                <td>
                  <span className={`tag tag-priority-${f.priority}`}>{f.priority_name}</span>
                </td>
                <td>
                  <div>{f.deadline?.split(' ')[0] || '-'}</div>
                  {f.deadline && new Date(f.deadline) < new Date() && f.status !== 'sign_complete' && (
                    <span className="tag tag-exception">已逾期</span>
                  )}
                </td>
                <td>{f.current_handler || '-'}</td>
                <td>{f.workflow_stage_name}</td>
                <td>
                  <span className={`status-badge status-${f.status}`}>{f.status_name}</span>
                </td>
                <td>
                  {f.exception_tags.length > 0 ? (
                    f.exception_tags.map((t) => (
                      <span key={t} className="tag tag-exception">{t}</span>
                    ))
                  ) : (
                    <span style={{ color: 'var(--gray-300)' }}>-</span>
                  )}
                </td>
                <td>
                  <div className="action-links">
                    <Link className="action-link" href={`/filing/${f.id}`}>详情</Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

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

      {showBatchDialog && (
        <div className="modal-backdrop" onClick={() => setShowBatchDialog(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{getActionLabel(batchAction)}（{selectedIds.length} 项）</h3>
              <button className="modal-close" onClick={() => setShowBatchDialog(false)}>×</button>
            </div>
            {batchAction !== 'submit' && batchAction !== 'confirm' && (
              <div className="form-group">
                <label className="form-label">处理方式</label>
                <div style={{ display: 'flex', gap: 16 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input type="radio" checked={batchApprove} onChange={() => setBatchApprove(true)} />
                    通过
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input type="radio" checked={!batchApprove} onChange={() => setBatchApprove(false)} />
                    退回
                  </label>
                </div>
              </div>
            )}
            {(!batchApprove || batchAction === 'return') && (
              <div className="form-group">
                <label className="form-label required">退回原因</label>
                <textarea
                  className="form-textarea"
                  value={batchReturnReason}
                  onChange={(e) => setBatchReturnReason(e.target.value)}
                  placeholder="请填写退回原因"
                />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">备注</label>
              <textarea
                className="form-textarea"
                value={batchRemark}
                onChange={(e) => setBatchRemark(e.target.value)}
                placeholder="可填写处理备注"
              />
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowBatchDialog(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleBatchAction}>确认执行</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
