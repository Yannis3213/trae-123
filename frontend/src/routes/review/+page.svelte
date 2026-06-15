<script lang="ts">
  import { onMount } from 'svelte';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency, getWarningLevel } from '$lib/utils/format';

  let cases: ClaimCase[] = [];
  let loading = false;
  let currentTab: 'pending' | 'completed' = 'pending';

  async function loadCases() {
    loading = true;
    try {
      const result = await caseApi.list();
      if (currentTab === 'pending') {
        cases = result.list.filter(c => c.status === 'UNDER_REVIEW');
      } else {
        cases = result.list.filter(c => c.status === 'COMPLETED');
      }
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function switchTab(tab: 'pending' | 'completed') {
    currentTab = tab;
    loadCases();
  }

  onMount(() => {
    loadCases();
  });
</script>

<div class="space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h2 class="text-2xl font-bold text-gray-800">复核归档</h2>
      <p class="text-gray-500 mt-1">业务负责人对案件进行最终复核并归档</p>
    </div>
  </div>

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    <div class="border-b border-gray-100">
      <nav class="flex gap-1 px-4">
        <button
          on:click={() => switchTab('pending')}
          class="px-4 py-3 text-sm font-medium border-b-2 transition-colors {
            currentTab === 'pending'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }"
        >
          待复核
        </button>
        <button
          on:click={() => switchTab('completed')}
          class="px-4 py-3 text-sm font-medium border-b-2 transition-colors {
            currentTab === 'completed'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }"
        >
          已归档
        </button>
      </nav>
    </div>

    <div class="px-6 py-4 flex items-center justify-between border-b border-gray-100">
      <h3 class="font-semibold text-gray-800">
        {currentTab === 'pending' ? '待复核案件' : '已归档案件'}
      </h3>
      <p class="text-sm text-gray-500">共 {cases.length} 条记录</p>
    </div>
    
    {#if loading}
      <div class="p-12 text-center text-gray-500">加载中...</div>
    {:else if cases.length === 0}
      <div class="p-12 text-center text-gray-500">
        {currentTab === 'pending' ? '暂无待复核案件' : '暂无已归档案件'}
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
              <th class="px-6 py-3 font-medium">赔付金额</th>
              <th class="px-6 py-3 font-medium">优先级</th>
              <th class="px-6 py-3 font-medium">状态</th>
              <th class="px-6 py-3 font-medium">核赔人</th>
              <th class="px-6 py-3 font-medium">截止时间</th>
              <th class="px-6 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            {#each cases as caseItem}
              <tr class="hover:bg-gray-50 transition-colors">
                <td class="px-6 py-4">
                  <span class="text-sm font-medium text-primary-600">{caseItem.caseNo}</span>
                </td>
                <td class="px-6 py-4 text-sm text-gray-700">{caseItem.customerName}</td>
                <td class="px-6 py-4 text-sm text-gray-600">{caseItem.insuranceType}</td>
                <td class="px-6 py-4 text-sm text-gray-700 font-medium">{formatCurrency(caseItem.claimAmount)}</td>
                <td class="px-6 py-4 text-sm text-green-600 font-medium">
                  {caseItem.payoutAmount ? formatCurrency(caseItem.payoutAmount) : '-'}
                </td>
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
                <td class="px-6 py-4 text-sm text-gray-600">{caseItem.auditor || '-'}</td>
                <td class="px-6 py-4">
                  <div class="text-sm {
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'overdue' ? 'text-red-600 font-medium' :
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'approaching' ? 'text-orange-600' :
                    'text-gray-600'
                  }">
                    {formatDate(caseItem.deadline, 'YYYY-MM-DD')}
                  </div>
                </td>
                <td class="px-6 py-4">
                  <a
                    href={`/review/${caseItem.id}`}
                    class="text-sm text-primary-600 hover:text-primary-700 font-medium"
                  >
                    {currentTab === 'pending' ? '复核' : '查看'}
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
