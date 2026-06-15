<script lang="ts">
  import { onMount } from 'svelte';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, BatchResult } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency, getWarningLevel } from '$lib/utils/format';

  let cases: ClaimCase[] = [];
  let loading = false;
  let selectedIds: Set<string> = new Set();
  let showBatchModal = false;
  let batchResults: BatchResult[] = [];
  let showBatchResult = false;
  let batchType: 'pass' | 'reject' = 'pass';
  let batchNote = '';
  let batchLoading = false;

  async function loadCases() {
    loading = true;
    try {
      const result = await caseApi.list({ status: 'UNDER_REVIEW' });
      cases = result.list;
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function toggleSelect(id: string) {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    selectedIds = newSet;
  }

  function toggleSelectAll() {
    if (selectedIds.size === cases.length) {
      selectedIds = new Set();
    } else {
      selectedIds = new Set(cases.map(c => c.id));
    }
  }

  async function handleBatchAudit(passed: boolean) {
    if (selectedIds.size === 0) return;
    
    batchType = passed ? 'pass' : 'reject';
    batchNote = '';
    showBatchModal = true;
  }

  async function confirmBatchAudit() {
    if (batchType === 'reject' && !batchNote) {
      return;
    }

    batchLoading = true;
    try {
      batchResults = await caseApi.batchAudit(Array.from(selectedIds), batchType === 'pass', batchNote);
      showBatchModal = false;
      showBatchResult = true;
      loadCases();
      selectedIds = new Set();
    } catch (e) {
      console.error(e);
    } finally {
      batchLoading = false;
    }
  }

  onMount(() => {
    loadCases();
  });

  $: allSelected = cases.length > 0 && selectedIds.size === cases.length;
  $: someSelected = selectedIds.size > 0;
</script>

<div class="space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h2 class="text-2xl font-bold text-gray-800">过程核验</h2>
      <p class="text-gray-500 mt-1">核保专员核验案件材料并确认赔付</p>
    </div>
  </div>

  {#if someSelected}
    <div class="bg-primary-50 border border-primary-200 rounded-xl p-4 flex items-center justify-between">
      <span class="text-primary-700">
        已选择 <span class="font-semibold">{selectedIds.size}</span> 个案件
      </span>
      <div class="flex gap-2">
        <button
          on:click={() => handleBatchAudit(true)}
          class="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors text-sm"
        >
          批量通过
        </button>
        <button
          on:click={() => handleBatchAudit(false)}
          class="px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors text-sm"
        >
          批量退回
        </button>
      </div>
    </div>
  {/if}

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
      <h3 class="font-semibold text-gray-800">待核验案件</h3>
      <p class="text-sm text-gray-500">共 {cases.length} 条记录</p>
    </div>
    
    {#if loading}
      <div class="p-12 text-center text-gray-500">加载中...</div>
    {:else if cases.length === 0}
      <div class="p-12 text-center text-gray-500">暂无待核验案件</div>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr class="text-left text-sm text-gray-600">
              <th class="px-4 py-3 w-12">
                <input
                  type="checkbox"
                  checked={allSelected}
                  on:change={toggleSelectAll}
                  class="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
              </th>
              <th class="px-4 py-3 font-medium">案件编号</th>
              <th class="px-4 py-3 font-medium">客户姓名</th>
              <th class="px-4 py-3 font-medium">险种</th>
              <th class="px-4 py-3 font-medium">报案金额</th>
              <th class="px-4 py-3 font-medium">优先级</th>
              <th class="px-4 py-3 font-medium">状态</th>
              <th class="px-4 py-3 font-medium">责任人</th>
              <th class="px-4 py-3 font-medium">截止时间</th>
              <th class="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            {#each cases as caseItem}
              <tr class="hover:bg-gray-50 transition-colors">
                <td class="px-4 py-4">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(caseItem.id)}
                    on:change={() => toggleSelect(caseItem.id)}
                    class="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                </td>
                <td class="px-4 py-4">
                  <span class="text-sm font-medium text-primary-600">{caseItem.caseNo}</span>
                </td>
                <td class="px-4 py-4 text-sm text-gray-700">{caseItem.customerName}</td>
                <td class="px-4 py-4 text-sm text-gray-600">{caseItem.insuranceType}</td>
                <td class="px-4 py-4 text-sm text-gray-700 font-medium">{formatCurrency(caseItem.claimAmount)}</td>
                <td class="px-4 py-4">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {priorityColors[caseItem.priority]}">
                    {priorityLabels[caseItem.priority]}
                  </span>
                </td>
                <td class="px-4 py-4">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {statusColors[caseItem.status]}">
                    {statusLabels[caseItem.status]}
                  </span>
                </td>
                <td class="px-4 py-4 text-sm text-gray-600">{caseItem.registrar}</td>
                <td class="px-4 py-4">
                  <div class="text-sm {
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'overdue' ? 'text-red-600 font-medium' :
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'approaching' ? 'text-orange-600' :
                    'text-gray-600'
                  }">
                    {formatDate(caseItem.deadline, 'YYYY-MM-DD')}
                  </div>
                </td>
                <td class="px-4 py-4">
                  <a
                    href={`/audit/${caseItem.id}`}
                    class="text-sm text-primary-600 hover:text-primary-700 font-medium"
                  >
                    核验
                  </a>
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
          {batchType === 'pass' ? '批量通过核验' : '批量退回'}
        </h3>
      </div>
      <div class="p-6 space-y-4">
        <p class="text-gray-600">
          确定要对选中的 <span class="font-semibold text-gray-800">{selectedIds.size}</span> 个案件执行
          <span class="font-semibold {batchType === 'pass' ? 'text-green-600' : 'text-red-600'}">
            {batchType === 'pass' ? '批量通过' : '批量退回'}
          </span>
          操作吗？
        </p>

        {#if batchType === 'reject'}
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1.5">
              退回说明 <span class="text-red-500">*</span>
            </label>
            <textarea
              bind:value={batchNote}
              rows={3}
              placeholder="请填写退回原因"
              class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none resize-none"
            />
          </div>
        {/if}

        <div class="flex justify-end gap-3 pt-2">
          <button
            on:click={() => showBatchModal = false}
            class="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors"
          >
            取消
          </button>
          <button
            on:click={confirmBatchAudit}
            disabled={batchLoading || (batchType === 'reject' && !batchNote)}
            class="px-5 py-2.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed {
              batchType === 'pass' ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-red-600 text-white hover:bg-red-700'
            }"
          >
            {batchLoading ? '处理中...' : '确认'}
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}

{#if showBatchResult}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl w-full max-w-lg max-h-[80vh] overflow-hidden">
      <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
        <h3 class="text-lg font-semibold text-gray-800">批量处理结果</h3>
        <button on:click={() => showBatchResult = false} class="text-gray-400 hover:text-gray-600">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="p-6 overflow-y-auto max-h-[calc(80vh-64px)]">
        <div class="space-y-2">
          {#each batchResults as result}
            <div class="flex items-center gap-3 p-3 rounded-lg {result.success ? 'bg-green-50' : 'bg-red-50'}">
              <div class="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 {
                result.success ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'
              }">
                {#if result.success}
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                {:else}
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                {/if}
              </div>
              <div class="flex-1 min-w-0">
                <p class="font-medium text-sm {result.success ? 'text-green-800' : 'text-red-800'}">
                  {result.caseNo}
                </p>
                <p class="text-xs {result.success ? 'text-green-600' : 'text-red-600'} mt-0.5">
                  {result.message}
                </p>
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>
  </div>
{/if}
