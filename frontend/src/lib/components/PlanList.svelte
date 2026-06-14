<script lang="ts">
	import { goto } from '$app/navigation';
	import type { MediaPlan, Statistics } from '$lib/types';
	import { STATUS_MAP, STATUS_COLORS, ROLE_SHORT } from '$lib/types';
	import { formatBudget } from '../routes/+layout.svelte';

	export let items: MediaPlan[] = [];
	export let statistics: Statistics | null = null;
	export let page: number = 1;
	export let pageSize: number = 20;
	export let totalPages: number = 1;
	export let total: number = 0;
	export let loading: boolean = false;
	export let moduleLabel: string = '';
	export let queueLabel: string = '';
	export let onPageChange: (p: number) => void = () => {};
	export let selectedIds: Set<string> = new Set();
	export let onSelectAll: (checked: boolean) => void = () => {};
	export let onSelectOne: (id: string, checked: boolean) => void = () => {};
	export let showCheckbox: boolean = false;

	function budget(n: number): string { return formatBudget(n); }
	function statLabel(key: keyof Statistics): string {
		const m: Record<string, string> = {
			total: '全部', draft: '草稿', pending_correction: '待补正',
			under_review: '复核中', completed: '办结', overdue: '逾期', my_queue: '我的待办'
		};
		return m[key] || key;
	}

	const pages = $derived(generatePages(page, totalPages));
	function generatePages(cur: number, total: number): (number | string)[] {
		if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
		const r: (number | string)[] = [1];
		if (cur > 3) r.push('...');
		for (let i = Math.max(2, cur - 1); i <= Math.min(total - 1, cur + 1); i++) r.push(i);
		if (cur < total - 2) r.push('...');
		r.push(total);
		return r;
	}
</script>

