<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores';
	import { api, statusColors, warningColors, formatDateOnly, formatDate } from '$lib/api';

	let queue = [];
	let loading = true;
	let error = '';
	let currentMonth = '';
	let queueMonth = '';
	let filters = {
		warning_level: '',
		form_status: ''
	};

	let warningLevelOptions = [{ value: '', label: '全部预警' }];
	let statusOptions = [
		{ value: '', label: '全部状态' },
		{ value: 'pending_assignment', label: '待派发' },
		{ value: 'processing', label: '处理中' },
		{ value: 'pending_review', label: '待复核' },
		{ value: 'returned_for_correction', label: '退回补正' },
		{ value: 'missing_materials', label: '缺料' },
		{ value: 'timeout', label: '超时' },
		{ value: 'status_conflict', label: '状态冲突' },
		{ value: 'closed', label: '已关闭' }
	];

	let statistics = {
		total: 0,
		warning: 0,
		critical: 0,
		timeout: 0,
		closed: 0
	};

	async function loadQueue() {
		loading = true;
		error = '';
		try {
			const params = {
				queue_month: queueMonth,
				...Object.fromEntries(Object.entries(filters).filter(([_, v]) => v))
			};
			queue = await api.getMonthlyQueue(params);
			calculateStatistics();
		} catch (e) {
			error = e.message || '加载失败';
		} finally {
			loading = false;
		}
	}

	async function loadConstants() {
		try {
			const data = await api.getConstants();
			warningLevelOptions = [{ value: '', label: '全部预警' }, ...data.warning_levels];
		} catch (e) {
			console.error('加载常量失败:', e);
		}
	}

	function calculateStatistics() {
		statistics.total = queue.length;
		statistics.warning = queue.filter(q => q.warning_level === 'warning').length;
		statistics.critical = queue.filter(q => q.warning_level === 'critical').length;
		statistics.timeout = queue.filter(q => q.form_status === 'timeout').length;
		statistics.closed = queue.filter(q => q.form_status === 'closed').length;
	}

	function handleFilter() {
		loadQueue();
	}

	function handleReset() {
		filters = { warning_level: '', form_status: '' };
		loadQueue();
	}

	function openForm(id) {
		goto(`/appointment-forms/${id}`);
	}

	function isOverdue(deadline) {
		return new Date(deadline) < new Date();
	}

	$: currentUser = $auth.user;

	onMount(() => {
		if (!$auth.isAuthenticated) {
			goto('/');
			return;
		}
		const now = new Date();
		currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
		queueMonth = currentMonth;
		loadConstants();
		loadQueue();
	});
</script>

