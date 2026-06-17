<script>
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { api, statusLabels, lineLabels, urgencyLabels } from '$lib/api/client.js';
	import { auth } from '$lib/stores/auth.js';
	
	let loading = true;
	let registrations = [];
	let selectedLine = '';
	let urgencyFilter = '';
	let statusFilter = '';
	let showCreateModal = false;
	let createForm = {
		event_name: '',
		team_name: '',
		contact_person: '',
		contact_phone: '',
		venue: '',
		event_date: '',
		due_date: '',
		remark: ''
	};
	let refreshTimer = null;
	
	const lineOptions = [
		{ value: '', label: '全部业务线' },
		{ value: 'registration', label: '赛事报名单登记' },
		{ value: 'verification', label: '过程核验' },
		{ value: 'archiving', label: '复核归档' }
	];
	
	const statusOptions = [
		{ value: '', label: '全部状态' },
		{ value: 'pending_dispatch', label: '待派发' },
		{ value: 'processing', label: '处理中' },
		{ value: 'closed', label: '已关闭' }
	];
	
	const urgencyOptions = [
		{ value: '', label: '全部紧急度' },
		{ value: 'approaching', label: '临期' },
		{ value: 'overdue', label: '逾期' },
		{ value: 'normal', label: '正常' }
	];
	
	async function loadData() {
		loading = true;
		try {
			let params = {};
			if (selectedLine) params.line = selectedLine;
			if (statusFilter) params.status = statusFilter;
			
			const data = await api.getRegistrations(params);
			
			let filtered = data.data;
			if (urgencyFilter) {
				filtered = filtered.filter(item => item.urgency_group === urgencyFilter);
			}
			
			registrations = filtered;
		} catch (e) {
			console.error('加载数据失败', e);
		} finally {
			loading = false;
		}
	}
	
	function formatDate(dateStr) {
		if (!dateStr) return '-';
		const d = new Date(dateStr);
		return d.toLocaleDateString('zh-CN');
	}
	
	function getUrgencyClass(urgency) {
		switch (urgency) {
			case 'overdue': return 'urgency-overdue';
			case 'approaching': return 'urgency-approaching';
			default: return 'urgency-normal';
		}
	}
	
	function getStatusClass(status) {
		switch (status) {
			case 'pending_dispatch': return 'status-pending';
			case 'processing': return 'status-processing';
			case 'closed': return 'status-closed';
			default: return '';
		}
	}
	
	function getLineClass(line) {
		switch (line) {
			case 'registration': return 'line-registration';
			case 'verification': return 'line-verification';
			case 'archiving': return 'line-archiving';
			default: return '';
		}
	}
	
	async function handleCreate() {
		if (!createForm.event_name || !createForm.team_name) {
			alert('请填写赛事名称和队伍名称');
			return;
		}
		
		try {
			await api.createRegistration(createForm);
			showCreateModal = false;
			createForm = {
				event_name: '',
				team_name: '',
				contact_person: '',
				contact_phone: '',
				venue: '',
				event_date: '',
				due_date: '',
				remark: ''
			};
			loadData();
		} catch (e) {
			alert(e.message);
		}
	}
	
	function canCreate() {
		return $auth.user?.role === 'registration_clerk';
	}
	
	function goToDetail(id) {
		goto(`/registrations/${id}`);
	}
	
	$: if (selectedLine !== undefined || statusFilter !== undefined || urgencyFilter !== undefined) {
		// reactive filter
	}
	
	onMount(() => {
		loadData();
		refreshTimer = setInterval(loadData, 30000);
	});
	
	onDestroy(() => {
		if (refreshTimer) {
			clearInterval(refreshTimer);
		}
	});
</script>

