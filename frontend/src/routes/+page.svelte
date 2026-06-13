<script lang="ts">
	import { authStore, currentRole } from '$lib/stores';
	import { api } from '$lib/api';
	import StatCard from '$lib/components/StatCard.svelte';
	import StatusBadge from '$lib/components/StatusBadge.svelte';
	import type { Check } from '$lib/types';
	import { FileCheck, Send, CheckCircle, Clock } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';

	let stats = $state<{ pending_correction: number; under_review: number; completed: number }>({
		pending_correction: 0,
		under_review: 0,
		completed: 0
	});
	let recentChecks = $state<Check[]>([]);
	let loading = $state(true);

	onMount(async () => {
		try {
			const [checks, groups] = await Promise.all([
				api.checks.list({ role: $currentRole ?? undefined, page: 1, size: 5 }),
				api.checks.groups()
			]);
			stats = groups;
			recentChecks = checks.slice(0, 5);
		} catch {
			// ignore
		} finally {
			loading = false;
		}
	});

	function formatAmount(n: number): string {
		return n.toLocaleString('zh-CN', { minimumFractionDigits: 2 });
	}

	function formatDate(d: string): string {
		return d ? new Date(d).toLocaleDateString('zh-CN') : '-';
	}
</script>

<div class="max-w-6xl mx-auto">
	<div class="mb-6">
		<h2 class="text-xl font-bold text-primary">工作台</h2>
		<p class="text-sm text-surface-muted mt-1">
			欢迎回来，{$authStore.user?.name}
		</p>
	</div>

	{#if loading}
		<div class="text-center text-surface-muted py-12">加载中...</div>
	{:else}
		<div class="grid grid-cols-3 gap-5 mb-6">
			<StatCard
				label="待补正"
				count={stats.pending_correction}
				status="pending_correction"
				onClick={() => goto('/checks?status=pending_correction')}
			/>
			<StatCard
				label="复核中"
				count={stats.under_review}
				status="under_review"
				onClick={() => goto('/checks?status=under_review')}
			/>
			<StatCard
				label="办结"
				count={stats.completed}
				status="completed"
				onClick={() => goto('/checks?status=completed')}
			/>
		</div>

		<div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
			<div class="card">
				<div class="flex items-center justify-between mb-4">
					<h3 class="text-base font-semibold text-primary">待办核查单</h3>
					<a href="/checks" class="text-sm text-primary hover:underline">查看全部</a>
				</div>
				{#if recentChecks.length === 0}
					<div class="text-center text-surface-muted text-sm py-6">暂无待办</div>
				{:else}
					<div class="space-y-3">
						{#each recentChecks as check (check.id)}
							<a
								href="/checks/{check.id}"
								class="block p-3 rounded-btn border border-surface-border hover:border-primary/30 hover:bg-surface-bg/50 transition-colors"
							>
								<div class="flex items-center justify-between">
									<div class="flex items-center gap-2">
										<FileCheck size={16} class="text-primary" />
										<span class="text-sm font-medium text-primary">{check.id}</span>
										<StatusBadge status={check.status} />
									</div>
									<span class="text-xs text-surface-muted">{formatDate(check.deadline)}</span>
								</div>
								<div class="flex items-center gap-4 mt-2 text-xs text-surface-muted">
									<span>{check.customerName}</span>
									<span>{check.abnormalType}</span>
									<span class="text-accent">{formatAmount(check.abnormalAmount)}</span>
								</div>
							</a>
						{/each}
					</div>
				{/if}
			</div>

			<div class="card">
				<h3 class="text-base font-semibold text-primary mb-4">快捷操作</h3>
				<div class="grid grid-cols-2 gap-3">
					<a
						href="/checks?status=pending_correction"
						class="flex items-center gap-3 p-4 rounded-btn border border-surface-border hover:border-status-pending/40 hover:bg-status-pending/5 transition-colors"
					>
						<div class="w-10 h-10 rounded-full bg-status-pending/10 flex items-center justify-center">
							<Clock size={18} class="text-status-pending" />
						</div>
						<div>
							<p class="text-sm font-medium text-surface-text">待补正</p>
							<p class="text-xs text-surface-muted">{stats.pending_correction} 件</p>
						</div>
					</a>
					<a
						href="/checks?status=under_review"
						class="flex items-center gap-3 p-4 rounded-btn border border-surface-border hover:border-status-review/40 hover:bg-status-review/5 transition-colors"
					>
						<div class="w-10 h-10 rounded-full bg-status-review/10 flex items-center justify-center">
							<Send size={18} class="text-status-review" />
						</div>
						<div>
							<p class="text-sm font-medium text-surface-text">复核中</p>
							<p class="text-xs text-surface-muted">{stats.under_review} 件</p>
						</div>
					</a>
					<a
						href="/checks?status=completed"
						class="flex items-center gap-3 p-4 rounded-btn border border-surface-border hover:border-status-completed/40 hover:bg-status-completed/5 transition-colors"
					>
						<div class="w-10 h-10 rounded-full bg-status-completed/10 flex items-center justify-center">
							<CheckCircle size={18} class="text-status-completed" />
						</div>
						<div>
							<p class="text-sm font-medium text-surface-text">已办结</p>
							<p class="text-xs text-surface-muted">{stats.completed} 件</p>
						</div>
					</a>
					<a
						href="/batch"
						class="flex items-center gap-3 p-4 rounded-btn border border-surface-border hover:border-primary/40 hover:bg-primary/5 transition-colors"
					>
						<div class="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
							<FileCheck size={18} class="text-primary" />
						</div>
						<div>
							<p class="text-sm font-medium text-surface-text">批量处理</p>
							<p class="text-xs text-surface-muted">批量操作</p>
						</div>
					</a>
				</div>
			</div>
		</div>
	{/if}
</div>
