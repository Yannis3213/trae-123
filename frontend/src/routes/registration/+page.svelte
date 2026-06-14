<script lang="ts">
	import { onMount } from 'svelte';
	import { goto, afterNavigate } from '$app/navigation';
	import api from '$lib/api';
	import PlanList, { formatTime } from '$lib/components/PlanList.svelte';
	import Toast from '$lib/components/Toast.svelte';
	import { currentUser, moduleConfig } from '$lib/store';
	import type { MediaPlan, Statistics } from '$lib/types';
	import { STATUS_MAP } from '$lib/types';

	$: cfg = $moduleConfig;
	$: user = $currentUser;

	let loading = false;
	let items: MediaPlan[] = [];
	let statistics: Statistics | null = null;
	let page = 1;
	let pageSize = 20;
	let total = 0;
	let totalPages = 1;

	let filterStatus = '';
	let filterKeyword = '';
	let filterClient = '';
	let onlyMine = true;
	let selectedIds = new Set<string>();

	let toastType: 'success' | 'error' | 'info' | 'warning' = 'info';
	let toastMsg = '';
	let toastDet = '';

	onMount(load);
	afterNavigate(() => load());

	async function load() {
		loading = true;
		const params: any = { page, page_size: pageSize };
		if (filterStatus) params.status = filterStatus;
		else params.status = cfg.statusFilter;
		if (onlyMine) {
			params.user_id = user.id;
			params.role = user.role;
		}
		if (filterKeyword) params.keyword = filterKeyword;
		if (filterClient) params.client_name = filterClient;

		const res = await api.listMediaPlans(params);
		if (res.success && res.data) {
			const d = res.data as any;
			items = d.items || [];
			total = d.total || 0;
			totalPages = d.total_pages || 1;
			statistics = d.statistics || null;
		} else {
			toastType = 'error';
			toastMsg = '加载失败';
			toastDet = res.message;
		}
		loading = false;
	}

	function onPageChange(p: number) {
		page = p;
		load();
	}

	function onSearch() {
		page = 1;
		load();
	}

	function onCreate() {
		goto('/new');
	}

	function onBatch() {
		goto('/batch');
	}

	function onSelectAll(checked: boolean) {
		if (checked) {
			selectedIds = new Set(items.map((x) => x.id));
		} else {
			selectedIds = new Set();
		}
	}

	function onSelectOne(id: string, checked: boolean) {
		const next = new Set(selectedIds);
		if (checked) next.add(id); else next.delete(id);
		selectedIds = next;
	}

	function onBatchProcess() {
		goto(`/batch?ids=${Array.from(selectedIds).join(',')}`);
	}

	export { formatTime };
</script>

<svelte:head><title>媒介计划单登记 · 媒介计划单管理系统</title></svelte:head>

<Toast type={toastType} message={toastMsg} detail={toastDet} onClose={() => { toastMsg = ''; }} />

<div class="page">
	<div class="filter-bar">
		<div class="filter-groups">
			<div class="group">
				<label>状态</label>
				<select bind:value={filterStatus} on:change={onSearch}>
					<option value="">全部</option>
					<option value={cfg.statusFilter}>我的队列（{cfg.statusFilter.split(',').map((s) => STATUS_MAP[s]).join('/')}）</option>
					<option value="draft">草稿</option>
					<option value="pending_correction">待补正</option>
					<option value="under_review">复核中</option>
					<option value="completed">办结</option>
					<option value="overdue">已逾期</option>
				</select>
			</div>
			<div class="group">
				<label>关键字</label>
				<input bind:value={filterKeyword} placeholder="编号/活动/品牌" on:keydown={(e) => e.key === 'Enter' && onSearch()} />
			</div>
			<div class="group">
				<label>客户名称</label>
				<input bind:value={filterClient} placeholder="如：宝洁中国" on:keydown={(e) => e.key === 'Enter' && onSearch()} />
			</div>
			<div class="group checkbox">
				<input type="checkbox" bind:checked={onlyMine} on:change={onSearch} id="mine" />
				<label for="mine">只看我的待办</label>
			</div>
			<button class="btn-default" on:click={onSearch}>查询</button>
			<button class="btn-default" on:click={() => { filterStatus = ''; filterKeyword = ''; filterClient = ''; onlyMine = true; page = 1; load(); }}>重置</button>
		</div>
		<div class="actions">
			<button class="btn-primary" on:click={onCreate}>+ 新建登记</button>
			<button class="btn-warning" on:click={onBatch}>📥 批量导入/处理</button>
			{#if selectedIds.size > 0}
				<button class="btn-success" on:click={onBatchProcess}>批量办理（{selectedIds.size}）</button>
			{/if}
		</div>
	</div>

	<PlanList
		{items} {statistics} {page} {pageSize} {totalPages} {total} {loading}
		moduleLabel={cfg.label}
		queueLabel={cfg.queueLabel}
		onPageChange={onPageChange}
		bind:selectedIds
		onSelectAll={onSelectAll}
		onSelectOne={onSelectOne}
		showCheckbox={true}
	/>
</div>

<style>
	.page { }
	.filter-bar {
		background: #fff;
		padding: 16px 20px;
		border-radius: 10px;
		box-shadow: 0 2px 8px rgba(0,0,0,0.05);
		margin-bottom: 20px;
		display: flex;
		justify-content: space-between;
		gap: 20px;
		flex-wrap: wrap;
	}
	.filter-groups {
		display: flex;
		gap: 12px;
		align-items: flex-end;
		flex-wrap: wrap;
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.group label { font-size: 12px; color: #6b7280; }
	.group.checkbox {
		flex-direction: row;
		align-items: center;
		gap: 6px;
		padding-bottom: 4px;
		font-size: 13px;
	}
	.group input, .group select { min-width: 150px; }
	.actions { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; }
	.btn-default {
		background: #fff;
		border: 1px solid #d1d5db;
		color: #374151;
		padding: 8px 16px;
		border-radius: 6px;
		font-size: 13px;
		height: 38px;
	}
	.btn-default:hover { border-color: #2563eb; color: #2563eb; }
	.btn-primary {
		background: #2563eb;
		border: 1px solid #2563eb;
		color: #fff;
		padding: 8px 18px;
		border-radius: 6px;
		font-size: 13px;
		font-weight: 500;
		height: 38px;
	}
	.btn-primary:hover { background: #1d4ed8; }
	.btn-warning {
		background: #f59e0b;
		border: 1px solid #f59e0b;
		color: #fff;
		padding: 8px 18px;
		border-radius: 6px;
		font-size: 13px;
		font-weight: 500;
		height: 38px;
	}
	.btn-warning:hover { background: #d97706; }
	.btn-success {
		background: #10b981;
		border: 1px solid #10b981;
		color: #fff;
		padding: 8px 18px;
		border-radius: 6px;
		font-size: 13px;
		font-weight: 500;
		height: 38px;
	}
	.btn-success:hover { background: #059669; }
</style>
