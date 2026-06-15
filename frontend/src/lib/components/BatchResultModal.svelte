<script lang="ts">
  import type { BatchResult } from '$lib/types';
  export let results: BatchResult[] = [];
  export let successCount = 0;
  export let failedCount = 0;
  export let title = '批量处理结果';
  export let batchNo = '';
  export let onClose: (() => void) | undefined = undefined;
</script>

<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
  <div class="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
    <div class="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
      <div>
        <h3 class="text-lg font-semibold text-gray-800">{title}</h3>
        {#if batchNo}
          <p class="text-xs text-blue-600 mt-1">
            批次号：<span class="font-mono font-medium">{batchNo}</span>
          </p>
        {/if}
        <p class="text-sm text-gray-500 mt-0.5">
          成功 <span class="text-green-600 font-medium">{successCount}</span> 条，
          失败 <span class="text-red-600 font-medium">{failedCount}</span> 条
        </p>
      </div>
      <button on:click={() => onClose?.()} class="text-gray-400 hover:text-gray-600">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
    <div class="p-4 overflow-y-auto flex-1">
      {#if results.length === 0}
        <div class="p-8 text-center text-gray-500">暂无处理结果</div>
      {:else}
        <div class="space-y-2">
          {#each results as r}
            <div class="flex items-start gap-3 p-3 rounded-md {r.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}">
              <span class={r.success ? 'text-green-600' : 'text-red-600'}>
                {r.success ? '✓' : '✗'}
              </span>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 text-sm">
                  <span class="font-medium text-gray-800">{r.caseNo}</span>
                  <span class={r.success ? 'text-green-700' : 'text-red-700'}>
                    {r.success ? '成功' : '失败'}
                  </span>
                </div>
                <div class="text-xs text-gray-600 mt-0.5 break-words">{r.message}</div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
    <div class="px-6 py-3 border-t border-gray-100 flex justify-end">
      <button on:click={() => onClose?.()}
        class="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm">
        确定
      </button>
    </div>
  </div>
</div>
