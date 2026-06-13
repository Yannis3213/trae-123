<script lang="ts">
  import { api } from '$lib/api';
  import { currentUser } from '$lib/stores/auth';
  import { ROLE_LABELS } from '$lib/types';
  import { Upload } from 'lucide-svelte';

  const JSON_PLACEHOLDER = `[
  {
    "reportNo": "BATCH-W001",
    "title": "批量导入-2026第24周进度周报",
    "module": "weekly",
    "offlineLedgerNo": "WL-BATCH-W001",
    "content": {
      "reportingPeriod": "2026年第24周（6月9日-6月15日）",
      "progressSummary": "本周完成主体结构2层浇筑...",
      "completedItems": "1. ...\n2. ...",
      "nextWeekPlan": "1. ...\n2. ...",
      "issues": "当前存在的问题..."
    }
  },
  {
    "reportNo": "BATCH-D001",
    "title": "批量导入-6月中旬进度偏差分析",
    "module": "deviation",
    "offlineLedgerNo": "WL-BATCH-D001",
    "content": {
      "plannedProgress": 45,
      "actualProgress": 38,
      "deviationRate": 7,
      "deviationReason": "偏差原因说明...",
      "correctiveAction": "纠偏措施..."
    }
  },
  {
    "reportNo": "BATCH-O001",
    "title": "批量导入-6月业主汇报",
    "module": "owner",
    "offlineLedgerNo": "WL-BATCH-O001",
    "content": {
      "milestoneAchieved": ["里程碑1", "里程碑2"],
      "riskWarnings": ["风险1", "风险2"],
      "overallAssessment": "总体评价...",
      "ownerComments": "业主意见..."
    }
  }
]`;

  let importSource = $state('离线台账');
  let batchData = $state('');
  let importing = $state(false);
  let error = $state('');
  let importResult = $state<any>(null);

  let batches = $state<any[]>([]);
  let loadingBatches = $state(false);
  let selectedBatch = $state<any>(null);

  const isRegistrar = $derived($currentUser.role === 'registrar');

  async function handleImport() {
    if (!isRegistrar) {
      error = `仅进度登记员可批量导入，当前角色为${ROLE_LABELS[$currentUser.role as keyof typeof ROLE_LABELS] || $currentUser.role}`;
      return;
    }
    if (!batchData.trim()) {
      error = '请输入批量数据';
      return;
    }
    importing = true;
    error = '';
    importResult = null;
    try {
      let parsedData;
      try {
        parsedData = JSON.parse(batchData);
      } catch {
        error = '数据格式错误，请输入有效的JSON';
        importing = false;
        return;
      }
      const result = await api.batchImport({
        operatorId: $currentUser.id,
        importSource: importSource,
        reports: Array.isArray(parsedData) ? parsedData : [parsedData],
      });
      importResult = result;
      batchData = '';
      loadBatches();
    } catch (e: any) {
      error = e.message || '导入失败';
    } finally {
      importing = false;
    }
  }

  async function loadBatches() {
    loadingBatches = true;
    try {
      batches = await api.getBatches();
    } catch {} finally {
      loadingBatches = false;
    }
  }

  async function viewBatch(batchId: string) {
    try {
      selectedBatch = await api.getBatch(batchId);
    } catch (e: any) {
      error = e.message || '加载批次详情失败';
    }
  }

  function formatDate(dateStr: string): string {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  $effect(() => {
    loadBatches();
  });
</script>

<div class="space-y-6">
  <div class="bg-white rounded-lg border border-slate-200 p-6">
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-sm font-semibold text-slate-500">批量导入</h3>
      <span class="text-xs text-slate-500">
        当前身份：<span class="font-medium text-slate-700">{$currentUser.name}</span>
        （{ROLE_LABELS[$currentUser.role as keyof typeof ROLE_LABELS] || $currentUser.role}）
      </span>
    </div>

    {#if !isRegistrar}
      <div class="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-700 mb-4">
        ⚠️ 仅进度登记员可执行批量导入操作，请切换角色后再试。
      </div>
    {/if}

    {#if error}
      <div class="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 mb-4">{error}</div>
    {/if}

    <div class="space-y-4">
      <div>
        <label class="text-sm font-medium text-slate-700 mb-1 block">导入来源</label>
        <select
          bind:value={importSource}
          class="border border-slate-300 rounded-lg px-4 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        >
          <option value="离线台账">离线台账</option>
          <option value="线上录入">线上录入</option>
          <option value="其他来源">其他来源</option>
        </select>
      </div>

      <div>
        <label class="text-sm font-medium text-slate-700 mb-1 block">批量数据（JSON格式）</label>
        <textarea
          bind:value={batchData}
          rows={10}
          class="w-full border border-slate-300 rounded-lg px-4 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500 resize-y"
          placeholder={JSON_PLACEHOLDER}
        ></textarea>
      </div>

      <button
        onclick={handleImport}
        disabled={importing || !isRegistrar}
        class="px-5 py-2.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
      >
        <Upload size={16} />
        {importing ? '导入中...' : (isRegistrar ? '开始导入' : '仅登记员可导入')}
      </button>
    </div>
  </div>

  {#if importResult}
    <div class="bg-white rounded-lg border border-slate-200 p-6">
      <h3 class="text-sm font-semibold text-slate-500 mb-4">导入结果</h3>
      <div class="grid grid-cols-3 gap-4 mb-4">
        <div class="bg-slate-50 rounded-lg p-3">
          <div class="text-xs text-slate-400">总计</div>
          <div class="text-lg font-bold text-slate-800">{importResult.totalCount || importResult.results?.length || 0}</div>
        </div>
        <div class="bg-emerald-50 rounded-lg p-3">
          <div class="text-xs text-emerald-600">成功</div>
          <div class="text-lg font-bold text-emerald-700">{importResult.successCount || importResult.results?.filter((r: any) => r.success).length || 0}</div>
        </div>
        <div class="bg-red-50 rounded-lg p-3">
          <div class="text-xs text-red-600">失败</div>
          <div class="text-lg font-bold text-red-700">{importResult.failCount || importResult.results?.filter((r: any) => !r.success).length || 0}</div>
        </div>
      </div>

      {#if importResult.results && importResult.results.length > 0}
        <table class="w-full">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-200">
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">#</th>
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">报告编号</th>
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">结果</th>
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">原因</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            {#each importResult.results as result, i}
              <tr>
                <td class="px-4 py-2 text-sm text-slate-500">{i + 1}</td>
                <td class="px-4 py-2 text-sm text-slate-700">{result.reportNo || '-'}</td>
                <td class="px-4 py-2">
                  <span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium {result.success ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}">
                    {result.success ? '成功' : '失败'}
                  </span>
                </td>
                <td class="px-4 py-2 text-sm text-slate-500">{result.reason || '-'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  {/if}

  <div class="bg-white rounded-lg border border-slate-200 p-6">
    <h3 class="text-sm font-semibold text-slate-500 mb-4">导入历史</h3>

    {#if loadingBatches}
      <div class="text-center text-slate-400 py-8">加载中...</div>
    {:else if batches.length === 0}
      <div class="text-center text-slate-400 py-8">暂无导入记录</div>
    {:else}
      <table class="w-full">
        <thead>
          <tr class="bg-slate-50 border-b border-slate-200">
            <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">批次号</th>
            <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">来源</th>
            <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">总计/成功/失败</th>
            <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">导入时间</th>
            <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">操作</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          {#each batches as batch}
            <tr class="hover:bg-slate-50 transition-colors">
              <td class="px-4 py-2 text-sm font-medium text-amber-600">{batch.batchNo || batch.id}</td>
              <td class="px-4 py-2 text-sm text-slate-600">{batch.importSource || '-'}</td>
              <td class="px-4 py-2 text-sm text-slate-600">
                {batch.totalCount || 0} / <span class="text-emerald-600">{batch.successCount || 0}</span> / <span class="text-red-600">{batch.failCount || 0}</span>
              </td>
              <td class="px-4 py-2 text-sm text-slate-500">{formatDate(batch.importedAt)}</td>
              <td class="px-4 py-2">
                <button
                  onclick={() => viewBatch(batch.id || batch.batchId)}
                  class="text-xs text-amber-600 hover:text-amber-700 font-medium"
                >
                  查看详情
                </button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>

  {#if selectedBatch}
    <div class="bg-white rounded-lg border border-slate-200 p-6">
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-sm font-semibold text-slate-500">批次详情：{selectedBatch.id || selectedBatch.batchId}</h3>
        <button onclick={() => selectedBatch = null} class="text-sm text-slate-400 hover:text-slate-600">关闭</button>
      </div>

      {#if selectedBatch.results && selectedBatch.results.length > 0}
        <table class="w-full">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-200">
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">#</th>
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">报告编号</th>
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">结果</th>
              <th class="text-left px-4 py-2 text-xs font-semibold text-slate-500">原因</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            {#each selectedBatch.results as result, i}
              <tr>
                <td class="px-4 py-2 text-sm text-slate-500">{i + 1}</td>
                <td class="px-4 py-2 text-sm text-slate-700">{result.reportNo || '-'}</td>
                <td class="px-4 py-2">
                  <span class="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium {result.success ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}">
                    {result.success ? '成功' : '失败'}
                  </span>
                </td>
                <td class="px-4 py-2 text-sm text-slate-500">{result.reason || '-'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="text-sm text-slate-400 text-center py-4">无详细结果</div>
      {/if}
    </div>
  {/if}
</div>
