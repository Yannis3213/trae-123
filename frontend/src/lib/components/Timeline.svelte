<script lang="ts">
	import type { ProcessingRecord } from '$lib/types';
	import { ACTION_LABELS, ROLE_LABELS } from '$lib/types';
	import {
		Plus, Send, CheckCircle, XCircle, RotateCcw, AlertTriangle
	} from '@lucide/svelte';

	let { records }: { records: ProcessingRecord[] } = $props();

	const iconMap: Record<string, typeof Plus> = {
		create: Plus,
		submit: Send,
		review_pass: CheckCircle,
		review_reject: XCircle,
		confirm_pass: CheckCircle,
		confirm_reject: XCircle,
		return: RotateCcw,
		abnormal_stop: AlertTriangle
	};

	const colorMap: Record<string, string> = {
		create: 'text-surface-muted bg-gray-100',
		submit: 'text-status-review bg-blue-50',
		review_pass: 'text-status-completed bg-green-50',
		review_reject: 'text-red-600 bg-red-50',
		confirm_pass: 'text-status-completed bg-green-50',
		confirm_reject: 'text-red-600 bg-red-50',
		return: 'text-accent bg-amber-50',
		abnormal_stop: 'text-red-600 bg-red-50'
	};

	function formatTime(t: string): string {
		return t ? new Date(t).toLocaleString('zh-CN') : '-';
	}
</script>

<div class="space-y-0">
	{#each records as record, i (record.id)}
		{@const Icon = iconMap[record.action]}
		<div class="flex gap-4">
			<div class="flex flex-col items-center">
				<div class="w-8 h-8 rounded-full flex items-center justify-center {colorMap[record.action]}">
					<Icon size={16} />
				</div>
				{#if i < records.length - 1}
					<div class="w-0.5 flex-1 bg-surface-border mt-1"></div>
				{/if}
			</div>
			<div class="pb-6 flex-1 min-w-0">
				<div class="flex items-center gap-2">
					<span class="text-sm font-medium text-surface-text">{ACTION_LABELS[record.action]}</span>
					<span class="text-xs text-surface-muted">{ROLE_LABELS[record.operatorRole]}</span>
				</div>
				<div class="text-sm text-surface-muted mt-0.5">
					{record.operatorId} · {formatTime(record.createdAt)}
				</div>
				{#if record.remark}
					<div class="text-sm text-surface-text mt-1 bg-surface-bg rounded-btn px-3 py-2">
						{record.remark}
					</div>
				{/if}
			</div>
		</div>
	{/each}

	{#if records.length === 0}
		<div class="text-center text-surface-muted text-sm py-6">暂无处理记录</div>
	{/if}
</div>
