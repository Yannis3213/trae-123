import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { apiGet } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { StatusBadge } from '../components/StatusBadge';
import { AlertBadge } from '../components/AlertBadge';
import { CreateFormModal } from '../components/CreateFormModal';
import { BatchExceptionModal } from '../components/BatchExceptionModal';
import type { CalibrationForm, CalibrationStatus, AlertLevel, PaginatedResponse } from '@shared/types';
import { ALERT_COLORS } from '@shared/types';

const STATUS_OPTIONS: Array<CalibrationStatus | '全部'> = ['全部', '待确认', '异常', '已复查'];
const ALERT_OPTIONS: Array<AlertLevel | '全部'> = ['全部', '正常', '缺材料', '逾期', '退回补正', '状态冲突'];

const PAGE_SIZE = 10;

const ALERT_BORDER_COLORS: Record<AlertLevel, string> = {
  '正常': 'border-l-primary-500',
  '缺材料': 'border-l-warning-500',
  '逾期': 'border-l-red-500',
  '退回补正': 'border-l-orange-500',
  '状态冲突': 'border-l-purple-500',
};

export function CalibrationList() {
  const { role } = useAuth();
  const [forms, setForms] = useState<CalibrationForm[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<CalibrationStatus | '全部'>('全部');
  const [alertFilter, setAlertFilter] = useState<AlertLevel | '全部'>('全部');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchForms();
  }, [page, statusFilter, alertFilter, search]);

  async function fetchForms() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('pageSize', String(PAGE_SIZE));
      if (statusFilter !== '全部') params.set('status', statusFilter);
      if (alertFilter !== '全部') params.set('alertLevel', alertFilter);
      if (search) params.set('search', search);

      const data = await apiGet<PaginatedResponse<CalibrationForm>>(`/api/calibrations?${params}`);
      setForms(data.list);
      setTotal(data.total);
    } catch {
      setForms([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === forms.length && forms.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(forms.map((f) => f.id)));
    }
  }

  function handleCardClick(id: number) {
    location.href = `/calibration/${id}`;
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div>
      <div class="flex items-center justify-between mb-6">
        <h2 class="text-xl font-bold text-slate-800">校准单列表</h2>
        {role === 'collector' && (
          <button class="btn-primary" onClick={() => setShowCreateModal(true)}>
            + 新建校准单
          </button>
        )}
      </div>

      <div class="card-base p-4 mb-4">
        <div class="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter((e.target as HTMLSelectElement).value as CalibrationStatus | '全部'); setPage(1); }}
            class="select-base"
          >
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>状态: {s}</option>)}
          </select>

          <select
            value={alertFilter}
            onChange={(e) => { setAlertFilter((e.target as HTMLSelectElement).value as AlertLevel | '全部'); setPage(1); }}
            class="select-base"
          >
            {ALERT_OPTIONS.map((a) => <option key={a} value={a}>告警: {a}</option>)}
          </select>

          <input
            type="text"
            value={search}
            onInput={(e) => { setSearch((e.target as HTMLInputElement).value); setPage(1); }}
            placeholder="搜索设备名称/单号..."
            class="input-base max-w-xs"
          />
        </div>
      </div>

      {loading ? (
        <div class="text-center py-12 text-slate-400">加载中...</div>
      ) : forms.length === 0 ? (
        <div class="text-center py-12 text-slate-400">暂无数据</div>
      ) : (
        <div class="space-y-3">
          {forms.map((form) => (
            <div
              key={form.id}
              class={`card-base border-l-4 ${ALERT_BORDER_COLORS[form.alertLevel]} hover:shadow-md transition-shadow cursor-pointer`}
              onClick={() => handleCardClick(form.id)}
            >
              <div class="p-4 flex items-center gap-4">
                <input
                  type="checkbox"
                  checked={selectedIds.has(form.id)}
                  onClick={(e) => e.stopPropagation()}
                  onInput={(e) => toggleSelect(form.id)}
                  class="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                />
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-3 mb-1">
                    <span class="font-medium text-slate-800">{form.formNo}</span>
                    <StatusBadge status={form.status} />
                    <AlertBadge level={form.alertLevel} />
                  </div>
                  <div class="text-sm text-slate-600">{form.equipmentName}</div>
                  <div class="flex items-center gap-4 mt-1 text-xs text-slate-400">
                    <span>负责人: {form.responsiblePersonName}</span>
                    <span>截止日期: {form.deadline}</span>
                    {(form.auditCount ?? 0) > 0 && <span>审计: {form.auditCount}条</span>}
                    {(form.exceptionCount ?? 0) > 0 && <span>异常: {form.exceptionCount}条</span>}
                  </div>
                  {form.latestExceptionReason && (
                    <div class="text-xs text-red-500 mt-1 truncate">最新异常: {form.latestExceptionReason}</div>
                  )}
                  {form.latestReassignContent && (
                    <div class="text-xs text-slate-500 mt-1 truncate">
                      责任流转: {form.latestReassignContent}
                    </div>
                  )}
                  {form.actionHint && (
                    <div class="text-xs text-amber-600 mt-1 truncate">不可办理: {form.actionHint}</div>
                  )}
                  {form.status === '已复查' && (
                    <div class="text-xs text-slate-400 mt-1">已复查完成，不可操作</div>
                  )}
                </div>
                <span class="text-slate-300">›</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div class="flex items-center justify-between mt-6">
          <div class="text-sm text-slate-500">
            共 {total} 条，第 {page}/{totalPages} 页
          </div>
          <div class="flex items-center gap-2">
            <button
              class="btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              上一页
            </button>
            <button
              class="btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div class="fixed bottom-0 left-60 right-0 bg-white border-t border-slate-200 px-6 py-3 flex items-center justify-between shadow-lg z-50">
          <div class="flex items-center gap-3">
            <input
              type="checkbox"
              checked={selectedIds.size === forms.length && forms.length > 0}
              onInput={toggleSelectAll}
              class="w-4 h-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
            />
            <span class="text-sm text-slate-600">已选择 {selectedIds.size} 项</span>
          </div>
          <div class="flex items-center gap-2">
            <button class="btn-danger" onClick={() => setShowBatchModal(true)}>
              批量标记异常
            </button>
            <button class="btn-secondary" onClick={() => setSelectedIds(new Set())}>
              取消选择
            </button>
          </div>
        </div>
      )}

      {showCreateModal && (
        <CreateFormModal
          onClose={() => setShowCreateModal(false)}
          onCreated={() => { setShowCreateModal(false); fetchForms(); }}
        />
      )}

      {showBatchModal && (
        <BatchExceptionModal
          ids={Array.from(selectedIds)}
          onClose={() => setShowBatchModal(false)}
          onDone={() => { setShowBatchModal(false); setSelectedIds(new Set()); fetchForms(); }}
        />
      )}
    </div>
  );
}