<div class="list-page">
	<div class="page-header">
		<div>
			<h1>赛事报名单管理</h1>
			<p class="subtitle">全部赛事报名单列表</p>
		</div>
		{#if canCreate()}
			<button class="btn-primary" on:click={() => showCreateModal = true}>
				<span>+ 新建报名单</span>
			</button>
		{/if}
	</div>
	
	<div class="filter-bar">
		<div class="filter-group">
			<label>业务线</label>
			<select bind:value={selectedLine} on:change={loadData}>
				{#each lineOptions as opt}
					<option value={opt.value}>{opt.label}</option>
				{/each}
			</select>
		</div>
		<div class="filter-group">
			<label>状态</label>
			<select bind:value={statusFilter} on:change={loadData}>
				{#each statusOptions as opt}
					<option value={opt.value}>{opt.label}</option>
				{/each}
			</select>
		</div>
		<div class="filter-group">
			<label>紧急度</label>
			<select bind:value={urgencyFilter} on:change={loadData}>
				{#each urgencyOptions as opt}
					<option value={opt.value}>{opt.label}</option>
				{/each}
			</select>
		</div>
		<div class="filter-result">
			共 <strong>{registrations.length}</strong> 条
		</div>
	</div>
	
	<div class="list-container">
		{#if loading}
			<div class="loading">加载中...</div>
		{:else if registrations.length === 0}
			<div class="empty-state">
				<div class="empty-icon">📭</div>
				<p>暂无报名单</p>
			</div>
		{:else}
			<table class="data-table">
				<thead>
					<tr>
						<th>报名单号</th>
						<th>赛事名称</th>
						<th>队伍名称</th>
						<th>业务线</th>
						<th>状态</th>
						<th>紧急度</th>
						<th>截止日期</th>
						<th>创建人</th>
						<th>当前处理人</th>
					</tr>
				</thead>
				<tbody>
					{#each registrations as item (item.id)}
						<tr on:click={() => goToDetail(item.id)}>
							<td>
								<span class="reg-no">{item.registration_no}</span>
								{#if item.has_correction}
									<span class="correction-badge">补正</span>
								{/if}
							</td>
							<td>{item.event_name}</td>
							<td>{item.team_name}</td>
							<td>
								<span class="line-badge {getLineClass(item.current_line)}">
									{lineLabels[item.current_line]}
								</span>
							</td>
							<td>
								<span class="status-badge {getStatusClass(item.status)}">
									{statusLabels[item.status]}
								</span>
							</td>
							<td>
								<span class="urgency-badge {getUrgencyClass(item.urgency_group)}">
									{urgencyLabels[item.urgency_group]}
								</span>
							</td>
							<td>{formatDate(item.due_date)}</td>
							<td>{item.created_by_name || '-'}</td>
							<td>{item.current_handler_name || '-'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
	
	{#if showCreateModal}
		<div class="modal-overlay" on:click={() => showCreateModal = false}>
			<div class="modal" on:click|stopPropagation>
				<div class="modal-header">
					<h3>新建赛事报名单</h3>
					<button class="close-btn" on:click={() => showCreateModal = false}>×</button>
				</div>
				<div class="modal-body">
					<div class="form-row">
						<div class="form-group">
							<label>赛事名称 *</label>
							<input type="text" bind:value={createForm.event_name} placeholder="请输入赛事名称" />
						</div>
						<div class="form-group">
							<label>队伍名称 *</label>
							<input type="text" bind:value={createForm.team_name} placeholder="请输入队伍名称" />
						</div>
					</div>
					<div class="form-row">
						<div class="form-group">
							<label>联系人</label>
							<input type="text" bind:value={createForm.contact_person} placeholder="请输入联系人" />
						</div>
						<div class="form-group">
							<label>联系电话</label>
							<input type="text" bind:value={createForm.contact_phone} placeholder="请输入联系电话" />
						</div>
					</div>
					<div class="form-row">
						<div class="form-group">
							<label>比赛场馆</label>
							<input type="text" bind:value={createForm.venue} placeholder="请输入比赛场馆" />
						</div>
						<div class="form-group">
							<label>比赛日期</label>
							<input type="date" bind:value={createForm.event_date} />
						</div>
					</div>
					<div class="form-row">
						<div class="form-group">
							<label>截止日期</label>
							<input type="date" bind:value={createForm.due_date} />
						</div>
					</div>
					<div class="form-group">
						<label>备注</label>
						<textarea bind:value={createForm.remark} rows="3" placeholder="请输入备注"></textarea>
					</div>
				</div>
				<div class="modal-footer">
					<button class="btn-default" on:click={() => showCreateModal = false}>取消</button>
					<button class="btn-primary" on:click={handleCreate}>创建</button>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.list-page {
		padding: 24px;
	}
	
	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 24px;
	}
	
	.page-header h1 {
		margin: 0;
		font-size: 22px;
		color: #1a202c;
	}
	
	.subtitle {
		margin: 4px 0 0;
		color: #718096;
		font-size: 14px;
	}
	
	.btn-primary {
		background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
		color: white;
		border: none;
		padding: 10px 20px;
		border-radius: 8px;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
	}
	
	.btn-primary:hover {
		opacity: 0.9;
	}
	
	.btn-default {
		background: #e2e8f0;
		color: #4a5568;
		border: none;
		padding: 8px 16px;
		border-radius: 6px;
		cursor: pointer;
		font-size: 13px;
	}
	
	.filter-bar {
		background: white;
		padding: 16px 20px;
		border-radius: 12px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.1);
		display: flex;
		align-items: center;
		gap: 20px;
		margin-bottom: 20px;
		flex-wrap: wrap;
	}
	
	.filter-group {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	
	.filter-group label {
		font-size: 13px;
		color: #718096;
		font-weight: 500;
	}
	
	.filter-group select {
		padding: 6px 12px;
		border: 1px solid #e2e8f0;
		border-radius: 6px;
		font-size: 13px;
		background: white;
		cursor: pointer;
	}
	
	.filter-result {
		margin-left: auto;
		font-size: 13px;
		color: #718096;
	}
	
	.filter-result strong {
		color: #2d3748;
		font-size: 16px;
	}
	
	.list-container {
		background: white;
		border-radius: 12px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.1);
		overflow: hidden;
	}
	
	.data-table {
		width: 100%;
		border-collapse: collapse;
	}
	
	.data-table th {
		text-align: left;
		padding: 12px 16px;
		background: #f7fafc;
		border-bottom: 1px solid #e2e8f0;
		font-size: 13px;
		color: #718096;
		font-weight: 500;
	}
	
	.data-table td {
		padding: 14px 16px;
		border-bottom: 1px solid #edf2f7;
		font-size: 14px;
		color: #2d3748;
	}
	
	.data-table tbody tr {
		cursor: pointer;
		transition: background 0.15s;
	}
	
	.data-table tbody tr:hover {
		background: #f7fafc;
	}
	
	.data-table tbody tr:last-child td {
		border-bottom: none;
	}
	
	.reg-no {
		font-family: monospace;
		font-weight: 500;
		color: #2d3748;
	}
	
	.correction-badge {
		background: #fef3c7;
		color: #d97706;
		font-size: 11px;
		padding: 2px 6px;
		border-radius: 4px;
		margin-left: 6px;
	}
	
	.line-badge {
		display: inline-block;
		padding: 3px 10px;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 500;
	}
	
	.line-registration {
		background: #dbeafe;
		color: #2563eb;
	}
	
	.line-verification {
		background: #fef3c7;
		color: #d97706;
	}
	
	.line-archiving {
		background: #d1fae5;
		color: #059669;
	}
	
	.status-badge {
		display: inline-block;
		padding: 3px 10px;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 500;
	}
	
	.status-pending {
		background: #fef3c7;
		color: #d97706;
	}
	
	.status-processing {
		background: #dbeafe;
		color: #2563eb;
	}
	
	.status-closed {
		background: #d1fae5;
		color: #059669;
	}
	
	.urgency-badge {
		display: inline-block;
		padding: 3px 8px;
		border-radius: 8px;
		font-size: 11px;
		font-weight: 500;
	}
	
	.urgency-normal {
		background: #f0fdf4;
		color: #16a34a;
	}
	
	.urgency-approaching {
		background: #fffbeb;
		color: #d97706;
	}
	
	.urgency-overdue {
		background: #fef2f2;
		color: #dc2626;
	}
	
	.empty-state {
		padding: 60px 20px;
		text-align: center;
		color: #a0aec0;
	}
	
	.empty-icon {
		font-size: 48px;
		margin-bottom: 12px;
	}
	
	.loading {
		text-align: center;
		padding: 60px;
		color: #a0aec0;
	}
	
	.modal-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(0,0,0,0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
	}
	
	.modal {
		background: white;
		border-radius: 12px;
		width: 90%;
		max-width: 560px;
		max-height: 90vh;
		overflow-y: auto;
	}
	
	.modal-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 20px 24px;
		border-bottom: 1px solid #e2e8f0;
	}
	
	.modal-header h3 {
		margin: 0;
		font-size: 18px;
		color: #1a202c;
	}
	
	.close-btn {
		background: none;
		border: none;
		font-size: 24px;
		cursor: pointer;
		color: #a0aec0;
		line-height: 1;
	}
	
	.close-btn:hover {
		color: #4a5568;
	}
	
	.modal-body {
		padding: 24px;
	}
	
	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 12px;
		padding: 16px 24px;
		border-top: 1px solid #e2e8f0;
	}
	
	.form-row {
		display: flex;
		gap: 16px;
		margin-bottom: 16px;
	}
	
	.form-group {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-bottom: 16px;
	}
	
	.form-group label {
		font-size: 13px;
		color: #4a5568;
		font-weight: 500;
	}
	
	.form-group input,
	.form-group textarea {
		padding: 10px 12px;
		border: 1px solid #e2e8f0;
		border-radius: 6px;
		font-size: 14px;
		font-family: inherit;
	}
	
	.form-group input:focus,
	.form-group textarea:focus {
		outline: none;
		border-color: #667eea;
	}
	
	.form-group textarea {
		resize: vertical;
	}
</style>
