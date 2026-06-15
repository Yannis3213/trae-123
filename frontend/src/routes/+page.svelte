<script lang="ts">
  import { goto } from '$app/navigation';
  import { userStore, roleLabels } from '$lib/store/user';
  import { onMount } from 'svelte';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase } from '$lib/types';

  let stats = {
    pending: 0,
    underReview: 0,
    completed: 0,
    returned: 0
  };

  let recentCases: ClaimCase[] = [];
  let warningCount = 0;

  onMount(async () => {
    if (!$userStore) {
      goto('/login');
      return;
    }

    try {
      const result = await caseApi.list();
      recentCases = result.list.slice(0, 5);
      stats = {
        pending: result.list.filter(c => c.status === 'PENDING_SUPPLEMENT').length,
        underReview: result.list.filter(c => c.status === 'UNDER_REVIEW').length,
        completed: result.list.filter(c => c.status === 'COMPLETED').length,
        returned: result.list.filter(c => c.status === 'RETURNED').length
      };

      const warning = await caseApi.getWarningQueue();
      warningCount = warning.overdue.length + warning.approaching.length;
    } catch (e) {
      console.error(e);
    }
  });

  $: role = $userStore?.role || 'REGISTRAR';

  const statCards = [
    { key: 'pending', label: '待补正', color: 'yellow', value: stats.pending, path: '/registration' },
    { key: 'underReview', label: '复核中', color: 'blue', value: stats.underReview, path: '/audit' },
    { key: 'completed', label: '已办结', color: 'green', value: stats.completed, path: '/review' },
    { key: 'returned', label: '已退回', color: 'red', value: stats.returned, path: '/registration' }
  ];
</script>

<div class="space-y-6">
  <div>
    <h2 class="text-2xl font-bold text-gray-800">欢迎回来，{$userStore?.name}</h2>
    <p class="text-gray-500 mt-1">当前角色：{roleLabels[role]}</p>
  </div>

  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
    {#each statCards as card}
      <a href={card.path} class="block p-6 bg-white rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow">
        <div class="flex items-center justify-between">
          <div>
            <p class="text-gray-500 text-sm">{card.label}</p>
            <p class="text-3xl font-bold text-gray-800 mt-2">{card.value}</p>
          </div>
          <div class="w-12 h-12 rounded-xl {
            card.color === 'yellow' ? 'bg-yellow-100' :
            card.color === 'blue' ? 'bg-blue-100' :
            card.color === 'green' ? 'bg-green-100' : 'bg-red-100'
          } flex items-center justify-center">
            <svg class="w-6 h-6 {
              card.color === 'yellow' ? 'text-yellow-600' :
              card.color === 'blue' ? 'text-blue-600' :
              card.color === 'green' ? 'text-green-600' : 'text-red-600'
            }" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
        </div>
      </a>
    {/each}
  </div>

  {#if warningCount > 0}
    <div class="p-4 bg-orange-50 border border-orange-200 rounded-xl">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
          <svg class="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <div class="flex-1">
          <p class="font-medium text-orange-800">到期预警提醒</p>
          <p class="text-sm text-orange-600">当前有 {warningCount} 个案件即将到期或已逾期，请及时处理</p>
        </div>
        <a href="/warning" class="px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 transition-colors">
          查看详情
        </a>
      </div>
    </div>
  {/if}

  <div class="bg-white rounded-xl shadow-sm border border-gray-100">
    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
      <h3 class="font-semibold text-gray-800">最近案件</h3>
      <a href="/registration" class="text-sm text-primary-600 hover:text-primary-700">查看全部 →</a>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full">
        <thead>
          <tr class="text-left text-sm text-gray-500 border-b border-gray-100">
            <th class="px-6 py-3 font-medium">案件编号</th>
            <th class="px-6 py-3 font-medium">客户姓名</th>
            <th class="px-6 py-3 font-medium">险种</th>
            <th class="px-6 py-3 font-medium">报案金额</th>
            <th class="px-6 py-3 font-medium">状态</th>
            <th class="px-6 py-3 font-medium">提交时间</th>
          </tr>
        </thead>
        <tbody>
          {#each recentCases as caseItem}
            <tr class="border-b border-gray-50 hover:bg-gray-50">
              <td class="px-6 py-4 text-sm font-medium text-primary-600">{caseItem.caseNo}</td>
              <td class="px-6 py-4 text-sm text-gray-700">{caseItem.customerName}</td>
              <td class="px-6 py-4 text-sm text-gray-600">{caseItem.insuranceType}</td>
              <td class="px-6 py-4 text-sm text-gray-700 font-medium">¥{caseItem.claimAmount.toLocaleString()}</td>
              <td class="px-6 py-4">
                <span class="px-2.5 py-1 text-xs font-medium rounded-full {
                  caseItem.status === 'PENDING_SUPPLEMENT' ? 'bg-yellow-100 text-yellow-700' :
                  caseItem.status === 'UNDER_REVIEW' ? 'bg-blue-100 text-blue-700' :
                  caseItem.status === 'COMPLETED' ? 'bg-green-100 text-green-700' :
                  'bg-red-100 text-red-700'
                }">
                  {caseItem.status === 'PENDING_SUPPLEMENT' ? '待补正' :
                   caseItem.status === 'UNDER_REVIEW' ? '复核中' :
                   caseItem.status === 'COMPLETED' ? '已办结' : '已退回'}
                </span>
              </td>
              <td class="px-6 py-4 text-sm text-gray-500">{caseItem.reportTime}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
</div>
