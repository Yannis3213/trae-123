<script lang="ts">
	import type { BatchResult as BatchResultType } from '$lib/types';
	import { ABNORMAL_CATEGORY_LABELS } from '$lib/types';
	import { CheckCircle, XCircle, RefreshCw } from '@lucide/svelte';

	let {
		result,
		onRetry
	}: {
		result: BatchResultType;
		onRetry?: (failedIds: string[]) => void;
	} = $props();

	const failedItems = $derived(result.errors);
</script>

<div class="space-y-4">
	<div class="flex items-center gap-6 text-sm">
		<span class="text-surface-text">
			总计：<strong>{result.total}</strong>
		</span>
		<span class="text-status-completed">
			成功：<strong>{result.success}</strong>
		</span>
		<span class="text-red-600">
			失败：<strong>{result.failed}</strong>
		</span>
	</div>

	<div class="border border-surface-border rounded-btn overflow-hidden">
		{#each result.errors as item (item.checkId)}
			<div
				class="flex items-center gap-3 px-4 py-2.5 text-sm border-b border-surface-border last:border-b-0 bg-red-50/50"
			>
				<XCircle size={16} class="text-red-500 shrink-0" />
				<span class="font-medium text-primary">{item.checkId}</span>
				{#if item.category}
					<span class="text-xs px-1.5 py-0.5 rounded bg-accent/10 text-accent">
						{ABNORMAL_CATEGORY_LABELS[item.category] || item.category}
					</span>
				{/if}
				{#if item.reason}
					<span class="text-red-600 text-xs">— {item.reason}</span>
				{/if}
			</div>
		{/each}

		{#if result.errors.length === 0}
			<div class="flex items-center gap-3 px-4 py-2.5 text-sm bg-green-50/50">
				<CheckCircle size={16} class="text-status-completed shrink-0" />
				<span class="text-status-completed">全部操作成功</span>
			</div>
		{/if}
	</div>

	{#if failedItems.length > 0 && onRetry}
		<div class="flex justify-end">
			<button
				onclick={() => onRetry(failedItems.map(f => f.checkId))}
				class="btn-secondary inline-flex items-center gap-2"
			>
				<RefreshCw size={14} />
				重试失败项 ({failedItems.length})
			</button>
		</div>
	{/if}
</div>
