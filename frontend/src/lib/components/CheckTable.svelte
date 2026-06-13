<script lang="ts">
	import type { Check } from '$lib/types';
	import { checksStore, selectedCount } from '$lib/stores';
	import StatusBadge from './StatusBadge.svelte';
	import { Eye } from '@lucide/svelte';

	let { checks, onRowClick }: { checks: Check[]; onRowClick: (id: string) => void } = $props();

	function formatAmount(n: number): string {
		return n.toLocaleString('zh-CN', { minimumFractionDigits: 2 });
	}

	function formatDate(d: string): string {
		return d ? new Date(d).toLocaleDateString('zh-CN') : '-';
	}
</script>

<div class="overflow-x-auto">
	<table class="w-full text-sm">
		<thead>
			<tr class="border-b border-surface-border text-left text-surface-muted">
				<th class="py-3 px-3 w-10">
					<input
						type="checkbox"
						class="rounded border-surface-border"
						checked={$selectedCount === checks.length && checks.length > 0}
						onchange={() => {
							if ($selectedCount === checks.length) checksStore.clearSelection();
							else checksStore.selectAll();
						}}
					/>
				</th>
				<th class="py-3 px-3">核查单号</th>
				<th class="py-3 px-3">客户姓名</th>
				<th class="py-3 px-3">异常类型</th>
				<th class="py-3 px-3">异常金额</th>
				<th class="py-3 px-3">状态</th>
				<th class="py-3 px-3">当前处理人</th>
				<th class="py-3 px-3">截止日期</th>
				<th class="py-3 px-3">操作</th>
			</tr>
		</thead>
		<tbody>
			{#each checks as check (check.id)}
				<tr
					class="border-b border-surface-border hover:bg-surface-bg/50 cursor-pointer transition-colors"
					onclick={() => onRowClick(check.id)}
				>
					<td class="py-3 px-3" onclick={(e) => e.stopPropagation()}>
						<input
							type="checkbox"
							class="rounded border-surface-border"
							checked={$checksStore.selectedIds.has(check.id)}
							onchange={() => checksStore.toggleSelect(check.id)}
						/>
					</td>
					<td class="py-3 px-3 font-medium text-primary">{check.id}</td>
					<td class="py-3 px-3">{check.customerName}</td>
					<td class="py-3 px-3">{check.abnormalType}</td>
					<td class="py-3 px-3 text-accent font-medium">{formatAmount(check.abnormalAmount)}</td>
					<td class="py-3 px-3">
						<StatusBadge status={check.status} />
					</td>
					<td class="py-3 px-3">{check.currentHandlerId}</td>
					<td class="py-3 px-3">{formatDate(check.deadline)}</td>
					<td class="py-3 px-3" onclick={(e) => e.stopPropagation()}>
						<a
							href="/checks/{check.id}"
							class="inline-flex items-center gap-1 text-primary hover:underline text-xs"
						>
							<Eye size={14} />
							查看
						</a>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>

	{#if checks.length === 0}
		<div class="py-12 text-center text-surface-muted text-sm">暂无数据</div>
	{/if}
</div>
