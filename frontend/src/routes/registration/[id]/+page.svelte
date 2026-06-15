<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, AttachmentInput } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors, evidenceTypeLabels } from '$lib/store/user';
  import { formatDate, formatCurrency, getWarningLevel } from '$lib/utils/format';
  import AttachmentSection from '$lib/components/AttachmentSection.svelte';

  let id = '';
  let claim: ClaimCase | null = null;
  let loading = false;
  let error = '';
  let successMsg = '';

  let supplementNotes = '';
  let supplementAttachments: AttachmentInput[] = [];
  let submitting = false;

  $: if ($page.params.id) id = $page.params.id;

  async function loadDetail() {
    loading = true;
    error = '';
    try {
      claim = await caseApi.get(id);
      supplementNotes = claim.supplementNotes || '';
    } catch (e: any) {
      error = e?.message || '加载失败';
    } finally {
      loading = false;
    }
  }

  function onSupplementChange(e: Event) {
    const detail = (e as CustomEvent).detail;
    supplementAttachments = detail.files || [];
  }

  async function submitSupplement() {
    error = '';
    successMsg = '';
    if (!claim) return;

    if (!supplementNotes.trim()) {
      error = '请填写补正说明';
      return;
    }
    if (supplementAttachments.length === 0) {
      error = '请至少上传一份补正材料附件';
      return;
    }

    submitting = true;
    try {
      claim = await caseApi.submitSupplement(String(claim.id), {
        supplementNotes: supplementNotes.trim(),
        supplementAttachments,
        version: claim.version
      });
      supplementAttachments = [];
      successMsg = '补正材料提交成功，案件已进入复核中';
    } catch (e: any) {
      error = e?.message || '提交失败';
    } finally {
      submitting = false;
    }
  }

  onMount(() => {
    loadDetail();
  });

  $: reportAtts = claim?.attachments.filter(a => a.evidenceType === 'report') || [];
  $: supplementAtts = claim?.attachments.filter(a => a.evidenceType === 'supplement') || [];
  $: payoutAtts = claim?.attachments.filter(a => a.evidenceType === 'payout') || [];
  $: canSupplement = claim && ['PENDING_SUPPLEMENT', 'RETURNED'].includes(claim.status);
</script>

