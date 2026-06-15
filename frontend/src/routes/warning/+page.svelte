<script lang="ts">
  import { onMount } from 'svelte';
  import { userStore } from '$lib/store/user';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, WarningQueue, BatchProcessResponse } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency } from '$lib/utils/format';
  import BatchResultModal from '$lib/components/BatchResultModal.svelte';
  import { get } from 'svelte/store';

  let queue: WarningQueue | null = null;
  let loading = false;
  let activeTab: 'normal' | 'approaching' | 'overdue' = 'normal';

  let advancing = false;
  let advanceError = '';
  let showResult = false;
  let advanceResult: BatchProcessResponse | null = null;

  $: user = get(userStore);

  async function loadQueue() {
    loading = true;
    try {
      queue = await caseApi.getWarningQueue();
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  let currentList: ClaimCase[] = [];
  $: currentList = queue
    ? activeTab === 'normal' ? queue.normal
      : activeTab === 'approaching' ? queue.approaching
      : queue.overdue
    : [];

  async function advanceOverdue() {
    advanceError = '';
    advancing = true;
    try {
      const result = await caseApi.batchAdvanceOverdue();
      advanceResult = result;
      showResult = true;
    } catch (e: any) {
      advanceError = e?.message || '推进失败';
    } finally {
      advancing = false;
    }
  }

  function closeResult() {
    showResult = false;
    loadQueue();
  }

  onMount(() => { loadQueue(); });
</script>

<div class="space-y-6 pb-10">
  <div class="flex items-center justify-between">
    <div>
      <h2 class="text-2xl font-bold text-gray-800">到期预警队列</h2>
      <p class="text-gray-500 mt-1">按截止时间将案件分为正常、临期、逾期三级</p>
    </div>
    <div class="flex gap-2">
      {#if user?.role === 'REVIEWER'}
        <button on:click={advanceOverdue} disabled={advancing}
          class="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 text-sm">
          {advancing ? '推进中...' : '逾期批量推进'}
        </button>
      {/if}
      <button on:click={loadQueue}
        class="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 text-sm">刷新</button>
    </div>
  </div>

  {#if advanceError}
    <div class="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl">{advanceError}</div>
  {/if}

  <div class="grid grid-cols-3 gap-4">
    <button on:click={() => activeTab = 'normal'}
      class="p-4 rounded-xl border-2 text-left {activeTab === 'normal' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 bg-white hover:border-gray-300'}">
      <div class="text-3xl font-bold text-gray-800">{queue?.normal.length || 0}</div>
      <div class="text-sm text-green-600 mt-1">正常案件</div>
      <div class="text-xs text-gray-500 mt-0.5">截止时间 > 3天</div>
    </button>
    <button on:click={() => activeTab = 'approaching'}
      class="p-4 rounded-xl border-2 text-left {activeTab === 'approaching' ? 'border-orange-600 bg-orange-50' : 'border-gray-200 bg-white hover:border-gray-300'}">
      <div class="text-3xl font-bold text-gray-800">{queue?.approaching.length || 0}</div>
      <div class="text-sm text-orange-600 mt-1">临期案件</div>
      <div class="text-xs text-gray-500 mt-0.5">3天内到期</div>
    </button>
    <button on:click={() => activeTab = 'overdue'}
      class="p-4 rounded-xl border-2 text-left {activeTab === 'overdue' ? 'border-red-600 bg-red-50' : 'border-gray-200 bg-white hover:border-gray-300'}">
      <div class="text-3xl font-bold text-gray-800">{queue?.overdue.length || 0}</div>
      <div class="text-sm text-red-600 mt-1">逾期案件</div>
      <div class="text-xs text-gray-500 mt-0.5">已超过截止时间</div>
    </button>
  </div>

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100">
      <h3 class="font-semibold text-gray-800">
        {activeTab === 'normal' ? '正常案件' : activeTab === 'approaching' ? '临期案件' : '逾期案件'}
      </h3>
    </div>
    {#if loading}
      <div class="p-12 text-center text-gray-500">加载中...</div>
    {:else if currentList.length === 0}
      <div class="p-12 text-center text-gray-500">暂无案件</div>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr class="text-left text-sm text-gray-600">
              <th class="px-4 py-3 font-medium">案件编号</th>
              <th class="px-4 py-3 font-medium">标题</th>
              <th class="px-4 py-3 font-medium">客户</th>
              <th class="px-4 py-3 font-medium">金额</th>
              <th class="px-4 py-3 font-medium">优先级</th>
              <th class="px-4 py-3 font-medium">状态</th>
              <th class="px-4 py-3 font-medium">登记员</th>
              <th class="px-4 py-3 font-medium">截止时间</th>
              <th class="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            {#each currentList as c}
              <tr class="hover:bg-gray-50">
                <td class="px-4 py-3"><span class="text-sm font-medium text-blue-600">{c.caseNo}</span></td>
                <td class="px-4 py-3 text-sm text-gray-800">{c.title}</td>
                <td class="px-4 py-3 text-sm text-gray-700">{c.customerName}</td>
                <td class="px-4 py-3 text-sm text-gray-700 font-medium">{formatCurrency(c.claimAmount)}</td>
                <td class="px-4 py-3">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {priorityColors[c.priority]}">
                    {priorityLabels[c.priority]}
                  </span>
                </td>
                <td class="px-4 py-3">
                  <span class="px-2.5 py-1 text-xs font-medium rounded-full {statusColors[c.status]}">
                    {statusLabels[c.status]}
                  </span>
                </td>
                <td class="px-4 py-3 text-sm text-gray-600">{c.registrar}</td>
                <td class="px-4 py-3 text-sm {activeTab === 'overdue' ? 'text-red-600 font-medium' : activeTab === 'approaching' ? 'text-orange-600' : 'text-gray-600'}">
                  {formatDate(c.deadline, 'YYYY-MM-DD HH:mm')}
                </td>
                <td class="px-4 py-3">
                  {#if c.status === 'COMPLETED'}
                    <a href={`/review/${c.id}`} class="text-sm text-blue-600 hover:text-blue-700 font-medium">详情</a>
                  {:else if c.status === 'UNDER_REVIEW'}
                    {#if user?.role === 'AUDITOR'}
                      <a href={`/audit/${c.id}`} class="text-sm text-blue-600 hover:text-blue-700 font-medium">核验</a>
                    {:else if user?.role === 'REVIEWER'}
                      <a href={`/review/${c.id}`} class="text-sm text-blue-600 hover:text-blue-700 font-medium">复核</a>
                    {:else}
                      <a href={`/registration/${c.id}`} class="text-sm text-blue-600 hover:text-blue-700 font-medium">查看</a>
                    {/if}
                  {:else}
                    <a href={`/registration/${c.id}`} class="text-sm text-blue-600 hover:text-blue-700 font-medium">补正</a>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

{#if showResult && advanceResult}
  <BatchResultModal
    title="逾期批量推进结果"
    results={advanceResult.results}
    successCount={advanceResult.successCount}
    failedCount={advanceResult.failedCount}
    onClose={closeResult} />
{/if}
