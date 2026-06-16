import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { apiGet } from '../hooks/useApi';
import { getToken } from '../hooks/useAuth';
import type { StatsSummary } from '@shared/types';

const STATUS_BAR_COLORS: Record<string, string> = {
  '待确认': 'bg-warning-500',
  '异常': 'bg-red-500',
  '已复查': 'bg-primary-500',
};

export function StatsExport() {
  const [stats, setStats] = useState<StatsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    fetchStats();
  }, [startDate, endDate]);

  async function fetchStats() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const data = await apiGet<StatsSummary>(`/api/stats/summary?${params}`);
      setStats(data);
    } catch {
      setStats(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const token = getToken();
      const res = await fetch(`/api/stats/export?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('导出失败');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `校准单统计_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err instanceof Error ? err.message : '导出失败');
    } finally {
      setExporting(false);
    }
  }

  const statusEntries = stats?.byStatus ? Object.entries(stats.byStatus) : [];
  const maxCount = Math.max(...statusEntries.map(([, c]) => c), 1);

  return (
    <div>
      <div class="flex items-center justify-between mb-6">
        <h2 class="text-xl font-bold text-slate-800">统计导出</h2>
        <button class="btn-primary" disabled={exporting} onClick={handleExport}>
          {exporting ? '导出中...' : '导出 CSV'}
        </button>
      </div>

      <div class="card-base p-4 mb-6">
        <div class="flex items-center gap-3">
          <label class="text-sm text-slate-600">日期范围:</label>
          <input
            type="date"
            value={startDate}
            onInput={(e) => setStartDate((e.target as HTMLInputElement).value)}
            class="input-base text-sm"
            style="max-width: 180px"
          />
          <span class="text-slate-400">至</span>
          <input
            type="date"
            value={endDate}
            onInput={(e) => setEndDate((e.target as HTMLInputElement).value)}
            class="input-base text-sm"
            style="max-width: 180px"
          />
        </div>
      </div>

      {loading ? (
        <div class="text-center py-12 text-slate-400">加载中...</div>
      ) : !stats ? (
        <div class="text-center py-12 text-slate-400">暂无数据</div>
      ) : (
        <>
          <div class="card-base p-6 mb-6">
            <h3 class="text-sm font-bold text-slate-700 mb-4">状态分布</h3>
            <div class="space-y-3">
              {statusEntries.map(([status, count]) => (
                <div key={status} class="flex items-center gap-3">
                  <span class="text-sm text-slate-600 w-16">{status}</span>
                  <div class="flex-1 bg-slate-100 rounded-full h-6 overflow-hidden">
                    <div
                      class={`h-full rounded-full ${STATUS_BAR_COLORS[status] || 'bg-slate-400'}`}
                      style={`width: ${(count / maxCount) * 100}%`}
                    />
                  </div>
                  <span class="text-sm font-bold text-slate-800 w-10 text-right">{count}</span>
                </div>
              ))}
            </div>
            {stats.overdue > 0 && (
              <div class="mt-4 p-3 bg-red-50 border border-red-200 rounded-md">
                <span class="text-sm text-red-600 font-medium">逾期数量: {stats.overdue}</span>
              </div>
            )}
          </div>

          <div class="card-base p-6">
            <h3 class="text-sm font-bold text-slate-700 mb-4">按负责人统计</h3>
            {stats.byResponsible.length === 0 ? (
              <p class="text-xs text-slate-400">暂无数据</p>
            ) : (
              <table class="w-full text-sm">
                <thead>
                  <tr class="text-left text-xs text-slate-400 border-b border-slate-200">
                    <th class="pb-2 font-medium">负责人</th>
                    <th class="pb-2 font-medium text-right">数量</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.byResponsible.map((item, idx) => (
                    <tr key={idx} class="border-b border-slate-100">
                      <td class="py-2 text-slate-700">{item.name}</td>
                      <td class="py-2 text-slate-700 text-right font-medium">{item.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