<div class="space-y-6 pb-10">
  <div class="flex items-center justify-between">
    <div class="flex items-center gap-3">
      <button on:click={() => goto('/registration')} class="text-gray-500 hover:text-gray-700">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
      <h2 class="text-2xl font-bold text-gray-800">案件详情 - 登记员视角</h2>
    </div>
  </div>

  {#if loading}
    <div class="p-12 text-center text-gray-500 bg-white rounded-xl shadow-sm">加载中...</div>
  {:else if error && !claim}
    <div class="p-6 bg-red-50 border border-red-200 text-red-700 rounded-xl">{error}</div>
  {:else if claim}
    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <div class="flex flex-wrap gap-4 items-center justify-between">
        <div>
          <div class="flex items-center gap-3">
            <h3 class="text-xl font-semibold text-gray-800">{claim.title}</h3>
            <span class="px-2.5 py-1 text-xs font-medium rounded-full {statusColors[claim.status]}">
              {statusLabels[claim.status]}
            </span>
            <span class="px-2.5 py-1 text-xs font-medium rounded-full {priorityColors[claim.priority]}">
              {priorityLabels[claim.priority]}
            </span>
          </div>
          <div class="text-sm text-gray-500 mt-2">案件编号：{claim.caseNo}</div>
        </div>
        <div class="text-sm text-gray-600 space-y-1 text-right">
          <div>客户姓名：<span class="text-gray-800 font-medium">{claim.customerName}</span></div>
          <div>险种：<span class="text-gray-800 font-medium">{claim.insuranceType}</span></div>
          <div>报案金额：<span class="text-blue-600 font-semibold">{formatCurrency(claim.claimAmount)}</span></div>
          <div class="text-{
            getWarningLevel(claim.deadline, claim.status) === 'overdue' ? 'red' :
            getWarningLevel(claim.deadline, claim.status) === 'approaching' ? 'orange' : 'gray'
          }-600">
            截止时间：{formatDate(claim.deadline, 'YYYY-MM-DD HH:mm')}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5 pt-5 border-t border-gray-100 text-sm">
        <div><span class="text-gray-500">登记员：</span><span class="text-gray-800">{claim.registrar}</span></div>
        <div><span class="text-gray-500">核保专员：</span><span class="text-gray-800">{claim.auditor || '-'}</span></div>
        <div><span class="text-gray-500">复核负责人：</span><span class="text-gray-800">{claim.reviewer || '-'}</span></div>
        <div><span class="text-gray-500">报案时间：</span><span class="text-gray-800">{formatDate(claim.reportTime, 'YYYY-MM-DD HH:mm')}</span></div>
        <div><span class="text-gray-500">赔付金额：</span><span class="text-gray-800">{claim.payoutAmount ? formatCurrency(claim.payoutAmount) : '-'}</span></div>
        <div><span class="text-gray-500">版本号：</span><span class="text-gray-800">v{claim.version}</span></div>
      </div>
    </div>

    {#if successMsg}
      <div class="p-4 bg-green-50 border border-green-200 text-green-700 rounded-xl">{successMsg}</div>
    {/if}
    {#if error}
      <div class="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl">{error}</div>
    {/if}

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <AttachmentSection
        title="报案材料"
        attachments={reportAtts}
        evidenceType="report"
        editable={false}
        required={true} />
      <AttachmentSection
        title="补正附件"
        attachments={supplementAtts}
        evidenceType="supplement"
        editable={!!canSupplement}
        required={true}
        on:change={onSupplementChange} />
    </div>

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
      <h3 class="font-semibold text-gray-800 mb-3">报案内容</h3>
      <div class="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 rounded-md p-4 min-h-[80px]">
        {claim.reportContent || '（暂无）'}
      </div>
    </div>

    {#if payoutAtts.length > 0}
      <AttachmentSection
        title="赔付材料"
        attachments={payoutAtts}
        evidenceType="payout"
        editable={false} />
    {/if}

    {#if canSupplement}
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 class="font-semibold text-gray-800 mb-3">提交补正 <span class="text-red-500">*</span></h3>
        <textarea bind:value={supplementNotes} rows={3}
          class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          placeholder="请填写补正说明"></textarea>
        <div class="mt-4 flex justify-end gap-3">
          <button on:click={submitSupplement} disabled={submitting}
            class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 text-sm">
            {submitting ? '提交中...' : '提交补正材料'}
          </button>
        </div>
      </div>
    {:else}
      <div class="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-700">
        当前案件已进入后续处理阶段，无需补正操作。
      </div>
    {/if}

    {#if claim.exceptionReasons.length > 0}
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 class="font-semibold text-gray-800 mb-3">异常原因</h3>
        <div class="space-y-3">
          {#each claim.exceptionReasons as r}
            <div class="flex items-start gap-3 p-3 bg-red-50 rounded-md">
              <span class="text-red-500">⚠</span>
              <div class="flex-1">
                <div class="text-sm text-gray-800">{r.reason}</div>
                <div class="text-xs text-gray-500 mt-1">类型：{r.type}，操作人：{r.operator}，{formatDate(r.createdAt, 'YYYY-MM-DD HH:mm')}</div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
      <h3 class="font-semibold text-gray-800 mb-3">处理记录</h3>
      <div class="relative">
        <div class="absolute left-3 top-2 bottom-2 w-px bg-gray-200"></div>
        <div class="space-y-4">
          {#each claim.processRecords as r}
            <div class="relative pl-10">
              <div class="absolute left-1.5 top-1.5 w-3 h-3 rounded-full bg-blue-500 border-2 border-white ring-2 ring-blue-100"></div>
              <div class="bg-gray-50 rounded-md p-3">
                <div class="flex items-center justify-between text-sm">
                  <span class="font-medium text-gray-800">{r.action}</span>
                  <span class="text-gray-500 text-xs">{formatDate(r.createdAt, 'YYYY-MM-DD HH:mm')}</span>
                </div>
                <div class="text-xs text-gray-500 mt-1">
                  操作人：{r.operator}（{r.operatorRole}）
                  {#if r.fromStatus || r.toStatus}
                    · {statusLabels[r.fromStatus || ''] || '-'} → {statusLabels[r.toStatus || ''] || '-'}
                  {/if}
                </div>
                {#if r.remark}
                  <div class="text-sm text-gray-700 mt-2">{r.remark}</div>
                {/if}
              </div>
            </div>
          {/each}
        </div>
      </div>
    </div>
  {/if}
</div>
