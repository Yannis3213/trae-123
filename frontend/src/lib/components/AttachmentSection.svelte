<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Attachment, AttachmentInput } from '$lib/types';
  import { evidenceTypeLabels } from '$lib/store/user';

  const dispatch = createEventDispatcher<{
    change: { files: AttachmentInput[]; all: (Attachment | AttachmentInput)[]; hasAny: boolean };
  }>();

  export let attachments: Attachment[] = [];
  export let editable = false;
  export let evidenceType: 'report' | 'supplement' | 'payout' = 'report';
  export let title = '';
  export let required = false;

  let newFiles: AttachmentInput[] = [];
  let error = '';

  function simulateFile() {
    error = '';
    const samples: Record<string, string[]> = {
      report: ['事故认定书.pdf', '诊断证明.pdf', '报案记录.pdf', '损失照片.zip'],
      supplement: ['补正说明.pdf', '住院费用清单.xlsx', '病理报告.pdf', '维修发票.pdf'],
      payout: ['赔付计算书.pdf', '银行转账凭证.pdf', '支付确认单.pdf']
    };
    const names = samples[evidenceType] || ['附件文件.pdf'];
    const fileName = names[Math.floor(Math.random() * names.length)];
    const types: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.xlsx': 'application/vnd.ms-excel',
      '.zip': 'application/zip',
      '.jpg': 'image/jpeg'
    };
    const ext = fileName.substring(fileName.lastIndexOf('.'));
    newFiles = [...newFiles, {
      fileName,
      fileType: types[ext] || 'application/octet-stream',
      fileSize: Math.floor(Math.random() * 1000000) + 102400
    }];
    emitChange();
  }

  function removeNew(idx: number) {
    newFiles = newFiles.filter((_, i) => i !== idx);
    emitChange();
  }

  function emitChange() {
    const all = [...attachments, ...newFiles.map(a => ({ ...a, id: -1, caseId: -1, uploadedBy: '', uploadedAt: '', evidenceType }))];
    dispatch('change', { files: newFiles, all, hasAny: all.length > 0 });
  }

  $: effectiveTitle = title || evidenceTypeLabels[evidenceType] || '证据材料';

  function formatSize(s?: number) {
    if (!s) return '';
    if (s < 1024) return `${s} B`;
    if (s < 1024 * 1024) return `${(s / 1024).toFixed(1)} KB`;
    return `${(s / 1024 / 1024).toFixed(2)} MB`;
  }

  function fileIcon(fn: string) {
    if (fn.endsWith('.pdf')) return '📄';
    if (fn.endsWith('.zip')) return '🗜️';
    if (fn.endsWith('.xlsx') || fn.endsWith('.xls')) return '📊';
    if (fn.endsWith('.jpg') || fn.endsWith('.png')) return '🖼️';
    return '📎';
  }
</script>

<div class="bg-white rounded-lg border border-gray-200 p-5">
  <div class="flex items-center justify-between mb-3">
    <h3 class="font-semibold text-gray-800">
      {effectiveTitle}
      {#if required}
        <span class="text-red-500 ml-1">*</span>
      {/if}
    </h3>
    {#if editable}
      <button type="button" on:click={simulateFile}
        class="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700">
        + 添加{effectiveTitle}
      </button>
    {/if}
  </div>

  {#if attachments.length === 0 && newFiles.length === 0}
    <div class="text-gray-400 text-sm py-4 text-center">
      {editable ? '暂无材料，点击上方按钮添加' : '暂无材料'}
    </div>
  {:else}
    <div class="space-y-2">
      {#each attachments as att}
        <div class="bg-gray-50 rounded-md px-3 py-2">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2 text-sm text-gray-700">
              <span>{fileIcon(att.fileName)}</span>
              <span>{att.fileName}</span>
              <span class="text-gray-400 text-xs">{formatSize(att.fileSize)}</span>
              {#if att.uploadedBy}
                <span class="text-gray-400 text-xs">上传人：{att.uploadedBy}</span>
              {/if}
            </div>
          </div>
          {#if att.batch}
            <div class="mt-1.5 pt-1.5 border-t border-gray-200">
              <div class="text-xs text-blue-600">
                来源批次：<span class="font-medium">{att.batch.batchNo}</span>
                <span class="text-gray-500 ml-2">
                  {att.batch.action === 'approve' ? '核保通过' : att.batch.action === 'archive' ? '复核归档' : att.batch.action === 'return' ? '退回补正' : att.batch.action}
                  · 共 {att.batch.totalCount} 件，成功 {att.batch.successCount} 件，失败 {att.batch.failedCount} 件
                </span>
              </div>
              {#if att.batch.remark}
                <div class="text-xs text-gray-500 mt-1">批次备注：{att.batch.remark}</div>
              {/if}
            </div>
          {/if}
        </div>
      {/each}
      {#each newFiles as att, idx}
        <div class="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-md px-3 py-2">
          <div class="flex items-center gap-2 text-sm text-gray-700">
            <span>{fileIcon(att.fileName)}</span>
            <span>{att.fileName}</span>
            <span class="text-gray-400 text-xs">{formatSize(att.fileSize)}</span>
            <span class="text-blue-600 text-xs">（待提交）</span>
          </div>
          {#if editable}
            <button type="button" on:click={() => removeNew(idx)}
              class="text-red-500 text-xs hover:text-red-700">移除</button>
          {/if}
        </div>
      {/each}
    </div>
  {/if}

  {#if error}
    <div class="mt-2 text-sm text-red-500">{error}</div>
  {/if}
</div>
