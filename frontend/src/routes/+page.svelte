<script>
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { api, statusLabels, lineLabels, urgencyLabels, roleLabels, evidenceTypeLabels } from '$lib/api/client.js';
	import { auth } from '$lib/stores/auth.js';
	
	let loading = true;
	let statistics = null;
	let registrationsByLine = {
		registration: [],
		verification: [],
		archiving: []
	};
	let selectedLine = 'registration';
	let urgencyFilter = '';
	let selectedIds = new Set();
	let showCreateModal = false;
	let createForm = {
		event_name: '',
		team_name: '',
		contact_person: '',
		contact_phone: '',
		venue: '',
		event_date: '',
		due_date: '',
		remark: '',
		evidence_files: [],
		exception_reason: '',
		has_exception: false
	};
	let newEvidence = {
		file_name: '',
		file_url: '',
		evidence_type: 'registration',
		description: '',
		is_exception: false,
		exception_note: ''
	};
	let batchLoading = false;
	let refreshTimer = null;
	let showBatchModal = false;
	let batchAction = '';
	let batchForm = {
		remark: '',
		evidence_files: [],
		exception_reason: '',
		has_exception: false
	};
	let newBatchEvidence = {
		file_name: '',
		file_url: '',
		evidence_type: 'other',
		description: '',
		is_exception: false,
		exception_note: ''
	};
	
	const lineConfigs = [
		{ key: 'registration', label: '赛事报名单登记', icon: '📝', color: '#3b82f6' },
		{ key: 'verification', label: '过程核验', icon: '🔍', color: '#f59e0b' },
		{ key: 'archiving', label: '复核归档', icon: '📁', color: '#10b981' }
	];
	
	async function loadData() {
		try {
			const [stats, regData, vertData, archData] = await Promise.all([
				api.getStatistics(),
				api.getRegistrationsByLine('registration', urgencyFilter),
				api.getRegistrationsByLine('verification', urgencyFilter),
				api.getRegistrationsByLine('archiving', urgencyFilter)
			]);
			
			statistics = stats;
			registrationsByLine.registration = regData.data;
			registrationsByLine.verification = vertData.data;
			registrationsByLine.archiving = archData.data;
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
	
	function toggleSelect(id) {
		const newSet = new Set(selectedIds);
		if (newSet.has(id)) {
			newSet.delete(id);
		} else {
			newSet.add(id);
		}
		selectedIds = newSet;
	}
	
	function selectAll() {
		const items = registrationsByLine[selectedLine];
		if (selectedIds.size === items.length) {
			selectedIds = new Set();
		} else {
			selectedIds = new Set(items.map(item => item.id));
		}
	}
	
	async function handleBatchDispatch() {
		if (selectedIds.size === 0) return;
		batchAction = 'dispatch';
		resetBatchForm();
		showBatchModal = true;
	}
	
	async function handleBatchArchive() {
		if (selectedIds.size === 0) return;
		batchAction = 'archive';
		resetBatchForm();
		showBatchModal = true;
	}

	function addBatchEvidence() {
		if (!newBatchEvidence.file_name.trim()) return;
		batchForm.evidence_files = [...batchForm.evidence_files, { ...newBatchEvidence, file_size: 0, file_type: '' }];
		newBatchEvidence = {
			file_name: '',
			file_url: '',
			evidence_type: 'other',
			description: '',
			is_exception: false,
			exception_note: ''
		};
	}

	function removeBatchEvidence(idx) {
		batchForm.evidence_files = batchForm.evidence_files.filter((_, i) => i !== idx);
	}

	function resetBatchForm() {
		batchForm = {
			remark: '',
			evidence_files: [],
			exception_reason: '',
			has_exception: false
		};
		newBatchEvidence = {
			file_name: '',
			file_url: '',
			evidence_type: 'other',
			description: '',
			is_exception: false,
			exception_note: ''
		};
	}

	async function submitBatch() {
		batchLoading = true;
		try {
			await api.batchUpdate(
				Array.from(selectedIds),
				batchAction,
				batchForm.remark,
				batchForm.evidence_files,
				batchForm.has_exception ? batchForm.exception_reason : ''
			);
			selectedIds = new Set();
			showBatchModal = false;
			loadData();
		} catch (e) {
			alert(e.message);
		} finally {
			batchLoading = false;
		}
	}

	function cancelBatch() {
		showBatchModal = false;
		resetBatchForm();
	}
	
	function addEvidence() {
		if (!newEvidence.file_name.trim()) return;
		createForm.evidence_files = [...createForm.evidence_files, { ...newEvidence, file_size: 0, file_type: '' }];
		newEvidence = {
			file_name: '',
			file_url: '',
			evidence_type: 'registration',
			description: '',
			is_exception: false,
			exception_note: ''
		};
	}

	function removeEvidence(idx) {
		createForm.evidence_files = createForm.evidence_files.filter((_, i) => i !== idx);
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
				remark: '',
				evidence_files: [],
				exception_reason: '',
				has_exception: false
			};
			loadData();
		} catch (e) {
			alert(e.message);
		}
	}
	
	function canCreate() {
		return $auth.user?.role === 'registration_clerk';
	}
	
	function canBatchDispatch() {
		return $auth.user?.role === 'audit_supervisor' && selectedLine === 'registration';
	}
	
	function canBatchArchive() {
		return $auth.user?.role === 'venue_reviewer' && selectedLine === 'archiving';
	}
	
	function goToDetail(id) {
		goto(`/registrations/${id}`);
	}
	
	function setUrgencyFilter(urgency) {
		urgencyFilter = urgencyFilter === urgency ? '' : urgency;
		loadData();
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

<div class="dashboard">
	<div class="page-header">
		<div>
			<h1>工作台</h1>
			<p class="subtitle">月底集中处理赛事报名单</p>
		</div>
		{#if canCreate()}
			<button class="btn-primary" on:click={() => showCreateModal = true}>
				<span>+ 新建报名单</span>
			</button>
		{/if}
	</div>
	
	{#if loading && !statistics}
		<div class="loading">加载中...</div>
	{:else}
		<div class="stats-grid">
			<div class="stat-card">
				<div class="stat-label">全部报名单</div>
				<div class="stat-value">{statistics?.total?.total || 0}</div>
				<div class="stat-detail">
					<span>待派发 {statistics?.total?.pending_dispatch || 0}</span>
					<span>处理中 {statistics?.total?.processing || 0}</span>
				</div>
			</div>
			<div class="stat-card stat-warning">
				<div class="stat-label">临期</div>
				<div class="stat-value">{statistics?.total?.approaching || 0}</div>
				<div class="stat-detail">3天内到期</div>
			</div>
			<div class="stat-card stat-danger">
				<div class="stat-label">逾期</div>
				<div class="stat-value">{statistics?.total?.overdue || 0}</div>
				<div class="stat-detail">已超过截止日期</div>
			</div>
			<div class="stat-card stat-info">
				<div class="stat-label">需补正</div>
				<div class="stat-value">{statistics?.total?.need_correction || 0}</div>
				<div class="stat-detail">信息不齐待补充</div>
			</div>
		</div>
		
		<div class="line-tabs">
			{#each lineConfigs as line}
				<button 
					class="line-tab {selectedLine === line.key ? 'active' : ''}"
					style="--line-color: {line.color}"
					on:click={() => { selectedLine = line.key; selectedIds = new Set(); }}
				>
					<span class="line-icon">{line.icon}</span>
					<span class="line-name">{line.label}</span>
					<span class="line-count">{registrationsByLine[line.key]?.length || 0}</span>
				</button>
			{/each}
		</div>
		
		<div class="filter-bar">
			<div class="urgency-filters">
				<button 
					class="filter-btn {urgencyFilter === '' ? 'active' : ''}"
					on:click={() => setUrgencyFilter('')}
				>
					全部
				</button>
				<button 
					class="filter-btn urgency-approaching {urgencyFilter === 'approaching' ? 'active' : ''}"
					on:click={() => setUrgencyFilter('approaching')}
				>
					⏰ 临期
				</button>
				<button 
					class="filter-btn urgency-overdue {urgencyFilter === 'overdue' ? 'active' : ''}"
					on:click={() => setUrgencyFilter('overdue')}
				>
					⚠️ 逾期
				</button>
			</div>
			
			<div class="batch-actions">
				{#if canBatchDispatch()}
					<button 
						class="btn-secondary" 
						disabled={selectedIds.size === 0 || batchLoading}
						on:click={handleBatchDispatch}
					>
						{batchLoading ? '处理中...' : `批量派发 (${selectedIds.size})`}
					</button>
				{/if}
				{#if canBatchArchive()}
					<button 
						class="btn-success" 
						disabled={selectedIds.size === 0 || batchLoading}
						on:click={handleBatchArchive}
					>
						{batchLoading ? '处理中...' : `批量归档 (${selectedIds.size})`}
					</button>
				{/if}
			</div>
		</div>
		
		<div class="registration-list">
			<div class="list-header">
				<div class="col-check">
					<input 
						type="checkbox" 
						checked={selectedIds.size > 0 && selectedIds.size === registrationsByLine[selectedLine]?.length}
						on:change={selectAll}
					/>
				</div>
				<div class="col-no">报名单号</div>
				<div class="col-event">赛事名称</div>
				<div class="col-team">队伍名称</div>
				<div class="col-status">状态</div>
				<div class="col-evidence">证据</div>
				<div class="col-exception">异常原因</div>
				<div class="col-urgency">紧急度</div>
				<div class="col-due">截止日期</div>
				<div class="col-handler">处理人</div>
			</div>
			
			{#if registrationsByLine[selectedLine]?.length === 0}
				<div class="empty-state">
					<div class="empty-icon">📭</div>
					<p>暂无报名单</p>
				</div>
			{:else}
				{#each registrationsByLine[selectedLine] as item (item.id)}
					<div class="list-item" on:click={() => goToDetail(item.id)}>
						<div class="col-check" on:click|stopPropagation>
							<input 
								type="checkbox" 
								checked={selectedIds.has(item.id)}
								on:change={() => toggleSelect(item.id)}
							/>
						</div>
						<div class="col-no">
							<span class="reg-no">{item.registration_no}</span>
							{#if item.has_correction}
								<span class="correction-badge">补正中</span>
							{/if}
							{#if item.batch_info}
								<span class="batch-badge batch-{item.batch_info.batch_status}" title="批次: {item.batch_info.batch_no} | {item.batch_info.batch_status_label} ({item.batch_info.success_count}成功/{item.batch_info.fail_count}失败)">
									{#if item.batch_info.item_success === true}
										✅ 批量{item.batch_info.batch_status_label}
									{:else}
										❌ 批量{item.batch_info.batch_status_label}
									{/if}
								</span>
							{:else if item.batch_processed}
								<span class="batch-badge">批量</span>
							{/if}
							{#if item.batch_info && item.batch_info.error_message}
								<div class="batch-error-hint" title="失败原因: {item.batch_info.error_message}">
									❌ {item.batch_info.error_message.slice(0, 15)}
								</div>
							{/if}
						</div>
						<div class="col-event">{item.event_name}</div>
						<div class="col-team">{item.team_name}</div>
						<div class="col-status">
							<span class="status-badge {getStatusClass(item.status)}">
								{statusLabels[item.status]}
							</span>
						</div>
						<div class="col-evidence">
							{#if item.evidence_count > 0}
								<span class="evidence-badge">📎 {item.evidence_count}</span>
							{:else}
								<span class="no-evidence">-</span>
							{/if}
						</div>
						<div class="col-exception">
							{#if item.has_exception}
								<span class="exception-text" title={item.exception_reason}>
									⚠️ {item.exception_reason?.slice(0, 12) || '异常'}
								</span>
							{:else}
								<span class="no-exception">-</span>
							{/if}
						</div>
						<div class="col-urgency">
							<span class="urgency-badge {getUrgencyClass(item.urgency_group)}">
								{urgencyLabels[item.urgency_group]}
							</span>
						</div>
						<div class="col-due">{formatDate(item.due_date)}</div>
						<div class="col-handler">{item.current_handler_name || '-'}</div>
					</div>
				{/each}
			{/if}
		</div>
	{/if}
	
	{#if showCreateModal}
		<div class="modal-overlay" on:click={() => showCreateModal = false}>
			<div class="modal modal-wide" on:click|stopPropagation>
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
						<textarea bind:value={createForm.remark} rows="2" placeholder="请输入备注"></textarea>
					</div>

					<div class="section-title">证据材料</div>
					<div class="evidence-list">
						{#if createForm.evidence_files.length === 0}
							<div class="empty-hint">暂未添加证据材料</div>
						{:else}
							{#each createForm.evidence_files as ev, idx}
								<div class="evidence-item">
									<span class="evidence-type-tag">{evidenceTypeLabels[ev.evidence_type] || ev.evidence_type}</span>
									<span class="evidence-name">{ev.file_name}</span>
									{#if ev.is_exception}
										<span class="evidence-exception-tag">异常</span>
									{/if}
									<span class="evidence-desc">{ev.description}</span>
									<button class="remove-btn" on:click={() => removeEvidence(idx)}>×</button>
								</div>
							{/each}
						{/if}
					</div>

					<div class="add-evidence-form">
						<div class="form-row">
							<div class="form-group">
								<label>文件名称</label>
								<input type="text" bind:value={newEvidence.file_name} placeholder="如：报名申请表.pdf" />
							</div>
							<div class="form-group">
								<label>证据类型</label>
								<select bind:value={newEvidence.evidence_type}>
									{#each Object.entries(evidenceTypeLabels) as [key, label]}
										<option value={key}>{label}</option>
									{/each}
								</select>
							</div>
						</div>
						<div class="form-row">
							<div class="form-group">
								<label>描述</label>
								<input type="text" bind:value={newEvidence.description} placeholder="证据说明" />
							</div>
							<div class="form-group checkbox-group">
								<label class="checkbox-label">
									<input type="checkbox" bind:checked={newEvidence.is_exception} />
									标记为异常材料
								</label>
							</div>
						</div>
						{#if newEvidence.is_exception}
							<div class="form-group">
								<label>异常说明</label>
								<input type="text" bind:value={newEvidence.exception_note} placeholder="请说明异常情况" />
							</div>
						{/if}
						<button class="btn-secondary" on:click={addEvidence}>+ 添加证据</button>
					</div>

					<div class="section-title">异常登记</div>
					<div class="form-row">
						<div class="form-group checkbox-group">
							<label class="checkbox-label">
								<input type="checkbox" bind:checked={createForm.has_exception} />
								存在异常情况
							</label>
						</div>
					</div>
					{#if createForm.has_exception}
						<div class="form-group">
							<label>异常原因</label>
							<textarea bind:value={createForm.exception_reason} rows="2" placeholder="请详细说明异常原因"></textarea>
						</div>
					{/if}
				</div>
				<div class="modal-footer">
					<button class="btn-default" on:click={() => showCreateModal = false}>取消</button>
					<button class="btn-primary" on:click={handleCreate}>创建</button>
				</div>
			</div>
		</div>
	{/if}

	{#if showBatchModal}
		<div class="modal-overlay" on:click={cancelBatch}>
			<div class="modal modal-wide" on:click|stopPropagation>
				<div class="modal-header">
					<h3>{batchAction === 'dispatch' ? '批量派发' : '批量归档'} ({selectedIds.size}条)</h3>
					<button class="close-btn" on:click={cancelBatch}>×</button>
				</div>
				<div class="modal-body">
					<div class="form-group">
						<label>备注</label>
						<textarea bind:value={batchForm.remark} rows="2" placeholder="请输入操作备注说明"></textarea>
					</div>

					<div class="section-title">证据材料</div>
					<div class="evidence-list">
						{#if batchForm.evidence_files.length === 0}
							<div class="empty-hint">暂未添加证据材料</div>
						{:else}
							{#each batchForm.evidence_files as ev, idx}
								<div class="evidence-item">
									<span class="evidence-type-tag">{evidenceTypeLabels[ev.evidence_type] || ev.evidence_type}</span>
									<span class="evidence-name">{ev.file_name}</span>
									{#if ev.is_exception}
										<span class="evidence-exception-tag">异常</span>
									{/if}
									<span class="evidence-desc">{ev.description}</span>
									<button class="remove-btn" on:click={() => removeBatchEvidence(idx)}>×</button>
								</div>
							{/each}
						{/if}
					</div>

					<div class="add-evidence-form">
						<div class="form-row">
							<div class="form-group">
								<label>文件名称</label>
								<input type="text" bind:value={newBatchEvidence.file_name} placeholder="如：批量审批表.pdf" />
							</div>
							<div class="form-group">
								<label>证据类型</label>
								<select bind:value={newBatchEvidence.evidence_type}>
									{#each Object.entries(evidenceTypeLabels) as [key, label]}
										<option value={key}>{label}</option>
									{/each}
								</select>
							</div>
						</div>
						<div class="form-row">
							<div class="form-group">
								<label>描述</label>
								<input type="text" bind:value={newBatchEvidence.description} placeholder="证据说明" />
							</div>
							<div class="form-group checkbox-group">
								<label class="checkbox-label">
									<input type="checkbox" bind:checked={newBatchEvidence.is_exception} />
									标记为异常材料
								</label>
							</div>
						</div>
						{#if newBatchEvidence.is_exception}
							<div class="form-group">
								<label>异常说明</label>
								<input type="text" bind:value={newBatchEvidence.exception_note} placeholder="请说明异常情况" />
							</div>
						{/if}
						<button class="btn-secondary" on:click={addBatchEvidence}>+ 添加证据</button>
					</div>

					<div class="section-title">异常登记</div>
					<div class="form-row">
						<div class="form-group checkbox-group">
							<label class="checkbox-label">
								<input type="checkbox" bind:checked={batchForm.has_exception} />
								存在异常情况
							</label>
						</div>
					</div>
					{#if batchForm.has_exception}
						<div class="form-group">
							<label>异常原因</label>
							<textarea bind:value={batchForm.exception_reason} rows="2" placeholder="请详细说明异常原因"></textarea>
						</div>
					{/if}
				</div>
				<div class="modal-footer">
					<button class="btn-default" on:click={cancelBatch}>取消</button>
					<button class="btn-primary" on:click={submitBatch} disabled={batchLoading}>
						{batchLoading ? '处理中...' : '确认提交'}
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.dashboard {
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
		font-size: 24px;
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
	
	.btn-secondary {
		background: #3b82f6;
		color: white;
		border: none;
		padding: 8px 16px;
		border-radius: 6px;
		cursor: pointer;
		font-size: 13px;
	}
	
	.btn-secondary:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	
	.btn-success {
		background: #10b981;
		color: white;
		border: none;
		padding: 8px 16px;
		border-radius: 6px;
		cursor: pointer;
		font-size: 13px;
	}
	
	.btn-success:disabled {
		opacity: 0.5;
		cursor: not-allowed;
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
	
	.stats-grid {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 16px;
		margin-bottom: 24px;
	}
	
	.stat-card {
		background: white;
		border-radius: 12px;
		padding: 20px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.1);
		border-left: 4px solid #3b82f6;
	}
	
	.stat-warning {
		border-left-color: #f59e0b;
	}
	
	.stat-danger {
		border-left-color: #ef4444;
	}
	
	.stat-info {
		border-left-color: #8b5cf6;
	}
	
	.stat-label {
		font-size: 13px;
		color: #718096;
		margin-bottom: 8px;
	}
	
	.stat-value {
		font-size: 28px;
		font-weight: 600;
		color: #1a202c;
	}
	
	.stat-detail {
		margin-top: 8px;
		font-size: 12px;
		color: #a0aec0;
		display: flex;
		gap: 12px;
	}
	
	.line-tabs {
		display: flex;
		gap: 0;
		margin-bottom: 16px;
		background: white;
		border-radius: 12px;
		padding: 4px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.1);
	}
	
	.line-tab {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 14px 20px;
		border: none;
		background: transparent;
		border-radius: 8px;
		cursor: pointer;
		transition: all 0.2s;
		color: #718096;
	}
	
	.line-tab:hover {
		background: #f7fafc;
	}
	
	.line-tab.active {
		background: var(--line-color);
		color: white;
	}
	
	.line-icon {
		font-size: 18px;
	}
	
	.line-name {
		font-size: 14px;
		font-weight: 500;
	}
	
	.line-count {
		background: rgba(255,255,255,0.2);
		padding: 2px 8px;
		border-radius: 10px;
		font-size: 12px;
	}
	
	.filter-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 16px;
	}
	
	.urgency-filters {
		display: flex;
		gap: 8px;
	}
	
	.filter-btn {
		padding: 6px 14px;
		border: 1px solid #e2e8f0;
		background: white;
		border-radius: 20px;
		cursor: pointer;
		font-size: 13px;
		color: #718096;
	}
	
	.filter-btn:hover {
		border-color: #cbd5e0;
	}
	
	.filter-btn.active {
		background: #667eea;
		color: white;
		border-color: #667eea;
	}
	
	.filter-btn.urgency-approaching.active {
		background: #f59e0b;
		border-color: #f59e0b;
	}
	
	.filter-btn.urgency-overdue.active {
		background: #ef4444;
		border-color: #ef4444;
	}
	
	.batch-actions {
		display: flex;
		gap: 8px;
	}
	
	.registration-list {
		background: white;
		border-radius: 12px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.1);
		overflow: hidden;
	}
	
	.list-header {
		display: flex;
		align-items: center;
		padding: 12px 16px;
		background: #f7fafc;
		border-bottom: 1px solid #e2e8f0;
		font-size: 13px;
		color: #718096;
		font-weight: 500;
	}
	
	.list-item {
		display: flex;
		align-items: center;
		padding: 14px 16px;
		border-bottom: 1px solid #edf2f7;
		cursor: pointer;
		transition: background 0.15s;
	}
	
	.list-item:hover {
		background: #f7fafc;
	}
	
	.list-item:last-child {
		border-bottom: none;
	}
	
	.col-check {
		width: 40px;
		flex-shrink: 0;
	}
	
	.col-no {
		width: 140px;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: 8px;
	}
	
	.col-event {
		flex: 1.2;
		min-width: 0;
	}
	
	.col-team {
		flex: 1;
		min-width: 0;
	}
	
	.col-status {
		width: 90px;
		flex-shrink: 0;
	}
	
	.col-urgency {
		width: 80px;
		flex-shrink: 0;
	}
	
	.col-due {
		width: 110px;
		flex-shrink: 0;
		color: #718096;
		font-size: 13px;
	}
	
	.col-handler {
		width: 100px;
		flex-shrink: 0;
		color: #718096;
		font-size: 13px;
	}
	
	.reg-no {
		font-family: monospace;
		font-size: 13px;
		color: #2d3748;
		font-weight: 500;
	}
	
	.correction-badge {
		background: #fef3c7;
		color: #d97706;
		font-size: 11px;
		padding: 2px 6px;
		border-radius: 4px;
	}
	
	.status-badge {
		display: inline-block;
		padding: 4px 10px;
		border-radius: 12px;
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
		border-radius: 10px;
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

	.form-group select {
		padding: 10px 12px;
		border: 1px solid #e2e8f0;
		border-radius: 6px;
		font-size: 14px;
		font-family: inherit;
		background: white;
	}

	.form-group.checkbox-group {
		flex-direction: row;
		align-items: center;
	}

	.checkbox-label {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: #4a5568;
		font-weight: 500;
		cursor: pointer;
	}

	.checkbox-label input[type="checkbox"] {
		width: 16px;
		height: 16px;
	}

	.modal-wide {
		max-width: 720px;
	}

	.section-title {
		font-size: 14px;
		font-weight: 600;
		color: #2d3748;
		margin: 20px 0 12px;
		padding-bottom: 8px;
		border-bottom: 1px solid #e2e8f0;
	}

	.evidence-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 12px;
	}

	.empty-hint {
		padding: 12px;
		text-align: center;
		color: #a0aec0;
		font-size: 13px;
		background: #f7fafc;
		border-radius: 6px;
	}

	.evidence-item {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 12px;
		background: #f7fafc;
		border-radius: 6px;
		font-size: 13px;
	}

	.evidence-type-tag {
		background: #e0e7ff;
		color: #4f46e5;
		padding: 2px 8px;
		border-radius: 4px;
		font-size: 11px;
		font-weight: 500;
		flex-shrink: 0;
	}

	.evidence-name {
		font-weight: 500;
		color: #2d3748;
		flex-shrink: 0;
	}

	.evidence-exception-tag {
		background: #fee2e2;
		color: #dc2626;
		padding: 2px 8px;
		border-radius: 4px;
		font-size: 11px;
		font-weight: 500;
		flex-shrink: 0;
	}

	.evidence-desc {
		color: #718096;
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.remove-btn {
		background: none;
		border: none;
		color: #a0aec0;
		font-size: 18px;
		cursor: pointer;
		padding: 0 4px;
		line-height: 1;
	}

	.remove-btn:hover {
		color: #ef4444;
	}

	.add-evidence-form {
		padding: 12px;
		background: #f0f4ff;
		border-radius: 8px;
		margin-bottom: 8px;
	}

	.col-evidence {
		width: 70px;
		flex-shrink: 0;
	}

	.col-exception {
		width: 120px;
		flex-shrink: 0;
	}

	.evidence-badge {
		display: inline-block;
		padding: 2px 8px;
		background: #e0e7ff;
		color: #4f46e5;
		border-radius: 10px;
		font-size: 11px;
		font-weight: 500;
	}

	.no-evidence,
	.no-exception {
		color: #cbd5e0;
		font-size: 13px;
	}

	.exception-text {
		display: inline-block;
		color: #dc2626;
		font-size: 12px;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 110px;
		cursor: help;
	}

	.batch-badge {
		background: #ede9fe;
		color: #7c3aed;
		font-size: 11px;
		padding: 2px 6px;
		border-radius: 4px;
		margin-left: 4px;
	}

	.batch-badge.batch-success {
		background: #dcfce7;
		color: #166534;
	}

	.batch-badge.batch-partial {
		background: #fef3c7;
		color: #92400e;
	}

	.batch-badge.batch-failed {
		background: #fee2e2;
		color: #991b1b;
	}

	.batch-error-hint {
		color: #dc2626;
		font-size: 11px;
		margin-top: 4px;
		padding-left: 2px;
		line-height: 1.3;
		cursor: help;
	}
</style>
