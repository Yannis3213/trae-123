<script lang="ts">
	import { checksStore, selectedCount, currentRole } from '$lib/stores';
	import { api } from '$lib/api';
	import CheckTable from '$lib/components/CheckTable.svelte';
	import StatusBadge from '$lib/components/StatusBadge.svelte';
	import { STATUS_LABELS, ROLE_LABELS, type CheckStatus, type Role } from '$lib/types';
	import type { BatchResult } from '$lib/types';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { Search, Filter, X } from '@lucide/svelte';

	let loading = $state(true);
	let keyword = $state('');
	let startDate = $state('');
	let endDate = $state('');
	let roleFilter = $state<Role | ''>('');
	let activeTab = $state<CheckStatus>('pending_correction');

	const tabs: CheckStatus[] = ['pending_correction', 'under_review', 'completed'];

	onMount(() => {
		const params = new URLSearchParams($page.url.search);
		const status = params.get('status') as CheckStatus | null;
		if (status && tabs.includes(status)) {
			activeTab = status;
		}
		fetchData();
	});

	$effect(() => {
		$currentRole;
		fetchData();
	});

	async function fetchData() {
		loading = true;
		try {
			await checksStore.fetchChecks();
		} finally {
			loading = false;
		}
	}

	function switchTab(tab: CheckStatus) {
		activeTab = tab;
		checksStore.setFilters({ status: tab, page: 1 });
	}

	function applyFilters() {
		checksStore.setFilters({
			status: activeTab,
			role: roleFilter || undefined,
			keyword: keyword || undefined,
			startDate: startDate || undefined,
			endDate: endDate || undefined,
			page: 1
		});
	}

	function clearFilters() {
		keyword = '';
		startDate = '';
		endDate = '';
		roleFilter = '';
		checksStore.setFilters({ status: activeTab, page: 1 });
	}

	function getSelectedChecks() {
		return $checksStore.checks.filter(c => $checksStore.selectedIds.has(c.id));
	}

	async function handleBatchSubmit() {
		if ($selectedCount === 0) return;
		if (!confirm(`确认批量提交 ${$selectedCount} 项？`)) return;
		try {
			const selected = getSelectedChecks();
			const items = selected.map(c => ({
				checkId: c.id,
				version: c.version,
				checkConclusion: c.checkConclusion || '批量提交',
				supplementaryMaterials: c.supplementaryMaterials || ''
			}));
			const result = await api.batch.submit(items);
			showBatchResult(result);
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '操作失败');
		}
	}

	async function handleBatchReview(passed: boolean) {
		if ($selectedCount === 0) return;
		const opText = passed ? '复核通过' : '复核退回';
		const opinion = prompt(`请输入${opText}意见：`) || '';
		try {
			const selected = getSelectedChecks();
			const items = selected.map(c => ({
				checkId: c.id,
				version: c.version,
				reviewOpinion: opinion,
				passed: passed
			}));
			const result = await api.batch.review(items);
			showBatchResult(result);
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '操作失败');
		}
	}

	async function handleBatchConfirm(passed: boolean) {
		if ($selectedCount === 0) return;
		const opText = passed ? '确认通过' : '确认退回';
		const opinion = prompt(`请输入${opText}意见：`) || '';
		try {
			const selected = getSelectedChecks();
			const items = selected.map(c => ({
				checkId: c.id,
				version: c.version,
				confirmOpinion: opinion,
				passed: passed
			}));
			const result = await api.batch.confirm(items);
			showBatchResult(result);
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '操作失败');
		}
	}

	function showBatchResult(result: BatchResult) {
		const failedMsg = result.errors.length > 0
			? `\n失败项：\n${result.errors.map(e => `  ${e.checkId}: ${e.reason}`).join('\n')}`
			: '';
		alert(`批量操作完成：总计 ${result.total}，成功 ${result.success}，失败 ${result.failed}${failedMsg}`);
		checksStore.clearSelection();
		fetchData();
	}
</script>

