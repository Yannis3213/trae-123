<script lang="ts">
  import { ScrollText, FileDown } from 'lucide-svelte';
  import { api } from '$lib/api';
  import { userMap } from '$lib/stores/auth';
  import { STATUS_LABELS, ROLE_LABELS, type ReportStatus } from '$lib/types';

  let logs = $state<any[]>([]);
  let total = $state(0);
  let page = $state(1);
  let pageSize = $state(15);
  let loading = $state(false);
  let error = $state('');

  let filterReportId = $state('');
  let startDate = $state('');
  let endDate = $state('');
  let filterAction = $state('');

  async function loadLogs() {
    loading = true;
    error = '';
    try {
      const params: Record<string, string> = {
        page: String(page),
        pageSize: String(pageSize),
      };
      if (filterReportId) params.reportId = filterReportId;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      if (filterAction) params.action = filterAction;
      const result = await api.getAuditLogs(params);
      logs = result.data;
      total = result.total;
    } catch (e: any) {
      error = e.message || '加载审计日志失败';
    } finally {
      loading = false;
    }
  }

  function handleSearch() {
    page = 1;
    loadLogs();
  }

  async function handleExport() {
    const params: Record<string, string> = {};
    if (filterReportId) params.reportId = filterReportId;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (filterAction) params.action = filterAction;
    try {
      const result = await api.exportAudit(params);
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `审计日志_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      error = `导出失败：${e.message}`;
    }
  }

  function totalPages(): number {
    return Math.max(1, Math.ceil(total / pageSize));
  }

  function formatDate(dateStr: string): string {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  $effect(() => {
    loadLogs();
  });
</script>

<div class="space-y-6">
  <div class="bg-white rounded-lg border border-slate-200 p-5">
    <div class="flex items-center gap-4 flex-wrap">
      <div class="flex items-center gap-2">
        <label class="text-sm text-slate-600">报告ID：</label>
        <input
          type="text"
          bind:value={filterReportId}
          onkeydown={(e) => e.key === 'Enter' && handleSearch()}
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm w-40 focus:outline-none focus:ring-2 focus:ring-amber-500"
          placeholder="输入报告ID"
        />
      </div>

      <div class="flex items-center gap-2">
        <label class="text-sm text-slate-600">日期：</label>
        <input
          type="date"
          bind:value={startDate}
          onchange={handleSearch}
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <span class="text-slate-400">至</span>
        <input
          type="date"
          bind:value={endDate}
          onchange={handleSearch}
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div class="flex items-center gap-2">
        <label class="text-sm text-slate-600">操作类型：</label>
        <select
          bind:value={filterAction}
          onchange={handleSearch}
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        >
          <option value="">全部</option>
          <option value="create">创建</option>
          <option value="submit">提交</option>
          <option value="review">审核</option>
          <option value="approve">复核归档</option>
          <option value="return">退回</option>
          <option value="correct">补正</option>
        </select>
      </div>

      <button
        onclick={handleSearch}
        class="px-4 py-1.5 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-700 transition-colors"
      >
        搜索
      </button>
      <button
        onclick={handleExport}
        class="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors"
      >
        <FileDown size={16} />
        导出
      </button>
    </div>
  </div>

  {#if error}
    <div class="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">{error}</div>
  {/if}

  <div class="bg-white rounded-lg border border-slate-200 overflow-hidden">
    <table class="w-full">
      <thead>
        <tr class="bg-slate-50 border-b border-slate-200">
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">时间</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">操作人</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">角色</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">操作类型</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">状态变更</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">详情</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">失败原因</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        {#if loading}
          <tr>
            <td colspan="7" class="px-4 py-12 text-center text-slate-400">加载中...</td>
          </tr>
        {:else if logs.length === 0}
          <tr>
            <td colspan="7" class="px-4 py-12 text-center text-slate-400">
              <ScrollText size={32} class="mx-auto mb-2 text-slate-300" />
              暂无审计记录
            </td>
          </tr>
        {:else}
          {#each logs as log}
            <tr class="hover:bg-slate-50 transition-colors {log.failureReason ? 'bg-red-50/50' : ''}">
              <td class="px-4 py-3 text-sm text-slate-500 whitespace-nowrap">{formatDate(log.createdAt)}</td>
              <td class="px-4 py-3 text-sm font-medium text-slate-700">{$userMap[log.operatorId] || log.operatorId}</td>
              <td class="px-4 py-3 text-sm text-slate-600">{ROLE_LABELS[log.operatorRole as keyof typeof ROLE_LABELS] || log.operatorRole}</td>
              <td class="px-4 py-3">
                <span class="inline-flex px-2 py-0.5 rounded text-xs font-medium {log.failureReason ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}">
                  {log.action}
                </span>
              </td>
              <td class="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">
                {#if log.beforeStatus && log.afterStatus}
                  {STATUS_LABELS[log.beforeStatus as ReportStatus] || log.beforeStatus} → {STATUS_LABELS[log.afterStatus as ReportStatus] || log.afterStatus}
                {:else}
                  -
                {/if}
              </td>
              <td class="px-4 py-3 text-sm text-slate-500 max-w-xs truncate">{log.detail || '-'}</td>
              <td class="px-4 py-3 text-sm">
                {#if log.failureReason}
                  <span class="text-red-600 font-medium">{log.failureReason}</span>
                {:else}
                  <span class="text-slate-300">-</span>
                {/if}
              </td>
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </div>

  {#if total > 0}
    <div class="flex items-center justify-between">
      <div class="text-sm text-slate-500">
        共 {total} 条记录，第 {page}/{totalPages()} 页
      </div>
      <div class="flex items-center gap-2">
        <button
          onclick={() => { page = Math.max(1, page - 1); loadLogs(); }}
          disabled={page <= 1}
          class="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors"
        >
          上一页
        </button>
        <button
          onclick={() => { page = Math.min(totalPages(), page + 1); loadLogs(); }}
          disabled={page >= totalPages()}
          class="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors"
        >
          下一页
        </button>
      </div>
    </div>
  {/if}
</div>
