'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  FileEdit,
  CheckSquare,
  BookCheck,
  ShieldCheck,
} from 'lucide-react';
import FilterBar, { type FilterState } from '@/components/FilterBar';
import DocTable from '@/components/DocTable';
import BatchActionModal, { type BatchAction } from '@/components/BatchActionModal';
import { useRole } from '@/lib/role-context';
import { fetchDocs, batchProcess } from '@/lib/api';
import type {
  BudgetAdjustment,
  PaginatedResponse,
  RoleEnum,
  WarningStatus,
  StatusEnum,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const batchActionsByRole: Record<RoleEnum, BatchAction[]> = {
  budget_adjuster: ['adjust'],
  dept_confirmer: ['dept-confirm'],
  registrar: ['register'],
  admin: ['adjust', 'dept-confirm', 'register', 'approve'],
};

const actionIcons: Record<BatchAction, typeof FileEdit> = {
  adjust: FileEdit,
  'dept-confirm': CheckSquare,
  register: BookCheck,
  approve: ShieldCheck,
};

const actionLabels: Record<BatchAction, string> = {
  adjust: '批量调整',
  'dept-confirm': '批量确认',
  register: '批量登记',
  approve: '批量审批',
};

export default function DocsListPage() {
  const searchParams = useSearchParams();
  const { currentRole } = useRole();
  const [data, setData] = useState<PaginatedResponse<BudgetAdjustment> | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [filter, setFilter] = useState<FilterState>(() => {
    const s = searchParams.get('status') as StatusEnum;
    const w = searchParams.get('warning') as WarningStatus;
    return {
      statuses: s ? [s] : [],
      department: searchParams.get('department') || '',
      keyword: searchParams.get('keyword') || '',
      warning: w,
    };
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        page,
        page_size: pageSize,
        statuses: filter.statuses.join(',') || undefined,
        department: filter.department || undefined,
        keyword: filter.keyword || undefined,
        warning: filter.warning,
      };
      const res = await fetchDocs(params);
      setData(res);
    } catch (err: any) {
      console.error(err);
      setData({ items: [], total: 0, page, page_size: pageSize });
    } finally {
      setLoading(false);
    }
  }, [page, filter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [filter]);

  const totalPages = data ? Math.ceil(data.total / pageSize) : 0;

  const handleBatchConfirm = async (req: any) => {
    try {
      const res = await batchProcess(req);
      await load();
      setSelected([]);
      return res;
    } catch (err: any) {
      alert(err.message || '批量处理失败');
      throw err;
    }
  };

  const availableActions = batchActionsByRole[currentRole];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">预算调整单</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            共 <span className="font-semibold text-primary-600">{data?.total ?? 0}</span> 条记录
          </p>
        </div>
        <button
          onClick={() => load()}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors"
        >
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          刷新
        </button>
      </div>

      <FilterBar
        value={filter}
        onChange={(v) => setFilter(v)}
        onSearch={load}
      />

      {selected.length > 0 && availableActions.length > 0 && (
        <div className="bg-white rounded-xl border border-primary-200 shadow-sm p-4 flex items-center justify-between bg-gradient-to-r from-primary-50/60 to-white">
          <div className="flex items-center gap-3 text-sm">
            <div className="w-8 h-8 rounded-lg bg-primary-600 text-white flex items-center justify-center">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <span className="font-semibold text-primary-700">
                已选 {selected.length} 条
              </span>
              <span className="text-gray-500 ml-2">请选择批量操作</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {availableActions.map((a) => {
              const Icon = actionIcons[a];
              return (
                <button
                  key={a}
                  onClick={() => setBatchOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors shadow-sm"
                >
                  <Icon className="h-4 w-4" />
                  {actionLabels[a]}
                </button>
              );
            })}
            <button
              onClick={() => setSelected([])}
              className="px-3 py-2 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              取消选择
            </button>
          </div>
        </div>
      )}

      <DocTable
        items={data?.items ?? []}
        loading={loading}
        selectable={availableActions.length > 0}
        selectedIds={selected}
        onSelectChange={setSelected}
      />

      {totalPages > 0 && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3 flex items-center justify-between">
          <div className="text-xs text-gray-500">
            第 {page} / {totalPages} 页
          </div>
          <div className="flex items-center gap-1">
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage(1)}
              className="p-2 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="首页"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-2 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="上一页"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
              let p;
              const start = Math.max(1, Math.min(page - 2, totalPages - 4));
              p = start + i;
              if (p > totalPages) return null;
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  disabled={loading}
                  className={cn(
                    'h-8 min-w-8 px-2.5 rounded-lg text-sm font-medium transition-colors',
                    page === p
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'text-gray-600 hover:bg-gray-100'
                  )}
                >
                  {p}
                </button>
              );
            })}
            <button
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-2 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="下一页"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              disabled={page >= totalPages || loading}
              onClick={() => setPage(totalPages)}
              className="p-2 rounded-lg text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="末页"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <BatchActionModal
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        selectedIds={selected}
        currentRole={currentRole}
        onConfirm={handleBatchConfirm}
      />
    </div>
  );
}
