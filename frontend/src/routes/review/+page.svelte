<script lang="ts">
  import { onMount } from 'svelte';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, BatchResult, BatchProcessRequest } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency, getWarningLevel } from '$lib/utils/format';
  import BatchResultModal from '$lib/components/BatchResultModal.svelte';

  let activeTab: 'pending' | 'done' = 'pending';
  let pendingCases: ClaimCase[] = [];
  let doneCases: ClaimCase[] = [];
  let loading = false;
  let selectedIds = new Set<number>();

  let showBatchModal = false;
  let batchAction: 'archive' | 'return' = 'archive';
  let batchRemark = '';
  let batchPayoutAmount = '';
  let batchLoading = false;
  let batchError = '';

  let showResultModal = false;
  let batchResults: BatchResult[] = [];
  let batchSuccessCount = 0;
  let batchFailedCount = 0;

  async function loadCases() {
    loading = true;
    try {
      const result = await caseApi.list({ pageSize: 200 });
      const all = result.list;
      pendingCases = all.filter(c => c.status === 'UNDER_REVIEW');
      doneCases = all.filter(c => c.status === 'COMPLETED');
      selectedIds.clear();
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  $: currentCases = activeTab === 'pending' ? pendingCases : doneCases;

  function toggleAll() {
    if (selectedIds.size === currentCases.length) {
      selectedIds.clear();
    } else {
      selectedIds = new Set(currentCases.map(c => c.id));
    }
  }

  function toggleOne(id: number) {
    const s = new Set(selectedIds);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    selectedIds = s;
  }

  function openBatch(action: 'archive' | 'return') {
    if (activeTab !== 'pending') { alert('仅待复核案件可批量处理'); return; }
    if (selectedIds.size === 0) { alert('请至少选择一条案件'); return; }
    batchAction = action;
    batchRemark = '';
    batchPayoutAmount = '';
    batchError = '';
    showBatchModal = true;
  }

  async function confirmBatch() {
    batchError = '';
    if (batchAction === 'return' && !batchRemark.trim()) {
      batchError = '批量退回必须填写原因';
      return;
    }
    batchLoading = true;
    try {
      const payload: BatchProcessRequest = {
        caseIds: Array.from(selectedIds),
        action: batchAction,
        remark: batchRemark.trim() || undefined,
        payoutAmount: batchPayoutAmount ? parseFloat(batchPayoutAmount) : undefined
      };
      const result = await caseApi.batchProcess(payload);
      batchResults = result.results;
      batchSuccessCount = result.successCount;
      batchFailedCount = result.failedCount;
      showBatchModal = false;
      showResultModal = true;
    } catch (e: any) {
      batchError = e?.message || '批量处理失败';
    } finally {
      batchLoading = false;
    }
  }

  function closeResult() {
    showResultModal = false;
    loadCases();
  }

  onMount(() => { loadCases(); });
</script>

<div class="space-y-6 pb-10">
  <div class="flex items-center justify-between">
    <div>
      <h2 class="text-2xl font-bold text-gray-800">复核归档（业务负责人）</h2>
      <p class="text-gray-500 mt-1">对已核保的理赔案件进行复核归档</p>
    </div>
    <div class="flex gap-2">
      <button on:click={() => openBatch('archive')}
        class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-sm">
        批量复核归档
      </button>
      <button on:click={() => openBatch('return')}
        class="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 text-sm">
        批量退回
      </button>
      <button on:click={loadCases}
        class="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 text-sm">刷新</button>
    </div>
  </div>

  <div class="flex border-b border-gray-200 gap-6">
    <button on:click={() => { activeTab = 'pending'; selectedIds.clear(); }}
      class="py-3 px-1 font-medium text-sm border-b-2 {activeTab === 'pending' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}">
      待复核（{pendingCases.length}）
    </button>
    <button on:click={() => { activeTab = 'done'; selectedIds.clear(); }}
      class="py-3 px-1 font-medium text-sm border-b-2 {activeTab === 'done' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}">
      已归档（{doneCases.length}）
    </button>
  </div>

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    {#if loading}
      <div class="p-12 text-center text-gray-500">加载中...</div>
    {:else if currentCases.length === 0}
      <div class="p-12 text-center text-gray-500">暂无案件数据</div>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr class="text-left text-sm text-gray-600">
              {#if activeTab === 'pending'}
                <th class="px-4 py-3 font-medium w-12">
                  <input type="checkbox"
                    checked={selectedIds.size === currentCases.length && currentCases.length > 0}
                    on:change={toggleAll} />
                </th>
              {/if}
              <th class="px-4 py-3 font-medium">案件编号</th>
              <th class="px-4 py-3 font-medium">标题</th>
              <th class="px-4 py-3 font-medium">客户</th>
              <th class="px-4 py-3 font-medium">险种</th>
              <th class="px-4 py-3 font-medium">报案金额</th>
              <th class="px-4 py-3 font-medium">核保赔付</th>
              <th class="px-4 py-3 font-medium">优先级</th>
              <th class="px-4 py-3 font-medium">状态</th>
              <th class="px-4 py-3 font-medium">核保专员</th>
              <th class="px-4 py-3 font-medium">截止时间</th>
              <th class="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            {#each currentCases as caseItem}
              <tr class="hover:bg-gray-50">
                {#if activeTab === 'pending'}
                  <td class="px-4 py-3">
                    <input type="checkbox"
                      checked={selectedIds.has(caseItem.id)}
                      on:change={() => toggleOne(caseItem.id)} />
                  </td>
                {/if}
                <td class="px-4 py-3"><span class="text-sm font-medium text-blue-600">{caseItem.caseNo}</span></td>
                <td class="px-4 py-3 text-sm text-gray-800">{caseItem.title}</td>
                <td class="px-4 py-3 text-sm text-gray-700">{caseItem.customerName}</td>
                <td class="px-4 py-3 text-sm text-gray-600">{caseItem.insuranceType}</td>
                <td class="px-4 py-3 text-sm text-gray-700 font-medium">{formatCurrency(caseItem.claimAmount)}</td>
                <td class="px-4 py-3 text-sm text-green-700 font-medium">
                  {caseItem.payoutAmount ? formatCurrency(caseItem.payoutAmount) : '-'}
                </td>
                <td class="px-4 py-3">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {priorityColors[caseItem.priority]}">
                    {priorityLabels[caseItem.priority]}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {statusColors[caseItem.status]}">
                    {statusLabels[caseItem.status]}
                  </span>
                </td>
                <td class="px-4 py-3 text-sm text-gray-600">{caseItem.auditor || '-'}</td>
                <td class="px-4 py-3">
                  <div class="text-sm {
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'overdue' ? 'text-red-600 font-medium' :
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'approaching' ? 'text-orange-600' : 'text-gray-600'
                  }">
                    {formatDate(caseItem.deadline, 'YYYY-MM-DD')}
                  </div>
                </td>
                <td class="px-4 py-3">
                  <a href={`/review/${caseItem.id}`}
                    class="text-sm text-blue-600 hover:text-blue-700 font-medium">复核</a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

{#if showBatchModal}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl w-full max-w-md">
      <div class="px-6 py-4 border-b border-gray-100">
        <h3 class="text-lg font-semibold text-gray-800">
          {batchAction === 'archive' ? '批量复核归档' : '批量退回补正'}
        </h3>
        <p class="text-sm text-gray-500 mt-1">已选择 {selectedIds.size} 条案件</p>
      </div>
      <div class="p-6 space-y-4">
        {#if batchAction === 'archive'}
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">统一赔付金额（元，可选）</label>
            <input type="number" step="0.01" min="0" bind:value={batchPayoutAmount}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              placeholder="不填则沿用核保金额" />
          </div>
        {/if}
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">
            {batchAction === 'archive' ? '复核意见（可选）' : '退回原因（必填）'}
            <span class="text-red-500">{batchAction === 'return' ? '*' : ''}</span>
          </label>
          <textarea bind:value={batchRemark} rows={3}
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            placeholder={batchAction === 'return' ? '请填写退回原因' : '请输入复核意见'}></textarea>
        </div>
        {#if batchError}
          <div class="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">{batchError}</div>
        {/if}
      </div>
      <div class="px-6 py-3 border-t border-gray-100 flex justify-end gap-2">
        <button on:click={() => showBatchModal = false}
          class="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 text-sm">取消</button>
        <button on:click={confirmBatch} disabled={batchLoading}
          class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 text-sm">
          {batchLoading ? '处理中...' : '确认'}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showResultModal}
  <BatchResultModal
    title={batchAction === 'archive' ? '批量复核归档结果' : '批量退回结果'}
    results={batchResults}
    successCount={batchSuccessCount}
    failedCount={batchFailedCount}
    onClose={closeResult} />
{/if}
