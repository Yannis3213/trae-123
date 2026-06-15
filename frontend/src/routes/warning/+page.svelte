<script lang="ts">
  import { onMount } from 'svelte';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, BatchResult } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency, getDaysRemaining } from '$lib/utils/format';

  let normal: ClaimCase[] = [];
  let approaching: ClaimCase[] = [];
  let overdue: ClaimCase[] = [];
  let loading = false;
  let activeTab: 'normal' | 'approaching' | 'overdue' = 'overdue';
  let showBatchResult = false;
  let batchResults: BatchResult[] = [];
  let batchLoading = false;

  async function loadData() {
    loading = true;
    try {
      const result = await caseApi.getWarningQueue();
      normal = result.normal;
      approaching = result.approaching;
      overdue = result.overdue;
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  async function handleBatchAdvance() {
    if (overdue.length === 0) return;
    
    batchLoading = true;
    try {
      batchResults = await caseApi.batchAdvanceOverdue();
      showBatchResult = true;
      loadData();
    } catch (e) {
      console.error(e);
    } finally {
      batchLoading = false;
    }
  }

  function getCaseDetailPath(c: ClaimCase): string {
    return `/registration/${c.id}`;
  }

  onMount(() => {
    loadData();
  });

  $: currentList = activeTab === 'normal' ? normal : activeTab === 'approaching' ? approaching : overdue;
</script>

<div class="space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h2 class="text-2xl font-bold text-gray-800">到期预警队列</h2>
      <p class="text-gray-500 mt-1">查看临期及逾期案件，支持批量推进处理</p>
    </div>
    {#if overdue.length > 0}
      <button
        on:click={handleBatchAdvance}
        disabled={batchLoading}
        class="px-4 py-2.5 bg-orange-600 text-white rounded-lg font-medium hover:bg-orange-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
        {batchLoading ? '处理中...' : '逾期批量推进'}
      </button>
    {/if}
  </div>

  <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
    <button
      on:click={() => activeTab = 'normal'}
      class="p-5 rounded-xl border-2 text-left transition-all {
        activeTab === 'normal'
          ? 'border-green-500 bg-green-50'
          : 'border-gray-200 bg-white hover:border-gray-300'
      }"
    >
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-xl bg-green-100 flex items-center justify-center">
          <svg class="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div>
          <p class="text-2xl font-bold text-gray-800">{normal.length}</p>
          <p class="text-sm text-gray-500">正常</p>
        </div>
      </div>
    </button>

    <button
      on:click={() => activeTab = 'approaching'}
      class="p-5 rounded-xl border-2 text-left transition-all {
        activeTab === 'approaching'
          ? 'border-yellow-500 bg-yellow-50'
          : 'border-gray-200 bg-white hover:border-gray-300'
      }"
    >
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-xl bg-yellow-100 flex items-center justify-center">
          <svg class="w-6 h-6 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div>
          <p class="text-2xl font-bold text-gray-800">{approaching.length}</p>
          <p class="text-sm text-gray-500">临期（3天内）</p>
        </div>
      </div>
    </button>

    <button
      on:click={() => activeTab = 'overdue'}
      class="p-5 rounded-xl border-2 text-left transition-all {
        activeTab === 'overdue'
          ? 'border-red-500 bg-red-50'
          : 'border-gray-200 bg-white hover:border-gray-300'
      }"
    >
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center">
          <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <div>
          <p class="text-2xl font-bold text-gray-800">{overdue.length}</p>
          <p class="text-sm text-gray-500">已逾期</p>
        </div>
      </div>
    </button>
  </div>

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
      <h3 class="font-semibold text-gray-800">
        {activeTab === 'normal' ? '正常案件' : activeTab === 'approaching' ? '临期案件' : '逾期案件'}
      </h3>
      <p class="text-sm text-gray-500">共 {currentList.length} 条记录</p>
    </div>
    
    {#if loading}
      <div class="p-12 text-center text-gray-500">加载中...</div>
    {:else if currentList.length === 0}
      <div class="p-12 text-center text-gray-500">
        {activeTab === 'normal' ? '暂无正常案件' : activeTab === 'approaching' ? '暂无临期案件' : '暂无逾期案件'}
      </div>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
          <tr class="text-left text-sm text-gray-600">
            <th class="px-6 py-3 font-medium">案件编号</th>
            <th class="px-6 py-3 font-medium">客户姓名</th>
            <th class="px-6 py-3 font-medium">险种</th>
            <th class="px-6 py-3 font-medium">报案金额</th>
            <th class="px-6 py-3 font-medium">优先级</th>
            <th class="px-6 py-3 font-medium">状态</th>
            <th class="px-6 py-3 font-medium">责任人</th>
            <th class="px-6 py-3 font-medium">截止时间</th>
            <th class="px-6 py-3 font-medium">剩余天数</th>
            <th class="px-6 py-3 font-medium">操作</th>
          </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            {#each currentList as caseItem}
              <tr class="hover:bg-gray-50 transition-colors">
                <td class="px-6 py-4">
                  <span class="text-sm font-medium text-primary-600">{caseItem.caseNo}</span>
                </td>
                <td class="px-6 py-4 text-sm text-gray-700">{caseItem.customerName}</td>
                <td class="px-6 py-4 text-sm text-gray-600">{caseItem.insuranceType}</td>
                <td class="px-6 py-4 text-sm text-gray-700 font-medium">{formatCurrency(caseItem.claimAmount)}</td>
                <td class="px-6 py-4">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {priorityColors[caseItem.priority]}">
                    {priorityLabels[caseItem.priority]}
                  </span>
                </td>
                <td class="px-6 py-4">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {statusColors[caseItem.status]}">
                    {statusLabels[caseItem.status]}
                  </span>
                </td>
                <td class="px-6 py-4 text-sm text-gray-600">{caseItem.registrar}</td>
                <td class="px-6 py-4 text-sm text-gray-600">{formatDate(caseItem.deadline, 'YYYY-MM-DD')}</td>
                <td class="px-6 py-4">
                  <span class="text-sm font-medium {
                    getDaysRemaining(caseItem.deadline) < 0 ? 'text-red-600' :
                    getDaysRemaining(caseItem.deadline) <= 3 ? 'text-orange-600' :
                    'text-green-600'
                  }">
                    {#if getDaysRemaining(caseItem.deadline) < 0}
                      逾期{Math.abs(getDaysRemaining(caseItem.deadline))}天
                    {:else}
                      {getDaysRemaining(caseItem.deadline)}天
                    {/if}
                  </span>
                </td>
                <td class="px-6 py-4">
                  <a
                    href={getCaseDetailPath(caseItem)}
                    class="text-sm text-primary-600 hover:text-primary-700 font-medium"
                  >
                    查看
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

{#if showBatchResult}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl w-full max-w-lg max-h-[80vh] overflow-hidden">
      <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
        <h3 class="text-lg font-semibold text-gray-800">批量推进结果</h3>
        <button on:click={() => showBatchResult = false} class="text-gray-400 hover:text-gray-600">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="p-6 overflow-y-auto max-h-[calc(80vh-64px)]">
        <div class="mb-4 p-4 bg-gray-50 rounded-lg">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <p class="text-sm text-gray-500">总处理数</p>
              <p class="text-xl font-bold text-gray-800">{batchResults.length}</p>
            </div>
            <div>
              <p class="text-sm text-gray-500">成功/失败</p>
              <p class="text-xl font-bold">
                <span class="text-green-600">{batchResults.filter(r => r.success).length}</span>
                <span class="text-gray-400">/</span>
                <span class="text-red-600">{batchResults.filter(r => !r.success).length}</span>
              </p>
            </div>
          </div>
        </div>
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
