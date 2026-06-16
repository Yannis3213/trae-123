import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { apiGet } from '../hooks/useApi';
import { StatusBadge } from '../components/StatusBadge';
import type { QueueItem, CalibrationStatus } from '@shared/types';

const COLUMNS: Array<{ status: CalibrationStatus; label: string; bgColor: string }> = [
  { status: '待确认', label: '待确认', bgColor: 'bg-warning-50 border-warning-200' },
  { status: '异常', label: '异常', bgColor: 'bg-red-50 border-red-200' },
  { status: '已复查', label: '已复查', bgColor: 'bg-primary-50 border-primary-200' },
];

export function MonthlyQueue() {
  const [items, setItems] = useState<QueueItem[]>([]);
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
      const data = await apiGet<QueueItem[]>(`/api/queue?${params}`);
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  function getItemsByStatus(status: CalibrationStatus): QueueItem[] {
    return items.filter((item) => item.status === status);
  }

  function countByStatus(status: CalibrationStatus): number {
    return items.filter((item) => item.status === status).length;
  }

  return (
    <div>
      <h2 class="text-xl font-bold text-slate-800 mb-6">月底队列</h2>

      <div class="card-base p-4 mb-6">
        <div class="flex items-center gap-4 flex-wrap">
          <div class="flex items-center gap-6">
            {COLUMNS.map((col) => (
              <div key={col.status} class="text-sm">
                <span class="text-slate-500">{col.label}:</span>
                <span class="font-bold text-slate-800 ml-1">{countByStatus(col.status)}</span>
              </div>
            ))}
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