<div class="max-w-6xl mx-auto">
	<div class="mb-6">
		<h2 class="text-xl font-bold text-primary">核查单列表</h2>
	</div>

	<div class="card mb-4">
		<div class="flex items-center gap-1 border-b border-surface-border">
			{#each tabs as tab}
				<button
					onclick={() => switchTab(tab)}
					class="px-5 py-3 text-sm font-medium border-b-2 transition-colors {activeTab === tab
						? 'border-primary text-primary'
						: 'border-transparent text-surface-muted hover:text-surface-text'}"
				>
					{STATUS_LABELS[tab]}
					<span
						class="ml-1.5 text-xs px-1.5 py-0.5 rounded-full {activeTab === tab
							? 'bg-primary/10 text-primary'
							: 'bg-gray-100 text-surface-muted'}"
					>
						{activeTab === tab ? $checksStore.groups[tab] : $checksStore.groups[tab]}
					</span>
				</button>
			{/each}
		</div>

		<div class="flex items-center gap-3 py-3 flex-wrap">
			<div class="relative flex-1 min-w-[200px] max-w-xs">
				<Search size={14} class="absolute left-3 top-1/2 -translate-y-1/2 text-surface-muted" />
				<input
					type="text"
					bind:value={keyword}
					placeholder="搜索客户姓名/核查单号"
					onkeydown={(e) => e.key === 'Enter' && applyFilters()}
					class="w-full border border-surface-border rounded-btn pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
				/>
			</div>
			<select
				bind:value={roleFilter}
				class="border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
			>
				<option value="">全部角色</option>
				{#each Object.entries(ROLE_LABELS) as [value, label]}
					<option value={value}>{label}</option>
				{/each}
			</select>
			<input
				type="date"
				bind:value={startDate}
				class="border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
			/>
			<span class="text-surface-muted text-sm">至</span>
			<input
				type="date"
				bind:value={endDate}
				class="border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
			/>
			<button onclick={applyFilters} class="btn-primary px-3 py-1.5 text-xs">
				<Filter size={14} class="inline -mt-0.5" />
				筛选
			</button>
			<button onclick={clearFilters} class="btn-secondary px-3 py-1.5 text-xs">
				<X size={14} class="inline -mt-0.5" />
				清除
			</button>
		</div>

		{#if loading}
			<div class="text-center text-surface-muted py-12">加载中...</div>
		{:else}
			<CheckTable checks={$checksStore.checks} onRowClick={(id) => goto(`/checks/${id}`)} />
		{/if}
	</div>

	{#if $selectedCount > 0}
		<div class="fixed bottom-0 left-56 right-0 bg-white border-t border-surface-border shadow-lg z-40 px-6 py-3">
			<div class="max-w-6xl mx-auto flex items-center justify-between">
				<span class="text-sm text-surface-text">
					已选择 <strong class="text-primary">{$selectedCount}</strong> 项
				</span>
				<div class="flex items-center gap-2">
					{#if $currentRole === 'advisor' && activeTab === 'pending_correction'}
						<button onclick={handleBatchSubmit} class="btn-primary text-xs px-3 py-1.5">
							批量提交
						</button>
					{/if}
					{#if $currentRole === 'compliance' && activeTab === 'under_review'}
						<button onclick={() => handleBatchReview(true)} class="btn-primary text-xs px-3 py-1.5">
							批量复核通过
						</button>
						<button onclick={() => handleBatchReview(false)} class="btn-danger text-xs px-3 py-1.5">
							批量复核退回
						</button>
					{/if}
					{#if $currentRole === 'manager' && activeTab === 'under_review'}
						<button onclick={() => handleBatchConfirm(true)} class="btn-primary text-xs px-3 py-1.5">
							批量确认通过
						</button>
						<button onclick={() => handleBatchConfirm(false)} class="btn-danger text-xs px-3 py-1.5">
							批量确认退回
						</button>
					{/if}
					<button onclick={() => checksStore.clearSelection()} class="btn-secondary text-xs px-3 py-1.5">
						取消选择
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
