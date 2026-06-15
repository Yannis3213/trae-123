<script lang="ts">
  import { onMount } from 'svelte';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, Priority, ClaimStatus } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency, getWarningLevel } from '$lib/utils/format';
  import NewCaseForm from '$lib/components/NewCaseForm.svelte';

  let cases: ClaimCase[] = [];
  let loading = false;
  let showNewModal = false;

  let filters = {
    registrar: '',
    priority: '' as Priority | '',
    status: '' as ClaimStatus | '',
    deadlineFrom: '',
    deadlineTo: ''
  };

  async function loadCases() {
    loading = true;
    try {
      const params: Record<string, string | undefined> = {};
      if (filters.registrar) params.registrar = filters.registrar;
      if (filters.priority) params.priority = filters.priority;
      if (filters.status) params.status = filters.status;
      if (filters.deadlineFrom) params.deadlineFrom = filters.deadlineFrom;
      if (filters.deadlineTo) params.deadlineTo = filters.deadlineTo;

      const result = await caseApi.list(params);
      cases = result.list;
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function resetFilters() {
    filters = {
      registrar: '',
      priority: '',
      status: '',
      deadlineFrom: '',
      deadlineTo: ''
    };
    loadCases();
  }

  onMount(() => {
    loadCases();
  });
</script>

<div class="space-y-6">
  <div class="flex items-center justify-between">
    <div>
      <h2 class="text-2xl font-bold text-gray-800">理赔案件登记</h2>
      <p class="text-gray-500 mt-1">管理理赔案件的登记、补正与提交</p>
    </div>
    <button
      on:click={() => showNewModal = true}
      class="px-4 py-2.5 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 transition-colors flex items-center gap-2"
    >
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
      </svg>
      新建案件
    </button>
  </div>

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1.5">责任人</label>
        <input
          type="text"
          bind:value={filters.registrar}
          on:change={loadCases}
          placeholder="输入责任人姓名"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm"
        />
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1.5">优先级</label>
        <select
          bind:value={filters.priority}
          on:change={loadCases}
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm"
        >
          <option value="">全部</option>
          <option value="LOW">低</option>
          <option value="MEDIUM">中</option>
          <option value="HIGH">高</option>
          <option value="URGENT">紧急</option>
        </select>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1.5">状态</label>
        <select
          bind:value={filters.status}
          on:change={loadCases}
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm"
        >
          <option value="">全部</option>
          <option value="PENDING_SUPPLEMENT">待补正</option>
          <option value="UNDER_REVIEW">复核中</option>
          <option value="COMPLETED">办结</option>
          <option value="RETURNED">退回</option>
        </select>
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1.5">截止时间从</label>
        <input
          type="date"
          bind:value={filters.deadlineFrom}
          on:change={loadCases}
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm"
        />
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1.5">截止时间至</label>
        <input
          type="date"
          bind:value={filters.deadlineTo}
          on:change={loadCases}
          class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm"
        />
      </div>
    </div>
    <div class="mt-4 flex justify-end">
      <button
        on:click={resetFilters}
        class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm transition-colors"
      >
        重置筛选
      </button>
    </div>
  </div>

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100">
      <h3 class="font-semibold text-gray-800">案件列表</h3>
      <p class="text-sm text-gray-500 mt-1">共 {cases.length} 条记录</p>
    </div>
    
    {#if loading}
      <div class="p-12 text-center text-gray-500">加载中...</div>
    {:else if cases.length === 0}
      <div class="p-12 text-center text-gray-500">暂无案件数据</div>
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
                    href={`/registration/${caseItem.id}`}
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

{#if showNewModal}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
      <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
        <h3 class="text-lg font-semibold text-gray-800">新建理赔案件</h3>
        <button on:click={() => showNewModal = false} class="text-gray-400 hover:text-gray-600">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="p-6 overflow-y-auto max-h-[calc(90vh-130px)]">
        <NewCaseForm
          on:created={() => {
            showNewModal = false;
            loadCases();
          }}
          on:cancel={() => showNewModal = false}
        />
      </div>
    </div>
  </div>
{/if}

