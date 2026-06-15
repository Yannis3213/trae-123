<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency } from '$lib/utils/format';
  import { goto } from '$app/navigation';

  let caseData: ClaimCase | null = null;
  let loading = true;
  let error = '';
  let activeTab = 'basic';
  let showAuditModal = false;
  let auditType: 'pass' | 'reject' = 'pass';
  let auditNote = '';
  let payoutAmount = 0;
  let submitting = false;

  async function loadCase() {
    const id = $page.params.id;
    if (!id) return;

    loading = true;
    try {
      caseData = await caseApi.get(id);
      payoutAmount = caseData.claimAmount;
    } catch (e) {
      error = '加载案件详情失败';
    } finally {
      loading = false;
    }
  }

  function openAuditModal(passed: boolean) {
    auditType = passed ? 'pass' : 'reject';
    auditNote = '';
    showAuditModal = true;
  }

  async function handleAudit() {
    if (!caseData) return;

    if (auditType === 'reject' && !auditNote) {
      error = '请填写退回说明';
      return;
    }

    submitting = true;
    error = '';

    try {
      caseData = await caseApi.audit(caseData.id, {
        passed: auditType === 'pass',
        note: auditNote,
        payoutAmount: auditType === 'pass' ? payoutAmount : undefined,
        version: caseData.version
      });
      showAuditModal = false;
    } catch (e) {
      error = '操作失败，请重试';
    } finally {
      submitting = false;
    }
  }

  function goBack() {
    goto('/audit');
  }

  onMount(() => {
    loadCase();
  });
</script>

