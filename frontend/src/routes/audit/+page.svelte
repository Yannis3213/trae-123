<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, Priority, ClaimStatus, BatchResult, BatchProcessRequest } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency, getWarningLevel } from '$lib/utils/format';
  import BatchResultModal from '$lib/components/BatchResultModal.svelte';
  import AttachmentSection from '$lib/components/AttachmentSection.svelte';
  import type { AttachmentInput } from '$lib/types';

  let cases: ClaimCase[] = [];
  let loading = false;
  let selectedIds = new Set<number>();

  let showBatchModal = false;
  let batchAction: 'approve' | 'return' = 'approve';
  let batchRemark = '';
  let batchPayoutAmount = '';
  let batchPayoutAttachments: AttachmentInput[] = [];
  let batchLoading = false;
  let batchError = '';

  let showResultModal = false;
  let batchResults: BatchResult[] = [];
  let batchSuccessCount = 0;
  let batchFailedCount = 0;
  let currentBatchNo = '';

  async function loadCases() {
    loading = true;
    try {
      cases = await caseApi.getQueue();
      selectedIds.clear();
    } catch (e) {
      console.error(e);
    } finally {
      loading = false;
    }
  }

  function toggleAll() {
    if (selectedIds.size === cases.length) {
      selectedIds.clear();
    } else {
      selectedIds = new Set(cases.map(c => c.id));
    }
  }

  function toggleOne(id: number) {
    const s = new Set(selectedIds);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    selectedIds = s;
  }

  function openBatch(action: 'approve' | 'return') {
    if (selectedIds.size === 0) { alert('请至少选择一条案件'); return; }
    batchAction = action;
    batchRemark = '';
    batchPayoutAmount = '';
    batchPayoutAttachments = [];
    batchError = '';
    showBatchModal = true;
  }

  function onPayoutAttachmentsChange(e: CustomEvent<{ files: AttachmentInput[]; hasAny: boolean }>) {
    batchPayoutAttachments = e.detail.files;
  }

  async function confirmBatch() {
    batchError = '';
    if (batchAction === 'return' && !batchRemark.trim()) {
      batchError = '批量退回必须填写原因';
      return;
    }
    if (batchAction === 'approve') {
      if (batchPayoutAmount && parseFloat(batchPayoutAmount) <= 0) {
        batchError = '请输入正确的赔付金额';
        return;
      }
      if (batchPayoutAttachments.length === 0) {
        batchError = '请至少上传一份赔付材料';
        return;
      }
    }
    batchLoading = true;
    try {
      const payload: BatchProcessRequest = {
        caseIds: Array.from(selectedIds),
        action: batchAction,
        remark: batchRemark.trim() || undefined,
        payoutAmount: batchPayoutAmount ? parseFloat(batchPayoutAmount) : undefined,
        payoutAttachments: batchAction === 'approve' ? batchPayoutAttachments : undefined
      };
      const result = await caseApi.batchProcess(payload);
      batchResults = result.results;
      batchSuccessCount = result.successCount;
      batchFailedCount = result.failedCount;
      currentBatchNo = result.batchNo || '';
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
      <h2 class="text-2xl font-bold text-gray-800">过程核验（核保专员）</h2>
      <p class="text-gray-500 mt-1">对理赔案件进行核保审核与批量处理</p>
    </div>
    <div class="flex gap-2">
      <button on:click={() => openBatch('approve')}
        class="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 text-sm disabled:opacity-50">
        批量审核通过
      </button>
      <button on:click={() => openBatch('return')}
        class="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 text-sm">
        批量退回
      </button>
      <button on:click={loadCases}
        class="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 text-sm">
        刷新
      </button>
    </div>
  </div>

  <div class="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
      <div>
        <h3 class="font-semibold text-gray-800">待审核案件</h3>
        <p class="text-sm text-gray-500 mt-1">
          共 {cases.length} 条 · 已选 {selectedIds.size} 条
        </p>
      </div>
    </div>

    {#if loading}
      <div class="p-12 text-center text-gray-500">加载中...</div>
    {:else if cases.length === 0}
      <div class="p-12 text-center text-gray-500">暂无待审核案件</div>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr class="text-left text-sm text-gray-600">
              <th class="px-4 py-3 font-medium w-12">
                <input type="checkbox"
                  checked={selectedIds.size === cases.length && cases.length > 0}
                  on:change={toggleAll} />
              </th>
              <th class="px-4 py-3 font-medium">案件编号</th>
              <th class="px-4 py-3 font-medium">标题</th>
              <th class="px-4 py-3 font-medium">客户</th>
              <th class="px-4 py-3 font-medium">险种</th>
              <th class="px-4 py-3 font-medium">报案金额</th>
              <th class="px-4 py-3 font-medium">优先级</th>
              <th class="px-4 py-3 font-medium">状态</th>
              <th class="px-4 py-3 font-medium">截止时间</th>
              <th class="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            {#each cases as caseItem}
              <tr class="hover:bg-gray-50">
                <td class="px-4 py-3">
                  <input type="checkbox"
                    checked={selectedIds.has(caseItem.id)}
                    on:change={() => toggleOne(caseItem.id)} />
                </td>
                <td class="px-4 py-3">
                  <span class="text-sm font-medium text-blue-600">{caseItem.caseNo}</span>
                </td>
                <td class="px-4 py-3 text-sm text-gray-800">{caseItem.title}</td>
                <td class="px-4 py-3 text-sm text-gray-700">{caseItem.customerName}</td>
                <td class="px-4 py-3 text-sm text-gray-600">{caseItem.insuranceType}</td>
                <td class="px-4 py-3 text-sm text-gray-700 font-medium">{formatCurrency(caseItem.claimAmount)}</td>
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
                <td class="px-4 py-3">
                  <div class="text-sm {
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'overdue' ? 'text-red-600 font-medium' :
                    getWarningLevel(caseItem.deadline, caseItem.status) === 'approaching' ? 'text-orange-600' : 'text-gray-600'
                  }">
                    {formatDate(caseItem.deadline, 'YYYY-MM-DD')}
                  </div>
                </td>
                <td class="px-4 py-3">
                  <a href={`/audit/${caseItem.id}`}
                    class="text-sm text-blue-600 hover:text-blue-700 font-medium">核验办理</a>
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
          {batchAction === 'approve' ? '批量审核通过' : '批量退回补正'}
        </h3>
        <p class="text-sm text-gray-500 mt-1">已选择 {selectedIds.size} 条案件</p>
      </div>
      <div class="p-6 space-y-4">
        {#if batchAction === 'approve'}
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">统一赔付金额（元，可选）</label>
            <input type="number" step="0.01" min="0" bind:value={batchPayoutAmount}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              placeholder="不填则使用报案金额" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              赔付材料附件 <span class="text-red-500">*</span>
            </label>
            <AttachmentSection
              evidenceType="payout"
              editable={true}
              required={true}
              attachments={[]}
              on:change={onPayoutAttachmentsChange} />
          </div>
        {/if}
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">
            {batchAction === 'approve' ? '审核意见（可选）' : '退回原因（必填）'}
            <span class="text-red-500">{batchAction === 'return' ? '*' : ''}</span>
          </label>
          <textarea bind:value={batchRemark} rows={3}
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            placeholder={batchAction === 'return' ? '请填写退回原因' : '请输入审核意见'}></textarea>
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
    title={batchAction === 'approve' ? '批量审核结果' : '批量退回结果'}
    batchNo={currentBatchNo}
    results={batchResults}
    successCount={batchSuccessCount}
    failedCount={batchFailedCount}
    onClose={closeResult} />
{/if}