<div class="list-wrap">
	{#if statistics}
		<div class="stat-bar">
			<div class="stat-item" class:active-stat={page === 1 && !items.length ? false : true}>
				<span class="stat-num">{statistics.total}</span>
				<span class="stat-label">{statLabel('total')}</span>
			</div>
			<div class="stat-item warning">
				<span class="stat-num">{statistics.pending_correction}</span>
				<span class="stat-label">{statLabel('pending_correction')}</span>
			</div>
			<div class="stat-item info">
				<span class="stat-num">{statistics.under_review}</span>
				<span class="stat-label">{statLabel('under_review')}</span>
			</div>
			<div class="stat-item success">
				<span class="stat-num">{statistics.completed}</span>
				<span class="stat-label">{statLabel('completed')}</span>
			</div>
			<div class="stat-item danger">
				<span class="stat-num">{statistics.overdue}</span>
				<span class="stat-label">{statLabel('overdue')}</span>
			</div>
			<div class="stat-item primary highlight-stat">
				<span class="stat-num">{statistics.my_queue}</span>
				<span class="stat-label">{statLabel('my_queue')}</span>
			</div>
		</div>
	{/if}

	<div class="module-title">
		<div>
			<h2>{moduleLabel}</h2>
			<p class="queue-desc">{queueLabel} · 共 {total} 条</p>
		</div>
	</div>

	<div class="table-wrap">
		{#if loading}
			<div class="empty">加载中...</div>
		{:else if items.length === 0}
			<div class="empty">暂无数据</div>
		{:else}
			<table class="plan-table">
				<thead>
					<tr>
						{#if showCheckbox}
							<th style="width:40px">
								<input
									type="checkbox"
									checked={items.length > 0 && items.every((x) => selectedIds.has(x.id))}
									on:change={(e) => onSelectAll((e.target as HTMLInputElement).checked)}
								/>
							</th>
						{/if}
						<th>计划单编号</th>
						<th>客户/品牌</th>
						<th>活动名称</th>
						<th>投放渠道</th>
						<th>预算</th>
						<th>计划日期</th>
						<th>状态</th>
						<th>版本</th>
						<th>当前处理人</th>
						<th>更新时间</th>
						<th style="width:100px">操作</th>
					</tr>
				</thead>
				<tbody>
					{#each items as p (p.id)}
						<tr class="row" on:click={() => goto(`/plan/${p.id}`)}>
							{#if showCheckbox}
								<td on:click|stopPropagation>
									<input
										type="checkbox"
										checked={selectedIds.has(p.id)}
										on:change={(e) => onSelectOne(p.id, (e.target as HTMLInputElement).checked)}
									/>
								</td>
							{/if}
							<td><span class="plan-no">{p.plan_no}</span></td>
							<td>
								<div class="cname">{p.client_name}</div>
								<div class="bname">{p.brand_name}</div>
							</td>
							<td class="camp">{p.campaign_name}</td>
							<td class="ch">{p.media_channels}</td>
							<td class="num">{budget(p.budget)}</td>
							<td>{p.plan_date}</td>
							<td>
								<span class="status-tag" style="background:{STATUS_COLORS[p.status] || '#999'}22; color:{STATUS_COLORS[p.status] || '#999'}">
									{STATUS_MAP[p.status] || p.status}
								</span>
							</td>
							<td class="num">v{p.version}</td>
							<td>
								<div>{p.current_handler}</div>
								<div class="role-sub">{ROLE_SHORT[p.current_handler_role] || '-'}</div>
							</td>
							<td class="time">{formatTime(p.updated_at)}</td>
							<td on:click|stopPropagation>
								<button class="link-btn" on:click={() => goto(`/plan/${p.id}`)}>查看/办理</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>

			{#if totalPages > 1}
				<div class="pagination">
					<button class="page-btn" disabled={page <= 1} on:click={() => onPageChange(page - 1)}>上一页</button>
					{#each pages as pg (pg + '-' + Math.random())}
						{#if pg === '...'}
							<span class="page-ellipsis">...</span>
						{:else}
							<button
								class="page-btn"
								class:active={pg === page}
								on:click={() => onPageChange(pg as number)}
							>
								{pg}
							</button>
						{/if}
					{/each}
					<button class="page-btn" disabled={page >= totalPages} on:click={() => onPageChange(page + 1)}>下一页</button>
					<span class="page-info">第 {page} / {totalPages} 页</span>
				</div>
			{/if}
		{/if}
	</div>
</div>

<style>
	.list-wrap { }
	.stat-bar {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 12px;
		margin-bottom: 20px;
	}
	.stat-item {
		background: #fff;
		border-radius: 10px;
		padding: 16px 20px;
		border-left: 4px solid #94a3b8;
		box-shadow: 0 2px 6px rgba(0,0,0,0.04);
	}
	.stat-num { display: block; font-size: 26px; font-weight: 700; color: #1f2937; }
	.stat-label { font-size: 12px; color: #6b7280; }
	.stat-item.primary { border-left-color: #2563eb; }
	.stat-item.primary .stat-num { color: #2563eb; }
	.stat-item.warning { border-left-color: #f59e0b; }
	.stat-item.warning .stat-num { color: #d97706; }
	.stat-item.info { border-left-color: #3b82f6; }
	.stat-item.info .stat-num { color: #2563eb; }
	.stat-item.success { border-left-color: #10b981; }
	.stat-item.success .stat-num { color: #059669; }
	.stat-item.danger { border-left-color: #ef4444; }
	.stat-item.danger .stat-num { color: #dc2626; }
	.highlight-stat { position: relative; }
	.highlight-stat::after {
		content: ''; position: absolute; right: 12px; top: 12px;
		width: 8px; height: 8px; border-radius: 50%; background: #2563eb;
		animation: pulse 1.5s infinite;
	}
	@keyframes pulse {
		0%, 100% { opacity: 1; transform: scale(1); }
		50% { opacity: 0.4; transform: scale(1.3); }
	}

	.module-title {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		margin-bottom: 16px;
	}
	.module-title h2 {
		font-size: 20px;
		color: #1e3a8a;
	}
	.queue-desc { color: #6b7280; font-size: 13px; margin-top: 4px; }

	.table-wrap {
		background: #fff;
		border-radius: 10px;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
		overflow: hidden;
	}
	.empty {
		padding: 80px 20px;
		text-align: center;
		color: #94a3b8;
		font-size: 15px;
	}
	.plan-table { font-size: 13px; }
	.plan-table th { font-size: 12px; color: #475569; }
	.plan-table td { vertical-align: middle; }
	.row { transition: background 0.1s; cursor: pointer; }
	.row:hover { background: #f8fafc; }
	.plan-no { font-family: 'SFMono-Regular', Menlo, monospace; font-weight: 600; color: #1e40af; }
	.cname { font-weight: 600; color: #1f2937; }
	.bname { font-size: 12px; color: #6b7280; }
	.camp { max-width: 180px; }
	.ch { max-width: 160px; color: #475569; }
	.num { font-family: 'SFMono-Regular', Menlo, monospace; text-align: right; }
	.status-tag {
		display: inline-block;
		padding: 3px 10px;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 500;
	}
	.role-sub { font-size: 11px; color: #94a3b8; }
	.time { font-size: 12px; color: #94a3b8; }
	.link-btn {
		background: none; border: none; color: #2563eb;
		padding: 4px 8px; border-radius: 4px; font-size: 13px;
	}
	.link-btn:hover { background: #eff6ff; text-decoration: underline; }

	.pagination {
		display: flex;
		gap: 6px;
		padding: 16px 20px;
		justify-content: flex-end;
		align-items: center;
		border-top: 1px solid #f1f5f9;
	}
	.page-btn {
		min-width: 34px;
		height: 34px;
		padding: 0 12px;
		border: 1px solid #e5e7eb;
		background: #fff;
		border-radius: 6px;
		font-size: 13px;
		color: #475569;
	}
	.page-btn:hover:not(:disabled) { border-color: #2563eb; color: #2563eb; }
	.page-btn:disabled { opacity: 0.4; cursor: not-allowed; }
	.page-btn.active { background: #2563eb; border-color: #2563eb; color: #fff; }
	.page-ellipsis { padding: 0 6px; color: #94a3b8; }
	.page-info { margin-left: 10px; font-size: 13px; color: #6b7280; }
</style>

<script lang="ts" context="module">
	export function formatTime(iso: string): string {
		if (!iso) return '-';
		try {
			const d = new Date(iso);
			const pad = (n: number) => String(n).padStart(2, '0');
			return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
		} catch { return iso; }
	}
</script>
