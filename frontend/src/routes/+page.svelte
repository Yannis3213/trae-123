<script lang="ts">
  import { goto } from '$app/navigation';
  import { Search, Eye, Check, X, AlertTriangle, FileText } from 'lucide-svelte';
  import { api } from '$lib/api';
  import { currentUser, userMap } from '$lib/stores/auth';
  import { STATUS_LABELS, STATUS_COLORS, MODULE_LABELS, ROLE_LABELS, type ReportStatus, type ReportModule } from '$lib/types';
  import { FileDown } from 'lucide-svelte';

  let reports = $state<any[]>([]);
  let total = $state(0);
  let page = $state(1);
  let pageSize = $state(10);
  let loading = $state(false);
  let error = $state('');

  let selectedStatuses = $state<ReportStatus[]>([]);
  let moduleFilter = $state<string>('');
  let startDate = $state('');
  let endDate = $state('');
  let searchText = $state('');

  let stats = $state({ total: 0, draft: 0, pending_review: 0, pending_approval: 0, approved: 0 });

  const allStatuses: ReportStatus[] = ['draft', 'pending_review', 'pending_approval', 'approved', 'returned'];

  function toggleStatus(status: ReportStatus) {
    if (selectedStatuses.includes(status)) {
      selectedStatuses = selectedStatuses.filter(s => s !== status);
    } else {
      selectedStatuses = [...selectedStatuses, status];
    }
    page = 1;
    loadReports();
  }

  async function loadReports() {
    loading = true;
    error = '';
    try {
      const params: Record<string, string> = {
        page: String(page),
        pageSize: String(pageSize),
      };
      if (selectedStatuses.length > 0) {
        params.status = selectedStatuses.join(',');
      }
      if (moduleFilter) {
        params.module = moduleFilter;
      }
      if (startDate) {
        params.startDate = startDate;
      }
      if (endDate) {
        params.endDate = endDate;
      }
      if (searchText) {
        params.search = searchText;
      }
      const result = await api.getReports(params);
      reports = result.data;
      total = result.total;
    } catch (e: any) {
      error = e.message || '加载报告列表失败';
    } finally {
      loading = false;
    }
  }

  async function loadStats() {
    try {
      const [allRes, draftRes, prRes, paRes, approvedRes] = await Promise.allSettled([
        api.getReports({ page: '1', pageSize: '1' }),
        api.getReports({ page: '1', pageSize: '1', status: 'draft' }),
        api.getReports({ page: '1', pageSize: '1', status: 'pending_review' }),
        api.getReports({ page: '1', pageSize: '1', status: 'pending_approval' }),
        api.getReports({ page: '1', pageSize: '1', status: 'approved' }),
      ]);
      stats = {
        total: allRes.status === 'fulfilled' ? allRes.value.total : 0,
        draft: draftRes.status === 'fulfilled' ? draftRes.value.total : 0,
        pending_review: prRes.status === 'fulfilled' ? prRes.value.total : 0,
        pending_approval: paRes.status === 'fulfilled' ? paRes.value.total : 0,
        approved: approvedRes.status === 'fulfilled' ? approvedRes.value.total : 0,
      };
    } catch {}
  }

  function handleSearch() {
    page = 1;
    loadReports();
  }

  async function handleExport() {
    const params: Record<string, string> = {};
    if (selectedStatuses.length > 0) {
      params.status = selectedStatuses.join(',');
    }
    if (moduleFilter) {
      params.module = moduleFilter;
    }
    if (startDate) {
      params.startDate = startDate;
    }
    if (endDate) {
      params.endDate = endDate;
    }
    if (searchText) {
      params.search = searchText;
    }
    try {
      const result = await api.exportReports(params);
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `进度报告_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      error = `导出失败：${e.message}`;
    }
  }

  function totalPages(): number {
    return Math.max(1, Math.ceil(total / pageSize));
  }

  function canEdit(report: any): boolean {
    return $currentUser.role === 'registrar' && report.status === 'draft' && report.currentHandlerId === $currentUser.id;
  }

  function canSubmit(report: any): boolean {
    return $currentUser.role === 'registrar' && report.status === 'draft' && report.currentHandlerId === $currentUser.id;
  }

  function canCorrect(report: any): boolean {
    return $currentUser.role === 'registrar' && report.status === 'returned' && report.currentHandlerId === $currentUser.id;
  }

  function canReview(report: any): boolean {
    return $currentUser.role === 'reviewer' && report.status === 'pending_review';
  }

  function canReturn(report: any): boolean {
    return ($currentUser.role === 'reviewer' && report.status === 'pending_review') ||
           ($currentUser.role === 'approver' && report.status === 'pending_approval');
  }

  function canApprove(report: any): boolean {
    return $currentUser.role === 'approver' && report.status === 'pending_approval';
  }

  function formatDate(dateStr: string): string {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  $effect(() => {
    loadReports();
    loadStats();
  });
</script>

<div class="space-y-6">
  <div class="grid grid-cols-5 gap-4">
    <div class="bg-white rounded-lg border border-slate-200 p-4">
      <div class="text-sm text-slate-500">报告总数</div>
      <div class="text-2xl font-bold text-slate-800 mt-1">{stats.total}</div>
    </div>
    <div class="bg-white rounded-lg border border-slate-200 p-4">
      <div class="text-sm text-slate-500">草稿</div>
      <div class="text-2xl font-bold text-slate-600 mt-1">{stats.draft}</div>
    </div>
    <div class="bg-white rounded-lg border border-slate-200 p-4">
      <div class="text-sm text-slate-500">待审核</div>
      <div class="text-2xl font-bold text-amber-600 mt-1">{stats.pending_review}</div>
    </div>
    <div class="bg-white rounded-lg border border-slate-200 p-4">
      <div class="text-sm text-slate-500">待复核</div>
      <div class="text-2xl font-bold text-blue-600 mt-1">{stats.pending_approval}</div>
    </div>
    <div class="bg-white rounded-lg border border-slate-200 p-4">
      <div class="text-sm text-slate-500">已归档</div>
      <div class="text-2xl font-bold text-emerald-600 mt-1">{stats.approved}</div>
    </div>
  </div>

  <div class="bg-white rounded-lg border border-slate-200 p-5 space-y-4">
    <div class="flex items-center gap-2 flex-wrap">
      <span class="text-sm font-medium text-slate-600">状态筛选：</span>
      {#each allStatuses as status}
        <button
          onclick={() => toggleStatus(status)}
          class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors {selectedStatuses.includes(status) ? STATUS_COLORS[status] + ' ring-2 ring-offset-1 ring-slate-300' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}"
        >
          {STATUS_LABELS[status]}
        </button>
      {/each}
    </div>

    <div class="flex items-center gap-4 flex-wrap">
      <div class="flex items-center gap-2">
        <label class="text-sm text-slate-600">模块：</label>
        <select
          bind:value={moduleFilter}
          onchange={() => { page = 1; loadReports(); }}
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        >
          <option value="">全部</option>
          {#each Object.entries(MODULE_LABELS) as [key, label]}
            <option value={key}>{label}</option>
          {/each}
        </select>
      </div>

      <div class="flex items-center gap-2">
        <label class="text-sm text-slate-600">日期：</label>
        <input
          type="date"
          bind:value={startDate}
          onchange={() => { page = 1; loadReports(); }}
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <span class="text-slate-400">至</span>
        <input
          type="date"
          bind:value={endDate}
          onchange={() => { page = 1; loadReports(); }}
          class="border border-slate-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      <div class="flex items-center gap-2 flex-1 min-w-[200px]">
        <div class="relative flex-1">
          <Search size={16} class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            bind:value={searchText}
            onkeydown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="搜索报告编号/标题"
            class="w-full border border-slate-300 rounded-lg pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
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

      <button
        onclick={() => goto('/reports/new')}
        class="px-4 py-1.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors"
      >
        + 新建报告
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
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">报告编号</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">标题</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">模块</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">状态</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">当前处理人</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">创建时间</th>
          <th class="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">操作</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        {#if loading}
          <tr>
            <td colspan="7" class="px-4 py-12 text-center text-slate-400">加载中...</td>
          </tr>
        {:else if reports.length === 0}
          <tr>
            <td colspan="7" class="px-4 py-12 text-center text-slate-400">
              <FileText size={32} class="mx-auto mb-2 text-slate-300" />
              暂无报告数据
            </td>
          </tr>
        {:else}
          {#each reports as report}
            <tr class="hover:bg-slate-50 transition-colors">
              <td class="px-4 py-3 text-sm">
                <button
                  onclick={() => goto(`/reports/${report.id}`)}
                  class="text-amber-600 hover:text-amber-700 font-medium"
                >
                  {report.reportNo}
                </button>
              </td>
              <td class="px-4 py-3 text-sm text-slate-700">
                <button
                  onclick={() => goto(`/reports/${report.id}`)}
                  class="text-slate-700 hover:text-amber-600 transition-colors"
                >
                  {report.title}
                </button>
              </td>
              <td class="px-4 py-3 text-sm text-slate-600">{MODULE_LABELS[report.module as ReportModule] || report.module}</td>
              <td class="px-4 py-3">
                <span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium {STATUS_COLORS[report.status as ReportStatus] || ''}">
                  {STATUS_LABELS[report.status as ReportStatus] || report.status}
                </span>
              </td>
              <td class="px-4 py-3 text-sm text-slate-600">{$userMap[report.currentHandlerId] || report.currentHandlerId}</td>
              <td class="px-4 py-3 text-sm text-slate-500">{formatDate(report.createdAt)}</td>
              <td class="px-4 py-3 text-sm">
                <div class="flex items-center gap-2">
                  <button
                    onclick={() => goto(`/reports/${report.id}`)}
                    class="text-slate-500 hover:text-amber-600 transition-colors"
                    title="查看"
                  >
                    <Eye size={16} />
                  </button>
                  {#if canEdit(report)}
                    <button
                      onclick={() => goto(`/reports/${report.id}`)}
                      class="text-slate-500 hover:text-blue-600 transition-colors"
                      title="编辑"
                    >
                      <FileText size={16} />
                    </button>
                  {/if}
                  {#if canSubmit(report)}
                    <span class="text-xs text-amber-600 font-medium">提交</span>
                  {/if}
                  {#if canCorrect(report)}
                    <span class="text-xs text-amber-600 font-medium">补正</span>
                  {/if}
                  {#if canReview(report)}
                    <span class="text-xs text-blue-600 font-medium">审核</span>
                  {/if}
                  {#if canApprove(report)}
                    <span class="text-xs text-emerald-600 font-medium">复核</span>
                  {/if}
                  {#if canReturn(report)}
                    <span class="text-xs text-red-600 font-medium">退回</span>
                  {/if}
                </div>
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
          onclick={() => { page = Math.max(1, page - 1); loadReports(); }}
          disabled={page <= 1}
          class="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors"
        >
          上一页
        </button>
        <button
          onclick={() => { page = Math.min(totalPages(), page + 1); loadReports(); }}
          disabled={page >= totalPages()}
          class="px-3 py-1.5 border border-slate-300 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors"
        >
          下一页
        </button>
      </div>
    </div>
  {/if}
</div>
