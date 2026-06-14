'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { ScheduleRecord, STATUS_LABELS, URGENCY_LABELS, URGENCY_COLORS, STATUS_COLORS } from '@/lib/types';
import { useUser } from '../UserContext';

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'pending_confirm', label: '待确认' },
  { value: 'pending_review', label: '待审核' },
  { value: 'exception', label: '异常' },
  { value: 'rechecked', label: '已复查' },
  { value: 'archived', label: '已归档' },
];

const URGENCY_OPTIONS = [
  { value: '', label: '全部紧急度' },
  { value: 'normal', label: '正常' },
  { value: 'warning', label: '临期' },
  { value: 'overdue', label: '逾期' },
];

function formatDate(dateStr: string | null) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusTagClass(status: string) {
  const map: Record<string, string> = {
    draft: 'tag-gray',
    pending_confirm: 'tag-blue',
    pending_review: 'tag-purple',
    exception: 'tag-red',
    rechecked: 'tag-orange',
    archived: 'tag-green',
  };
  return map[status] || 'tag-gray';
}

export default function RecordsListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useUser();

  const [records, setRecords] = useState<ScheduleRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState<string | null>(null);
  const [batchOpinion, setBatchOpinion] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);

  const [filters, setFilters] = useState({
    status: searchParams.get('status') || '',
    urgency: searchParams.get('urgency') || '',
    store_name: searchParams.get('store_name') || '',
    schedule_month: searchParams.get('schedule_month') || '',
    page: parseInt(searchParams.get('page') || '1'),
    page_size: parseInt(searchParams.get('page_size') || '10'),
  });

  const loadRecords = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.listRecords(filters);
      setRecords(data.items);
      setTotal(data.total);
      setSelectedIds(new Set());
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords, currentUser]);

  const updateFilters = (updates: Partial<typeof filters>) => {
    const newFilters = { ...filters, ...updates, page: 1 };
    setFilters(newFilters);
    const params = new URLSearchParams();
    Object.entries(newFilters).forEach(([k, v]) => {
      if (v !== '' && v !== undefined && v !== null) {
        params.set(k, String(v));
      }
    });
    router.push(`/records?${params.toString()}`);
  };

  const toggleSelect = (id: number) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === records.length && records.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(records.map(r => r.id)));
    }
  };

  const handleBatchAction = async (action: string) => {
    setShowBatchModal(action);
    setBatchOpinion('');
  };

  const executeBatchAction = async () => {
    if (selectedIds.size === 0) return;
    try {
      setBatchLoading(true);
      const results = await api.batchAction({
        record_ids: Array.from(selectedIds),
        action: showBatchModal || '',
        opinion: batchOpinion,
      });
      const resultParam = encodeURIComponent(JSON.stringify(results));
      router.push(`/batch-result?results=${resultParam}&action=${showBatchModal}`);
    } catch (err: any) {
      alert(err.message || '批量操作失败');
    } finally {
      setBatchLoading(false);
      setShowBatchModal(null);
    }
  };

  const totalPages = Math.ceil(total / filters.page_size);

  const canCreate = currentUser?.role === 'store_manager' || currentUser?.role === 'registrar';

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">排班记录</h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          {canCreate && (
            <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
              + 新建记录
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="filter-bar">
          <div className="filter-item">
            <span className="filter-label">状态:</span>
            <select
              className="filter-select"
              value={filters.status}
              onChange={(e) => updateFilters({ status: e.target.value })}
            >
              {STATUS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div className="filter-item">
            <span className="filter-label">紧急度:</span>
            <select
              className="filter-select"
              value={filters.urgency}
              onChange={(e) => updateFilters({ urgency: e.target.value })}
            >
              {URGENCY_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div className="filter-item">
            <span className="filter-label">门店:</span>
            <input
              type="text"
              className="filter-input"
              placeholder="输入门店名称"
              value={filters.store_name}
              onChange={(e) => updateFilters({ store_name: e.target.value })}
            />
          </div>
          <div className="filter-item">
            <span className="filter-label">月份:</span>
            <input
              type="text"
              className="filter-input"
              placeholder="如 2026-06"
              value={filters.schedule_month}
              onChange={(e) => updateFilters({ schedule_month: e.target.value })}
            />
          </div>
          <button className="btn btn-sm" onClick={() => {
            setFilters({ status: '', urgency: '', store_name: '', schedule_month: '', page: 1, page_size: 10 });
            router.push('/records');
          }}>
            重置
          </button>
        </div>

        {selectedIds.size > 0 && (
          <div className="actions-bar">
            <span className="text-muted" style={{ marginRight: '8px' }}>
              已选 {selectedIds.size} 项
            </span>
            {currentUser?.role === 'registrar' && (
              <button className="btn btn-sm btn-primary" onClick={() => handleBatchAction('submit')}>
                批量提交
              </button>
            )}
            {(currentUser?.role === 'supervisor' || currentUser?.role === 'reviewer') && (
              <button className="btn btn-sm btn-danger" onClick={() => handleBatchAction('return')}>
                批量退回
              </button>
            )}
            {(currentUser?.role === 'reviewer' || currentUser?.role === 'headquarters_ops') && (
              <button className="btn btn-sm btn-success" onClick={() => handleBatchAction('archive')}>
                批量归档
              </button>
            )}
            {(currentUser?.role === 'operations_supervisor' || currentUser?.role === 'headquarters_ops') && (
              <button className="btn btn-sm btn-warning" onClick={() => handleBatchAction('overdue_process')}>
                逾期批量推进
              </button>
            )}
            <button className="btn btn-sm" onClick={() => setSelectedIds(new Set())}>
              取消选择
            </button>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <p>加载中...</p>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th className="checkbox-cell">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === records.length && records.length > 0}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th>记录编号</th>
                  <th>门店名称</th>
                  <th>排班月份</th>
                  <th>班次数量</th>
                  <th>考勤数量</th>
                  <th>状态</th>
                  <th>紧急度</th>
                  <th>当前处理人</th>
                  <th>截止时间</th>
                  <th>创建人</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {records.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="empty">暂无数据</td>
                  </tr>
                ) : (
                  records.map(record => (
                  <tr key={record.id}>
                    <td className="checkbox-cell">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(record.id)}
                        onChange={() => toggleSelect(record.id)}
                      />
                    </td>
                    <td>
                      <Link href={`/records/${record.id}`}>
                        {record.record_no}
                      </Link>
                    </td>
                    <td>{record.store_name}</td>
                    <td>{record.schedule_month}</td>
                    <td>{record.shift_count}</td>
                    <td>{record.attendance_count}</td>
                    <td>
                      <span className={`tag ${getStatusTagClass(record.status)}`}>
                        {STATUS_LABELS[record.status] || record.status}
                      </span>
                    </td>
                    <td>
                      <span style={{ color: URGENCY_COLORS[record.urgency_level] }}>
                        {URGENCY_LABELS[record.urgency_level]}
                      </span>
                    </td>
                    <td>{record.current_handler_name || '-'}</td>
                    <td>{formatDate(record.deadline)}</td>
                    <td>{record.created_by_name}</td>
                    <td>
                      <Link href={`/records/${record.id}`}>查看详情</Link>
                    </td>
                  </tr>
                ))
              )}
              </tbody>
            </table>

            <div className="pagination">
              <button
                className="page-btn"
                disabled={filters.page <= 1}
                onClick={() => updateFilters({ page: filters.page - 1 })}
              >
                上一页
              </button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const pageNum = i + 1;
                return (
                  <button
                    key={pageNum}
                    className={`page-btn ${pageNum === filters.page ? 'active' : ''}`}
                    onClick={() => updateFilters({ page: pageNum })}
                  >
                    {pageNum}
                  </button>
                );
              })}
              <button
                className="page-btn"
                disabled={filters.page >= totalPages}
                onClick={() => updateFilters({ page: filters.page + 1 })}
              >
                下一页
              </button>
              <span className="text-muted" style={{ marginLeft: '12px' }}>
                共 {total} 条
              </span>
            </div>
          </>
        )}
      </div>

      {showCreateModal && (
        <CreateRecordModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
          setShowCreateModal(false);
          loadRecords();
        }}
        />
      )}

      {showBatchModal && (
        <div className="modal-overlay" onClick={() => !batchLoading ? null : setShowBatchModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                批量{showBatchModal === 'submit' ? '提交' : showBatchModal === 'return' ? '退回' : showBatchModal === 'archive' ? '归档' : '处理'}
              </div>
              <button className="modal-close" onClick={() => setShowBatchModal(null)} disabled={batchLoading ? undefined : () => setShowBatchModal(null)}>×</button>
            </div>
            <div className="modal-body">
              <p>确定要对选中的 {selectedIds.size} 条记录执行批量操作吗？</p>
              <div className="form-item mt-md">
                <label className="form-label">意见备注</label>
                <textarea
                  className="form-textarea"
                  placeholder="请输入意见"
                  value={batchOpinion}
                  onChange={e => setBatchOpinion(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowBatchModal(null)} disabled={batchLoading}>取消</button>
              <button className="btn btn-primary" onClick={executeBatchAction} disabled={batchLoading}>
                {batchLoading ? '处理中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateRecordModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [formData, setFormData] = useState({
    store_name: '',
    schedule_month: '',
    shift_count: 0,
    shift_evidence: '',
    attendance_count: 0,
    attendance_evidence: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.store_name || !formData.schedule_month) {
      setError('请填写门店名称和排班月份');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      await api.createRecord(formData);
      onSuccess();
    } catch (err: any) {
      setError(err.message || '创建失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">新建排班记录</div>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-item">
              <label className="form-label">门店名称 *</label>
              <input
                type="text"
                className="form-input"
                value={formData.store_name}
                onChange={e => setFormData({ ...formData, store_name: e.target.value })}
                placeholder="请输入门店名称"
              />
            </div>
            <div className="form-item">
              <label className="form-label">排班月份 *</label>
              <input
                type="text"
                className="form-input"
                value={formData.schedule_month}
                onChange={e => setFormData({ ...formData, schedule_month: e.target.value })}
                placeholder="如 2026-06"
              />
            </div>
            <div className="form-row">
              <div className="form-item">
                <label className="form-label">班次数量</label>
                <input
                  type="number"
                  className="form-input"
                  value={formData.shift_count}
                  onChange={e => setFormData({ ...formData, shift_count: parseInt(e.target.value) || 0 })}
                  min="0"
                />
              </div>
              <div className="form-item">
                <label className="form-label">考勤数量</label>
                <input
                  type="number"
                  className="form-input"
                  value={formData.attendance_count}
                  onChange={e => setFormData({ ...formData, attendance_count: parseInt(e.target.value) || 0 })}
                  min="0"
                />
              </div>
            </div>
            <div className="form-item">
              <label className="form-label">班次排班证据</label>
              <input
                type="text"
                className="form-input"
                value={formData.shift_evidence}
                onChange={e => setFormData({ ...formData, shift_evidence: e.target.value })}
                placeholder="排班表文件名等"
              />
            </div>
            <div className="form-item">
              <label className="form-label">考勤确认证据</label>
              <input
                type="text"
                className="form-input"
                value={formData.attendance_evidence}
                onChange={e => setFormData({ ...formData, attendance_evidence: e.target.value })}
                placeholder="考勤确认单文件名等"
              />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose} disabled={loading}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '创建中...' : '创建'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