<div class="space-y-6">
  <div class="flex items-center gap-4">
    <button
      on:click={goBack}
      class="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
    >
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
      </svg>
    </button>
    <div>
      <h2 class="text-2xl font-bold text-gray-800">
        {caseData?.caseNo || '案件详情'}
      </h2>
      <p class="text-gray-500 text-sm mt-1">{caseData?.customerName} | {caseData?.insuranceType}</p>
    </div>
    <div class="ml-auto flex items-center gap-3">
      {#if caseData}
        <span class="px-3 py-1.5 text-sm font-medium rounded-full {priorityColors[caseData.priority]}">
          {priorityLabels[caseData.priority]}优先级
        </span>
        <span class="px-3 py-1.5 text-sm font-medium rounded-full {statusColors[caseData.status]}">
          {statusLabels[caseData.status]}
        </span>
      {/if}
    </div>
  </div>

  {#if error}
    <div class="p-4 bg-red-50 text-red-700 rounded-xl">
      {error}
    </div>
  {/if}

  {#if caseData && caseData.status === 'UNDER_REVIEW'}
    <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
          <svg class="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div>
          <p class="font-medium text-blue-800">待核验</p>
          <p class="text-sm text-blue-600">请核验报案信息和补正材料，然后执行通过或退回操作</p>
        </div>
      </div>
      <div class="flex gap-3">
        <button
          on:click={() => openAuditModal(false)}
          class="px-5 py-2.5 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors"
        >
          退回
        </button>
        <button
          on:click={() => openAuditModal(true)}
          class="px-5 py-2.5 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
        >
          通过核验
        </button>
      </div>
    </div>
  {/if}

  {#if loading}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center text-gray-500">
      加载中...
    </div>
  {:else if !caseData}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center text-gray-500">
      案件不存在
    </div>
  {:else}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <div class="border-b border-gray-100">
        <nav class="flex gap-1 px-4">
          {#each [
            { key: 'basic', label: '报案信息' },
            { key: 'supplement', label: '补正材料' },
            { key: 'payout', label: '赔付确认' }
          ] as tab}
            <button
              on:click={() => activeTab = tab.key}
              class="px-4 py-3 text-sm font-medium border-b-2 transition-colors {
                activeTab === tab.key
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }"
            >
              {tab.label}
            </button>
          {/each}
        </nav>
      </div>

      <div class="p-6">
        {#if activeTab === 'basic'}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="space-y-4">
              <div>
                <label class="text-sm text-gray-500">案件编号</label>
                <p class="text-base font-medium text-gray-800 mt-1">{caseData.caseNo}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">客户姓名</label>
                <p class="text-base font-medium text-gray-800 mt-1">{caseData.customerName}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">险种</label>
                <p class="text-base font-medium text-gray-800 mt-1">{caseData.insuranceType}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">报案金额</label>
                <p class="text-base font-medium text-gray-800 mt-1">{formatCurrency(caseData.claimAmount)}</p>
              </div>
            </div>
            <div class="space-y-4">
              <div>
                <label class="text-sm text-gray-500">报案时间</label>
                <p class="text-base font-medium text-gray-800 mt-1">{formatDate(caseData.reportTime)}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">截止时间</label>
                <p class="text-base font-medium text-gray-800 mt-1">{formatDate(caseData.deadline, 'YYYY-MM-DD')}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">责任人</label>
                <p class="text-base font-medium text-gray-800 mt-1">{caseData.registrar}</p>
              </div>
              <div>
                <label class="text-sm text-gray-500">优先级</label>
                <p class="text-base font-medium text-gray-800 mt-1">{priorityLabels[caseData.priority]}</p>
              </div>
            </div>
            <div class="md:col-span-2">
              <label class="text-sm text-gray-500">报案内容</label>
              <p class="text-base text-gray-700 mt-1 leading-relaxed bg-gray-50 p-4 rounded-lg">
                {caseData.reportContent}
              </p>
            </div>
          </div>
        {/if}

        {#if activeTab === 'supplement'}
          <div class="space-y-6">
            {#if caseData.supplementNote}
              <div>
                <label class="text-sm text-gray-500">补正说明</label>
                <p class="text-base text-gray-700 mt-1 leading-relaxed bg-gray-50 p-4 rounded-lg">
                  {caseData.supplementNote}
                </p>
              </div>
              <div>
                <label class="text-sm text-gray-500">补正附件</label>
                <p class="text-base text-gray-700 mt-1">
                  {#if caseData.supplementAttachment}
                    <span class="inline-flex items-center gap-2 text-primary-600 hover:text-primary-700">
                      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                      </svg>
                      {caseData.supplementAttachment}
                    </span>
                  {:else}
                    <span class="text-gray-400">暂无附件</span>
                  {/if}
                </p>
              </div>
            {:else}
              <div class="text-center py-8 text-gray-400">
                暂无补正材料
              </div>
            {/if}
          </div>
        {/if}

        {#if activeTab === 'payout'}
          <div class="space-y-4">
            {#if caseData.payoutAmount !== undefined}
              <div>
                <label class="text-sm text-gray-500">赔付金额</label>
                <p class="text-lg font-semibold text-green-600 mt-1">
                  {formatCurrency(caseData.payoutAmount)}
                </p>
              </div>
              <div>
                <label class="text-sm text-gray-500">赔付时间</label>
                <p class="text-base font-medium text-gray-800 mt-1">
                  {caseData.payoutTime ? formatDate(caseData.payoutTime) : '-'}
                </p>
              </div>
              <div>
                <label class="text-sm text-gray-500">核赔人</label>
                <p class="text-base font-medium text-gray-800 mt-1">
                  {caseData.auditor || '-'}
                </p>
              </div>
            {:else if caseData.status === 'UNDER_REVIEW'}
              <div class="text-center py-8">
                <p class="text-gray-500 mb-4">请先完成核验，通过后确认赔付金额</p>
              </div>
            {:else}
              <div class="text-center py-8 text-gray-400">
                暂无赔付信息
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

{#if showAuditModal}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl w-full max-w-md">
      <div class="px-6 py-4 border-b border-gray-100">
        <h3 class="text-lg font-semibold text-gray-800">
          {auditType === 'pass' ? '通过核验' : '退回案件'}
        </h3>
      </div>
      <form on:submit|preventDefault={handleAudit} class="p-6 space-y-4">
        {#if auditType === 'pass'}
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1.5">
              赔付金额（元）
            </label>
            <input
              type="number"
              bind:value={payoutAmount}
              min="0"
              class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
            />
            <p class="text-xs text-gray-500 mt-1">
              报案金额：{caseData ? formatCurrency(caseData.claimAmount) : '-'}
            </p>
          </div>
        {:else}
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1.5">
              退回说明 <span class="text-red-500">*</span>
            </label>
            <textarea
              bind:value={auditNote}
              rows={4}
              placeholder="请填写退回原因"
              class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none resize-none"
            />
          </div>
        {/if}

        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            on:click={() => showAuditModal = false}
            class="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting || (auditType === 'reject' && !auditNote)}
            class="px-5 py-2.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed {
              auditType === 'pass' ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-red-600 text-white hover:bg-red-700'
            }"
          >
            {submitting ? '处理中...' : '确认'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
