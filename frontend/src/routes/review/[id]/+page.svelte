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
  let showReviewModal = false;
  let reviewType: 'pass' | 'reject' = 'pass';
  let reviewNote = '';
  let submitting = false;

  async function loadCase() {
    const id = $page.params.id;
    if (!id) return;

    loading = true;
    try {
      caseData = await caseApi.get(id);
    } catch (e) {
      error = '加载案件详情失败';
    } finally {
      loading = false;
    }
  }

  function openReviewModal(passed: boolean) {
    reviewType = passed ? 'pass' : 'reject';
    reviewNote = '';
    showReviewModal = true;
  }

  async function handleReview() {
    if (!caseData) return;

    submitting = true;
    error = '';

    try {
      caseData = await caseApi.review(caseData.id, {
        passed: reviewType === 'pass',
        note: reviewNote,
        version: caseData.version
      });
      showReviewModal = false;
    } catch (e) {
      error = '操作失败，请重试';
    } finally {
      submitting = false;
    }
  }

  function goBack() {
    goto('/review');
  }

  onMount(() => {
    loadCase();
  });

  $: canReview = caseData?.status === 'UNDER_REVIEW';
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

  {#if canReview}
    <div class="bg-purple-50 border border-purple-200 rounded-xl p-4 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
          <svg class="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <div>
          <p class="font-medium text-purple-800">待复核</p>
          <p class="text-sm text-purple-600">请对案件进行最终复核，确认无误后归档</p>
        </div>
      </div>
      <div class="flex gap-3">
        <button
          on:click={() => openReviewModal(false)}
          class="px-5 py-2.5 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors"
        >
          退回
        </button>
        <button
          on:click={() => openReviewModal(true)}
          class="px-5 py-2.5 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
        >
          复核归档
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
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 space-y-6">
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-semibold text-gray-800 mb-4">报案信息</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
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
            <div>
              <label class="text-sm text-gray-500">报案时间</label>
              <p class="text-base font-medium text-gray-800 mt-1">{formatDate(caseData.reportTime)}</p>
            </div>
            <div>
              <label class="text-sm text-gray-500">截止时间</label>
              <p class="text-base font-medium text-gray-800 mt-1">{formatDate(caseData.deadline, 'YYYY-MM-DD')}</p>
            </div>
          </div>
          <div class="mt-4">
            <label class="text-sm text-gray-500">报案内容</label>
            <p class="text-base text-gray-700 mt-1 leading-relaxed bg-gray-50 p-4 rounded-lg">
              {caseData.reportContent}
            </p>
          </div>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-semibold text-gray-800 mb-4">补正材料</h3>
          {#if caseData.supplementNote}
            <div>
              <label class="text-sm text-gray-500">补正说明</label>
              <p class="text-base text-gray-700 mt-1 leading-relaxed bg-gray-50 p-4 rounded-lg">
                {caseData.supplementNote}
              </p>
            </div>
            <div class="mt-4">
              <label class="text-sm text-gray-500">补正附件</label>
              <p class="text-base text-gray-700 mt-1">
                {#if caseData.supplementAttachment}
                  <span class="inline-flex items-center gap-2 text-primary-600">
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
            <p class="text-gray-400 text-center py-4">暂无补正材料</p>
          {/if}
        </div>
      </div>

      <div class="space-y-6">
        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-semibold text-gray-800 mb-4">赔付信息</h3>
          <div class="space-y-4">
            <div>
              <label class="text-sm text-gray-500">赔付金额</label>
              <p class="text-2xl font-bold text-green-600 mt-1">
                {caseData.payoutAmount ? formatCurrency(caseData.payoutAmount) : '-'}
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
          </div>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 class="font-semibold text-gray-800 mb-4">案件信息</h3>
          <div class="space-y-3">
            <div class="flex justify-between items-center">
              <span class="text-sm text-gray-500">优先级</span>
              <span class="px-2.5 py-1 text-xs font-medium rounded-full {priorityColors[caseData.priority]}">
                {priorityLabels[caseData.priority]}
              </span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-sm text-gray-500">状态</span>
              <span class="px-2.5 py-1 text-xs font-medium rounded-full {statusColors[caseData.status]}">
                {statusLabels[caseData.status]}
              </span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-sm text-gray-500">责任人</span>
              <span class="text-sm text-gray-700">{caseData.registrar}</span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-sm text-gray-500">复核人</span>
              <span class="text-sm text-gray-700">{caseData.reviewer || '-'}</span>
            </div>
          </div>
        </div>

        {#if caseData.reviewNote}
          <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 class="font-semibold text-gray-800 mb-4">复核意见</h3>
            <p class="text-base text-gray-700 leading-relaxed bg-gray-50 p-4 rounded-lg">
              {caseData.reviewNote}
            </p>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

{#if showReviewModal}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl w-full max-w-md">
      <div class="px-6 py-4 border-b border-gray-100">
        <h3 class="text-lg font-semibold text-gray-800">
          {reviewType === 'pass' ? '复核归档' : '退回案件'}
        </h3>
      </div>
      <form on:submit|preventDefault={handleReview} class="p-6 space-y-4">
        <p class="text-gray-600">
          确定要对案件 <span class="font-semibold">{caseData?.caseNo}</span> 执行
          <span class="font-semibold {reviewType === 'pass' ? 'text-green-600' : 'text-red-600'}">
            {reviewType === 'pass' ? '复核归档' : '退回'}
          </span>
          操作吗？
        </p>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">
            复核意见 {#if reviewType === 'reject'}<span class="text-red-500">*</span>{/if}
          </label>
          <textarea
            bind:value={reviewNote}
            rows={3}
            placeholder="请填写复核意见"
            class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none resize-none"
          />
        </div>

        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            on:click={() => showReviewModal = false}
            class="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting}
            class="px-5 py-2.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed {
              reviewType === 'pass' ? 'bg-green-600 text-white hover:bg-green-700' : 'bg-red-600 text-white hover:bg-red-700'
            }"
          >
            {submitting ? '处理中...' : '确认'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
