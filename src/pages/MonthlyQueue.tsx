import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { apiGet } from '../hooks/useApi';
import { StatusBadge } from '../components/StatusBadge';
import type { QueueItem, CalibrationStatus } from '@shared/types';

interface QueueResponse {
  items: QueueItem[];
  summary: {
    pending: number;
    exception: number;
    reviewed: number;
    overdueCount: number;
    total: number;
  };
}

const COLUMNS: Array<{ status: CalibrationStatus; label: string; bgColor: string }> = [
  { status: '待确认', label: '待确认', bgColor: 'bg-warning-50 border-warning-200' },
  { status: '异常', label: '异常', bgColor: 'bg-red-50 border-red-200' },
  { status: '已复查', label: '已复查', bgColor: 'bg-primary-50 border-primary-200' },
];

export function MonthlyQueue() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [summary, setSummary] = useState<QueueResponse['summary'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [personFilter, setPersonFilter] = useState('');

  useEffect(() => {
    fetchQueue();
  }, [personFilter]);

  async function fetchQueue() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (personFilter) params.set('responsiblePerson', personFilter);
      const data = await apiGet<QueueResponse>(`/api/queue?${params}`);
      setItems(data.items);
      setSummary(data.summary);
    } catch {
      setItems([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }

  function getItemsByStatus(status: CalibrationStatus): QueueItem[] {
    return items.filter((item) => item.status === status);
  }

  return (
    <div>
      <h2 class="text-xl font-bold text-slate-800 mb-6">月底队列</h2>

      <div class="card-base p-4 mb-6">
        <div class="flex items-center gap-4 flex-wrap">
          <div class="flex items-center gap-6">
            {summary && (
              <>
                <div class="text-sm">
                  <span class="text-slate-500">待确认:</span>
                  <span class="font-bold text-warning-600 ml-1">{summary.pending}</span>
                </div>
                <div class="text-sm">
                  <span class="text-slate-500">异常:</span>
                  <span class="font-bold text-red-600 ml-1">{summary.exception}</span>
                </div>
                <div class="text-sm">
                  <span class="text-slate-500">已复查:</span>
                  <span class="font-bold text-primary-600 ml-1">{summary.reviewed}</span>
                </div>
                {summary.overdueCount > 0 && (
                  <div class="text-sm">
                    <span class="text-slate-500">逾期:</span>
                    <span class="font-bold text-red-700 ml-1">{summary.overdueCount}</span>
                  </div>
                )}
              </>
            )}
          </div>
          <div class="ml-auto">
            <input
              type="text"
              value={personFilter}
              onInput={(e) => setPersonFilter((e.target as HTMLInputElement).value)}
              placeholder="按负责人筛选..."
              class="input-base text-sm"
              style="max-width: 200px"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div class="text-center py-12 text-slate-400">加载中...</div>
      ) : (
        <div class="grid grid-cols-3 gap-4">
          {COLUMNS.map((col) => {
            const colItems = getItemsByStatus(col.status);
            return (
              <div key={col.status} class={`rounded-lg border ${col.bgColor} p-4`}>
                <h3 class="text-sm font-bold text-slate-700 mb-3 flex items-center justify-between">
                  <span>{col.label}</span>
                  <span class="text-xs bg-white rounded-full px-2 py-0.5 text-slate-500">
                    {colItems.length}
                  </span>
                </h3>
                <div class="space-y-2">
                  {colItems.length === 0 ? (
                    <p class="text-xs text-slate-400 text-center py-4">暂无数据</p>
                  ) : (
                    colItems.map((item) => (
                      <div
                        key={item.formId}
                        class="bg-white rounded-md border border-slate-200 p-3 cursor-pointer hover:shadow-sm transition-shadow"
                        onClick={() => { location.href = `/calibration/${item.formId}`; }}
                      >
                        <div class="flex items-center justify-between mb-1">
                          <span class="text-sm font-medium text-slate-800">{item.formNo}</span>
                          <StatusBadge status={item.status} />
                        </div>
                        <div class="text-sm text-slate-600">{item.equipmentName}</div>
                        <div class="flex items-center justify-between mt-2 text-xs text-slate-400">
                          <span>{item.responsiblePersonName}</span>
                          <span>
                            {item.daysOverdue > 0 ? (
                              <span class="text-red-500 font-medium">逾期 {item.daysOverdue} 天</span>
                            ) : (
                              item.deadline
                            )}
                          </span>
                        </div>
                        {item.latestExceptionReason && (
                          <div class="text-xs text-red-500 mt-1 truncate">异常: {item.latestExceptionReason}</div>
                        )}
                        {item.latestAuditNote && (
                          <div class="text-xs text-slate-400 mt-1 truncate">审计: {item.latestAuditNote}</div>
                        )}
                        {(item.auditCount > 0 || item.exceptionCount > 0) && (
                          <div class="flex gap-2 mt-1">
                            {item.auditCount > 0 && <span class="text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-500">审计{item.auditCount}条</span>}
                            {item.exceptionCount > 0 && <span class="text-xs bg-red-50 px-1.5 py-0.5 rounded text-red-500">异常{item.exceptionCount}条</span>}
                          </div>
                        )}
                        {item.latestReassignContent && (
                          <div class="text-xs text-slate-500 mt-1 truncate">
                            责任流转: {item.latestReassignContent}
                          </div>
                        )}
                        {item.actionHint && (
                          <div class="text-xs text-amber-600 mt-1 truncate">不可办理: {item.actionHint}</div>
                        )}
                        {item.status === '已复查' && (
                          <div class="text-xs text-slate-400 mt-1">已复查完成，不可操作</div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
