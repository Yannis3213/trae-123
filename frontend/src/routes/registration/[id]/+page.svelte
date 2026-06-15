<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors, userStore } from '$lib/store/user';
  import { formatDate, formatCurrency } from '$lib/utils/format';
  import { goto } from '$app/navigation';

  let caseData: ClaimCase | null = null;
  let loading = true;
  let error = '';
  let activeTab = 'basic';
  let editing = false;
  let submitting = false;

  let supplementNote = '';
  let supplementAttachment = '';
  let showSupplementModal = false;

  async function loadCase() {
    const id = $page.params.id;
    if (!id) return;

    loading = true;
    try {
      caseData = await caseApi.get(id);
      supplementNote = caseData.supplementNote || '';
      supplementAttachment = caseData.supplementAttachment || '';
    } catch (e) {
      error = '加载案件详情失败';
    } finally {
      loading = false;
    }
  }

  async function submitSupplement() {
    if (!caseData) return;
    if (!supplementNote) {
      error = '请填写补正说明';
      return;
    }

    submitting = true;
    error = '';

    try {
      caseData = await caseApi.submitSupplement(caseData.id, {
        supplementNote,
        supplementAttachment,
        version: caseData.version
      });
      showSupplementModal = false;
    } catch (e) {
      error = '提交补正失败';
    } finally {
      submitting = false;
    }
  }

  function goBack() {
    goto('/registration');
  }

  onMount(() => {
    loadCase();
  });

  $: canSupplement = caseData?.status === 'PENDING_SUPPLEMENT' || caseData?.status === 'RETURNED';
  $: isRegistrar = $userStore?.role === 'REGISTRAR';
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
            { key: 'basic', label: '基本信息' },
            { key: 'supplement', label: '补正材料' },
            { key: 'payout', label: '赔付信息' },
            { key: 'record', label: '处理记录' }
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
                <label class="text-sm text-gray-500">创建时间</label>
                <p class="text-base font-medium text-gray-800 mt-1">{formatDate(caseData.createdAt)}</p>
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

            {#if canSupplement && isRegistrar}
              <div class="pt-4 border-t border-gray-100">
                <button
                  on:click={() => showSupplementModal = true}
                  class="px-4 py-2 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 transition-colors"
                >
                  {caseData.supplementNote ? '重新提交补正' : '提交补正材料'}
                </button>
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
            {:else}
              <div class="text-center py-8 text-gray-400">
                暂无赔付信息
              </div>
            {/if}
          </div>
        {/if}

        {#if activeTab === 'record'}
          <div class="space-y-4">
            <div class="relative">
              <div class="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>
              <div class="space-y-5">
                <div class="relative pl-10">
                  <div class="absolute left-2 w-4 h-4 rounded-full bg-green-500 border-4 border-green-100"></div>
                  <div>
                    <p class="font-medium text-gray-800">案件创建</p>
                    <p class="text-sm text-gray-500 mt-0.5">{caseData.registrar} · {formatDate(caseData.createdAt)}</p>
                  </div>
                </div>

                {#if caseData.supplementNote}
                  <div class="relative pl-10">
                    <div class="absolute left-2 w-4 h-4 rounded-full bg-blue-500 border-4 border-blue-100"></div>
                    <div>
                      <p class="font-medium text-gray-800">提交补正材料</p>
                      <p class="text-sm text-gray-500 mt-0.5">{caseData.registrar}</p>
                    </div>
                  </div>
                {/if}

                {#if caseData.auditor && caseData.status !== 'PENDING_SUPPLEMENT'}
                  <div class="relative pl-10">
                    <div class="absolute left-2 w-4 h-4 rounded-full bg-yellow-500 border-4 border-yellow-100"></div>
                    <div>
                      <p class="font-medium text-gray-800">
                        {caseData.status === 'RETURNED' ? '核保退回' : '核保通过'}
                      </p>
                      <p class="text-sm text-gray-500 mt-0.5">{caseData.auditor}</p>
                    </div>
                  </div>
                {/if}

                {#if caseData.reviewer}
                  <div class="relative pl-10">
                    <div class="absolute left-2 w-4 h-4 rounded-full bg-purple-500 border-4 border-purple-100"></div>
                    <div>
                      <p class="font-medium text-gray-800">
                        {caseData.status === 'COMPLETED' ? '复核归档' : '复核退回'}
                      </p>
                      <p class="text-sm text-gray-500 mt-0.5">{caseData.reviewer}</p>
                      {#if caseData.reviewNote}
                        <p class="text-sm text-gray-600 mt-2 bg-gray-50 p-3 rounded-lg">
                          {caseData.reviewNote}
                        </p>
                      {/if}
                    </div>
                  </div>
                {/if}
              </div>
            </div>
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

{#if showSupplementModal}
  <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <div class="bg-white rounded-2xl w-full max-w-lg">
      <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
        <h3 class="text-lg font-semibold text-gray-800">提交补正材料</h3>
        <button on:click={() => showSupplementModal = false} class="text-gray-400 hover:text-gray-600">
          <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <form on:submit|preventDefault={submitSupplement} class="p-6 space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">
            补正说明 <span class="text-red-500">*</span>
          </label>
          <textarea
            bind:value={supplementNote}
            rows={4}
            placeholder="请填写补正说明"
            class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none resize-none"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1.5">
            补正附件
          </label>
          <input
            type="text"
            bind:value={supplementAttachment}
            placeholder="输入附件文件名（模拟）"
            class="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
          />
          <p class="text-xs text-gray-400 mt-1">演示环境，请输入文件名模拟上传</p>
        </div>
        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            on:click={() => showSupplementModal = false}
            class="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting}
            class="px-5 py-2.5 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? '提交中...' : '提交补正'}
          </button>
        </div>
      </form>
    </div>
  </div>
{/if}
