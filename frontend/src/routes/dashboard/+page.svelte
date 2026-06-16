<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores';
	import { api, statusColors, warningColors, formatDate, maskIdCard } from '$lib/api';

	let forms = [];
	let loading = true;
	let error = '';
	let total = 0;
	let page = 1;
	let pageSize = 20;

	let filters = {
		status: '',
		business_type: '',
		warning_level: '',
		keyword: ''
	};

	let statusOptions = [
		{ value: '', label: '全部状态' },
		{ value: 'pending_assignment', label: '待派发' },
		{ value: 'processing', label: '处理中' },
		{ value: 'closed', label: '已关闭' }
	];

	let businessTypeOptions = [{ value: '', label: '全部业务' }];
	let warningLevelOptions = [{ value: '', label: '全部预警' }];

	$: filteredStatuses = statusOptions;

	async function loadForms() {
		loading = true;
		error = '';
		try {
			const params = {
				page,
				page_size: pageSize,
				...Object.fromEntries(Object.entries(filters).filter(([_, v]) => v))
			};
			const data = await api.getForms(params);
			forms = data.items;
			total = data.total;
		} catch (e) {
			error = e.message || '加载失败';
		} finally {
			loading = false;
		}
	}

	async function loadConstants() {
		try {
			const data = await api.getConstants();
			businessTypeOptions = [{ value: '', label: '全部业务' }, ...data.business_types];
			warningLevelOptions = [{ value: '', label: '全部预警' }, ...data.warning_levels];
		} catch (e) {
			console.error('加载常量失败:', e);
		}
	}

	function handleFilter() {
		page = 1;
		loadForms();
	}

	function handleReset() {
		filters = { status: '', business_type: '', warning_level: '', keyword: '' };
		page = 1;
		loadForms();
	}

	function openForm(id) {
		goto(`/appointment-forms/${id}`);
	}

	$: currentUser = $auth.user;

	onMount(() => {
		if (!$auth.isAuthenticated) {
			goto('/');
			return;
		}
		loadConstants();
		loadForms();
	});
</script>

<div class="dashboard-page">
	<div class="page-header">
		<div>
			<h1>户籍办理单列表</h1>
			<p class="subtitle">共 {total} 条记录</p>
		</div>
		{#if currentUser?.role === 'dispatcher' || currentUser?.role === 'registrar'}
			<button class="primary-btn" on:click={() => goto('/create')}>
				+ 新建办理单
			</button>
		{/if}
	</div>

	<div class="filter-bar">
		<div class="filter-row">
			<div class="filter-item">
				<label>状态筛选</label>
				<select bind:value={filters.status} on:change={handleFilter}>
					{#each filteredStatuses as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>
			<div class="filter-item">
				<label>业务类型</label>
				<select bind:value={filters.business_type} on:change={handleFilter}>
					{#each businessTypeOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>
			<div class="filter-item">
				<label>预警等级</label>
				<select bind:value={filters.warning_level} on:change={handleFilter}>
					{#each warningLevelOptions as opt}
						<option value={opt.value}>{opt.label}</option>
					{/each}
				</select>
			</div>
			<div class="filter-item keyword">
				<label>关键词搜索</label>
				<input
					type="text"
					bind:value={filters.keyword}
					placeholder="办理单号/姓名/身份证号"
					on:keydown={(e) => e.key === 'Enter' && handleFilter()}
				/>
			</div>
			<div class="filter-actions">
				<button class="secondary-btn" on:click={handleReset}>重置</button>
				<button class="primary-btn" on:click={handleFilter}>查询</button>
			</div>
		</div>
	</div>

	{#if error}
		<div class="error-box">{error}</div>
	{/if}

	{#if loading}
		<div class="loading">加载中...</div>
	{:else if forms.length === 0}
		<div class="empty-state">
			<div class="empty-icon">📋</div>
			<p>暂无办理单数据</p>
		</div>
	{:else}
		<div class="table-container">
			<table class="data-table">
				<thead>
					<tr>
						<th>办理单号</th>
						<th>申请人</th>
						<th>业务类型</th>
						<th>当前状态</th>
						<th>预警等级</th>
						<th>当前处理人</th>
						<th>异常原因</th>
						<th>创建时间</th>
						<th>操作</th>
					</tr>
				</thead>
				<tbody>
					{#each forms as form}
						<tr class="data-row" on:click={() => openForm(form.id)}>
							<td class="form-no">{form.form_no}</td>
							<td>
								<div>{form.applicant_name}</div>
								<div class="sub-text">{maskIdCard(form.applicant_id_card)}</div>
							</td>
							<td>{form.business_type_display}</td>
							<td>
								<span class="status-badge {statusColors[form.status]}">
									{form.status_display}
								</span>
							</td>
							<td>
								<span class="warning-badge {warningColors[form.warning_level]}">
									{form.warning_level_display}
								</span>
							</td>
							<td>
								{#if form.current_owner}
									{form.current_owner.first_name}{form.current_owner.last_name}
									<div class="sub-text">{form.current_owner.role_display}</div>
								{:else}
									-
								{/if}
							</td>
							<td>
								{#if form.exception_reason}
									<span class="exception-text" title={form.exception_reason}>
										{form.exception_reason.length > 20 ? form.exception_reason.slice(0, 20) + '...' : form.exception_reason}
									</span>
								{:else}
									-
								{/if}
							</td>
							<td>{formatDate(form.created_at)}</td>
							<td>
								<button class="link-btn" on:click|stopPropagation={() => openForm(form.id)}>
									查看详情
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<style>
	.dashboard-page {
		padding: 0;
	}

	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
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

	.filter-item.keyword {
		flex: 1;
		min-width: 200px;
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

	.table-container {
		background: white;
		border-radius: 8px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
		overflow: hidden;
	}

	.data-table {
		width: 100%;
		border-collapse: collapse;
	}

	.data-table th {
		background: #f9fafb;
		padding: 12px 16px;
		text-align: left;
		font-size: 12px;
		font-weight: 600;
		color: #6b7280;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		border-bottom: 1px solid #e5e7eb;
	}

	.data-table td {
		padding: 16px;
		border-bottom: 1px solid #f3f4f6;
		font-size: 14px;
		color: #374151;
	}

	.data-row {
		cursor: pointer;
		transition: background 0.2s;
	}

	.data-row:hover {
		background: #f9fafb;
	}

	.form-no {
		font-family: monospace;
		font-weight: 600;
		color: #1e3a5f;
	}

	.sub-text {
		font-size: 12px;
		color: #9ca3af;
		margin-top: 2px;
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

	.link-btn {
		background: none;
		border: none;
		color: #3b82f6;
		cursor: pointer;
		font-size: 14px;
		padding: 4px 8px;
		border-radius: 4px;
		transition: background 0.2s;
	}

	.link-btn:hover {
		background: #eff6ff;
	}

	.exception-text {
		color: #c2410c;
		font-size: 12px;
		cursor: help;
	}
</style>
