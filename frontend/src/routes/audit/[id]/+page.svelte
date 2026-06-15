<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { caseApi } from '$lib/api/cases';
  import type { ClaimCase, AttachmentInput, AuditCaseRequest } from '$lib/types';
  import { statusLabels, statusColors, priorityLabels, priorityColors } from '$lib/store/user';
  import { formatDate, formatCurrency, getWarningLevel } from '$lib/utils/format';
  import AttachmentSection from '$lib/components/AttachmentSection.svelte';

  let id = '';
  let claim: ClaimCase | null = null;
  let loading = false;
  let error = '';
  let successMsg = '';

  let action: 'approve' | 'return' = 'approve';
  let remark = '';
  let payoutAmount = '';
  let payoutAttachments: AttachmentInput[] = [];
  let submitting = false;

  $: if ($page.params.id) id = $page.params.id;

  async function loadDetail() {
    loading = true;
    error = '';
    try {
      claim = await caseApi.get(id);
      payoutAmount = claim.payoutAmount ? String(claim.payoutAmount) : '';
    } catch (e: any) {
      error = e?.message || '加载失败';
    } finally {
      loading = false;
    }
  }

  function onPayoutChange(e: Event) {
    const detail = (e as CustomEvent).detail;
    payoutAttachments = detail.files || [];
  }

  async function submitAudit() {
    error = '';
    successMsg = '';
    if (!claim) return;

    if (action === 'return' && !remark.trim()) {
      error = '退回必须填写原因';
      return;
    }
    if (action === 'approve') {
      if (!payoutAmount || parseFloat(payoutAmount) <= 0) {
        error = '请填写正确的赔付金额';
        return;
      }
      if (payoutAttachments.length === 0 && !claim.attachments.some(a => a.evidenceType === 'payout')) {
        error = '请至少上传一份赔付材料附件（赔付计算书、转账凭证等）';
        return;
      }
    }

    submitting = true;
    try {
      const payload: AuditCaseRequest = {
        action,
        version: claim.version,
        remark: remark.trim() || undefined,
        payoutAmount: action === 'approve' ? parseFloat(payoutAmount) : undefined,
        payoutAttachments: action === 'approve' && payoutAttachments.length > 0 ? payoutAttachments : undefined
      };
      claim = await caseApi.audit(String(claim.id), payload);
      payoutAttachments = [];
      successMsg = action === 'approve' ? '审核通过成功' : '已退回登记员补正';
    } catch (e: any) {
      error = e?.message || '处理失败';
    } finally {
      submitting = false;
    }
  }

  onMount(() => { loadDetail(); });

  $: reportAtts = claim?.attachments.filter(a => a.evidenceType === 'report') || [];
  $: supplementAtts = claim?.attachments.filter(a => a.evidenceType === 'supplement') || [];
  $: payoutAtts = claim?.attachments.filter(a => a.evidenceType === 'payout') || [];
  $: canAudit = claim && claim.status === 'UNDER_REVIEW';
</script>

<div class="space-y-6 pb-10">
  <div class="flex items-center justify-between">
    <div class="flex items-center gap-3">
      <button on:click={() => goto('/audit')} class="text-gray-500 hover:text-gray-700">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
      <h2 class="text-2xl font-bold text-gray-800">案件核验 - 核保专员视角</h2>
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
          <div class="text-sm text-gray-500 mt-2">案件编号：{claim.caseNo} · 版本 v{claim.version}</div>
        </div>
        <div class="text-sm text-gray-600 space-y-1 text-right">
          <div>客户：<span class="text-gray-800 font-medium">{claim.customerName}</span></div>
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
    </div>

    {#if successMsg}
      <div class="p-4 bg-green-50 border border-green-200 text-green-700 rounded-xl">{successMsg}</div>
    {/if}
    {#if error}
      <div class="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl">{error}</div>
    {/if}

    <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
      <h3 class="font-semibold text-gray-800 mb-3">报案内容</h3>
      <div class="text-sm text-gray-700 whitespace-pre-wrap bg-gray-50 rounded-md p-4 min-h-[60px]">
        {claim.reportContent || '（暂无）'}
      </div>
      {#if claim.supplementNotes}
        <h3 class="font-semibold text-gray-800 mt-4 mb-3">补正说明</h3>
        <div class="text-sm text-gray-700 whitespace-pre-wrap bg-blue-50 rounded-md p-4 min-h-[40px]">
          {claim.supplementNotes}
        </div>
      {/if}
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <AttachmentSection
        title="报案材料（核验）"
        attachments={reportAtts}
        evidenceType="report"
        editable={false}
        required={true} />
      <AttachmentSection
        title="补正附件（核验）"
        attachments={supplementAtts}
        evidenceType="supplement"
        editable={false}
        required={true} />
    </div>

    {#if canAudit}
      <AttachmentSection
        title="赔付材料（上传）"
        attachments={payoutAtts}
        evidenceType="payout"
        editable={true}
        required={true}
        on:change={onPayoutChange} />
    {:else if payoutAtts.length > 0}
      <AttachmentSection
        title="赔付材料"
        attachments={payoutAtts}
        evidenceType="payout"
        editable={false} />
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
                <div class="text-xs text-gray-500 mt-1">类型：{r.type} · 操作人：{r.operator} · {formatDate(r.createdAt, 'YYYY-MM-DD HH:mm')}</div>
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    {#if canAudit}
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <h3 class="font-semibold text-gray-800 mb-4">核保审核办理</h3>

        <div class="flex items-center gap-6 mb-4">
          <label class="flex items-center gap-2">
            <input type="radio" bind:group={action} value="approve" />
            <span class="text-sm text-gray-800">审核通过</span>
          </label>
          <label class="flex items-center gap-2">
            <input type="radio" bind:group={action} value="return" />
            <span class="text-sm text-gray-800">退回补正</span>
          </label>
        </div>

        {#if action === 'approve'}
          <div class="mb-4">
            <label class="block text-sm font-medium text-gray-700 mb-1">赔付金额（元） <span class="text-red-500">*</span></label>
            <input type="number" step="0.01" min="0" bind:value={payoutAmount}
              class="w-full max-w-xs px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              placeholder="请输入赔付金额" />
            <div class="text-xs text-gray-500 mt-1">报案金额：{formatCurrency(claim.claimAmount)}</div>
          </div>
        {/if}

        <div class="mb-4">
          <label class="block text-sm font-medium text-gray-700 mb-1">
            {action === 'approve' ? '审核意见（可选）' : '退回原因（必填）'}
            <span class="text-red-500">{action === 'return' ? '*' : ''}</span>
          </label>
          <textarea bind:value={remark} rows={3}
            class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            placeholder={action === 'return' ? '请详细填写退回原因' : '请输入审核意见'}></textarea>
        </div>

        <div class="flex justify-end gap-2">
          <button on:click={loadCases} class="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 text-sm"
            on:click={loadDetail}>
            刷新
          </button>
          <button on:click={submitAudit} disabled={submitting}
            class="px-5 py-2 {action === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-orange-600 hover:bg-orange-700'} text-white rounded-md disabled:opacity-50 text-sm">
            {submitting ? '提交中...' : action === 'approve' ? '确认审核通过' : '确认退回补正'}
          </button>
        </div>
      </div>
    {:else}
      <div class="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm text-gray-600">
        当前案件状态为「{statusLabels[claim.status]}」，不可再核验办理。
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