<div class="queue-page">
	<div class="page-header">
		<div>
			<h1>月底集中处理队列</h1>
			<p class="subtitle">{currentMonth} · 共 {queue.length} 条办理单</p>
		</div>
	</div>

	<div class="stats-row">
		<div class="stat-card">
			<div class="stat-icon">📋</div>
			<div>
				<div class="stat-value">{statistics.total}</div>
				<div class="stat-label">办理单总数</div>
			</div>
		</div>
		<div class="stat-card warning">
			<div class="stat-icon">⚠️</div>
			<div>
				<div class="stat-value">{statistics.warning}</div>
				<div class="stat-label">预警注意</div>
			</div>
		</div>
		<div class="stat-card critical">
			<div class="stat-icon">🚨</div>
			<div>
				<div class="stat-value">{statistics.critical}</div>
				<div class="stat-label">紧急事项</div>
			</div>
		</div>
		<div class="stat-card timeout">
			<div class="stat-icon">⏰</div>
			<div>
				<div class="stat-value">{statistics.timeout}</div>
				<div class="stat-label">超时办理</div>
			</div>
		</div>
		<div class="stat-card success">
			<div class="stat-icon">✅</div>
			<div>
				<div class="stat-value">{statistics.closed}</div>
				<div class="stat-label">已办结</div>
			</div>
		</div>
	</div>

	<div class="filter-bar">
		<div class="filter-row">
			<div class="filter-item">
				<label>筛选月份</label>
				<input
					type="month"
					bind:value={queueMonth}
					on:change={handleFilter}
				/>
			</div>
			<div class="filter-item">
				<label>预警等级</label>
				<select bind:value={filters.warning_level} on:change={handleFilter}>
					{#each warningLevelOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>
			<div class="filter-item">
				<label>办理单状态</label>
				<select bind:value={filters.form_status} on:change={handleFilter}>
					{#each statusOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>
			<div class="filter-actions">
				<button class="secondary-btn" on:click={handleReset}>重置</button>
				<button class="primary-btn" on:click={handleFilter}>刷新</button>
			</div>
		</div>
	</div>

	{#if error}
		<div class="error-box">{error}</div>
	{/if}

	{#if loading}
		<div class="loading">加载中...</div>
	{:else if queue.length === 0}
		<div class="empty-state">
			<div class="empty-icon">📂</div>
			<p>本月队列为空</p>
		</div>
	{:else}
		<div class="queue-list">
			{#each queue as item, index}
				<div
					class="queue-card {isOverdue(item.deadline) ? 'overdue' : ''}"
					on:click={() => openForm(item.form_id)}
				>
					<div class="queue-position">
						<span class="position-badge">#{item.position + 1}</span>
						{#if isOverdue(item.deadline)}
							<span class="overdue-badge">已逾期</span>
						{/if}
					</div>

					<div class="queue-main">
						<div class="queue-header">
							<span class="form-no">{item.form_no}</span>
							<span class="status-badge {statusColors[item.form_status]}">
								{item.form_status_display}
							</span>
						</div>

						<div class="queue-applicant">
							{item.applicant_name}
							<span class="business-type">{item.business_type_display}</span>
						</div>

						<div class="queue-meta">
							<div class="meta-item">
								<span class="meta-label">责任人</span>
								<span class="meta-value">
									{item.responsible_person?.first_name || '-'}{item.responsible_person?.last_name || ''}
									<span class="meta-role">
										{item.responsible_person?.role_display || ''}
									</span>
								</span>
							</div>
							<div class="meta-item">
								<span class="meta-label">截止时间</span>
								<span class="meta-value {isOverdue(item.deadline) ? 'text-danger' : ''}">
									{formatDateOnly(item.deadline)}
								</span>
							</div>
							<div class="meta-item">
								<span class="meta-label">预警等级</span>
								<span class="warning-badge {warningColors[item.warning_level]}">
									{item.warning_level_display}
								</span>
							</div>
							{#if item.exception_reason}
								<div class="meta-item">
									<span class="meta-label">异常原因</span>
									<span class="meta-value exception-value" title={item.exception_reason}>
										{item.exception_reason.length > 30 ? item.exception_reason.slice(0, 30) + '...' : item.exception_reason}
									</span>
								</div>
							{/if}
						</div>
					</div>

					<div class="queue-footer">
						<span class="queue-time">入队时间：{formatDate(item.added_at)}</span>
						<button class="link-btn" on:click|stopPropagation={() => openForm(item.form_id)}>
							查看办理单详情 →
						</button>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.queue-page {
		padding: 0;
	}

	.page-header {
		margin-bottom: 24px;
	}

	h1 {
		font-size: 24px;
		color: #1f2937;
		margin: 0 0 4px 0;
	}

	.subtitle {
		color: #6b7280;
		font-size: 14px;
		margin: 0;
	}

	.stats-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: 16px;
		margin-bottom: 24px;
	}

	.stat-card {
		background: white;
		border-radius: 8px;
		padding: 20px;
		display: flex;
		align-items: center;
		gap: 16px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
		border-left: 4px solid #3b82f6;
	}

	.stat-card.warning {
		border-left-color: #f59e0b;
	}

	.stat-card.critical {
		border-left-color: #ef4444;
	}

	.stat-card.timeout {
		border-left-color: #dc2626;
	}

	.stat-card.success {
		border-left-color: #10b981;
	}

	.stat-icon {
		font-size: 32px;
	}

	.stat-value {
		font-size: 28px;
		font-weight: 700;
		color: #1f2937;
		line-height: 1;
	}

	.stat-label {
		font-size: 13px;
		color: #6b7280;
		margin-top: 4px;
	}

	.filter-bar {
		background: white;
		border-radius: 8px;
		padding: 20px;
		margin-bottom: 20px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	}

	.filter-row {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: flex-end;
	}

	.filter-item {
		display: flex;
		flex-direction: column;
		min-width: 160px;
	}

	.filter-item label {
		font-size: 12px;
		color: #6b7280;
		margin-bottom: 6px;
	}

	.filter-item select,
	.filter-item input {
		padding: 8px 12px;
		border: 1px solid #d1d5db;
		border-radius: 6px;
		font-size: 14px;
	}

	.filter-actions {
		display: flex;
		gap: 8px;
	}

	.primary-btn {
		background: linear-gradient(135deg, #1e3a5f 0%, #2d5a87 100%);
		color: white;
		border: none;
		padding: 10px 20px;
		border-radius: 6px;
		font-size: 14px;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.2s;
	}

	.primary-btn:hover {
		transform: translateY(-1px);
		box-shadow: 0 4px 12px rgba(30, 58, 95, 0.3);
	}

	.secondary-btn {
		background: white;
		color: #374151;
		border: 1px solid #d1d5db;
		padding: 10px 20px;
		border-radius: 6px;
		font-size: 14px;
		cursor: pointer;
		transition: all 0.2s;
	}

	.secondary-btn:hover {
		background: #f9fafb;
	}

	.error-box {
		background: #fef2f2;
		border: 1px solid #fecaca;
		color: #dc2626;
		padding: 12px 16px;
		border-radius: 8px;
		margin-bottom: 16px;
	}

	.loading,
	.empty-state {
		text-align: center;
		padding: 60px 20px;
		color: #6b7280;
	}

	.empty-icon {
		font-size: 48px;
		margin-bottom: 16px;
	}

	.queue-list {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.queue-card {
		background: white;
		border-radius: 8px;
		padding: 20px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
		cursor: pointer;
		transition: all 0.2s;
		border: 2px solid transparent;
	}

	.queue-card:hover {
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
		border-color: #e5e7eb;
	}

	.queue-card.overdue {
		border-color: #fecaca;
		background: linear-gradient(to right, #fef2f2 0%, white 10%);
	}

	.queue-position {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 12px;
	}

	.position-badge {
		background: #1e3a5f;
		color: white;
		padding: 4px 12px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 600;
	}

	.overdue-badge {
		background: #dc2626;
		color: white;
		padding: 4px 12px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 500;
		animation: pulse 2s infinite;
	}

	@keyframes pulse {
		0%, 100% { opacity: 1; }
		50% { opacity: 0.7; }
	}

	.queue-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 8px;
	}

	.form-no {
		font-family: monospace;
		font-weight: 600;
		color: #1e3a5f;
		font-size: 16px;
	}

	.status-badge,
	.warning-badge {
		display: inline-block;
		padding: 4px 12px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 500;
		border: 1px solid transparent;
	}

	.queue-applicant {
		font-size: 15px;
		color: #374151;
		margin-bottom: 12px;
	}

	.business-type {
		color: #6b7280;
		margin-left: 8px;
		font-size: 13px;
	}

	.queue-meta {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 12px;
		padding: 12px 0;
		border-top: 1px solid #f3f4f6;
		border-bottom: 1px solid #f3f4f6;
	}

	.meta-item {
		display: flex;
		flex-direction: column;
	}

	.meta-label {
		font-size: 12px;
		color: #9ca3af;
		margin-bottom: 2px;
	}

	.meta-value {
		font-size: 14px;
		color: #374151;
	}

	.meta-role {
		color: #6b7280;
		font-size: 12px;
		margin-left: 4px;
	}

	.text-danger {
		color: #dc2626;
		font-weight: 500;
	}

	.exception-value {
		color: #c2410c;
		font-size: 13px;
		cursor: help;
	}

	.queue-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-top: 12px;
		padding-top: 12px;
	}

	.queue-time {
		font-size: 12px;
		color: #9ca3af;
	}

	.link-btn {
		background: none;
		border: none;
		color: #3b82f6;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
	}

	.link-btn:hover {
		text-decoration: underline;
	}
</style>
