<script lang="ts">
  import { caseApi } from '$lib/api/cases';
  import type { CreateCaseRequest, AttachmentInput, Priority } from '$lib/types';
  import AttachmentSection from './AttachmentSection.svelte';

  export let onSuccess: (() => void) | undefined = undefined;

  let title = '';
  let customerName = '';
  let insuranceType = '车险';
  let claimAmount = '';
  let priority: Priority = 'medium';
  let deadline = '';
  let reportContent = '';
  let reportAttachments: AttachmentInput[] = [];
  let loading = false;
  let error = '';

  const insuranceTypes = ['车险', '医疗险', '重疾险', '意外险', '家财险', '寿险'];
  const priorityOptions: { value: Priority; label: string }[] = [
    { value: 'low', label: '低' },
    { value: 'medium', label: '中' },
    { value: 'high', label: '高' }
  ];

  function onReportChange(e: Event) {
    const detail = (e as CustomEvent).detail;
    reportAttachments = detail.files || [];
  }

  async function submit() {
    error = '';
    if (!title.trim()) { error = '请输入案件标题'; return; }
    if (!customerName.trim()) { error = '请输入客户姓名'; return; }
    if (!claimAmount || parseFloat(claimAmount) <= 0) { error = '请输入正确的理赔金额'; return; }
    if (!reportContent.trim()) { error = '请输入报案内容'; return; }
    if (reportAttachments.length === 0) { error = '请至少上传一份报案材料附件'; return; }

    loading = true;
    try {
      const payload: CreateCaseRequest = {
        title: title.trim(),
        customerName: customerName.trim(),
        insuranceType,
        claimAmount: parseFloat(claimAmount),
        priority,
        deadline: deadline || undefined,
        reportContent: reportContent.trim(),
        reportAttachments
      };
      await caseApi.create(payload);
      if (onSuccess) onSuccess();
      reset();
    } catch (e: any) {
      error = e?.message || '创建案件失败';
    } finally {
      loading = false;
    }
  }

  function reset() {
    title = '';
    customerName = '';
    insuranceType = '车险';
    claimAmount = '';
    priority = 'medium';
    deadline = '';
    reportContent = '';
    reportAttachments = [];
    error = '';
  }
</script>

<div class="bg-white rounded-lg shadow p-6">
  <h2 class="text-lg font-semibold mb-4 text-gray-800">新建理赔案件</h2>

  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">案件标题 <span class="text-red-500">*</span></label>
      <input type="text" bind:value={title}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        placeholder="例如：张三交通事故理赔">
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">客户姓名 <span class="text-red-500">*</span></label>
      <input type="text" bind:value={customerName}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">险种类型</label>
      <select bind:value={insuranceType}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
        {#each insuranceTypes as t}
          <option value={t}>{t}</option>
        {/each}
      </select>
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">理赔金额（元） <span class="text-red-500">*</span></label>
      <input type="number" bind:value={claimAmount} step="0.01" min="0"
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">优先级</label>
      <select bind:value={priority}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
        {#each priorityOptions as o}
          <option value={o.value}>{o.label}</option>
        {/each}
      </select>
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">截止时间</label>
      <input type="datetime-local" bind:value={deadline}
        class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500">
    </div>
  </div>

  <div class="mt-4">
    <label class="block text-sm font-medium text-gray-700 mb-1">报案内容 <span class="text-red-500">*</span></label>
    <textarea bind:value={reportContent} rows={4}
      class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      placeholder="请详细描述报案情况，包括事故经过、损失情况等"></textarea>
  </div>

  <div class="mt-4">
    <AttachmentSection
      attachments={[]}
      evidenceType="report"
      editable={true}
      required={true}
      on:change={onReportChange} />
  </div>

  {#if error}
    <div class="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">{error}</div>
  {/if}

  <div class="mt-5 flex gap-3">
    <button on:click={submit} disabled={loading}
      class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50">
      {loading ? '提交中...' : '创建案件'}
    </button>
    <button on:click={reset}
      class="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200">
      重置
    </button>
  </div>
</div>
