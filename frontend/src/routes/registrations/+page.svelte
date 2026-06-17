<script>
	import { onMount, onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { api, statusLabels, lineLabels, urgencyLabels, evidenceTypeLabels, actionLabels, roleLabels } from '$lib/api/client.js';
	import { auth } from '$lib/stores/auth.js';
	
	let loading = true;
	let registrations = [];
	let selectedLine = '';
	let urgencyFilter = '';
	let statusFilter = '';
	let showCreateModal = false;
	let selectedIds = [];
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

	function canBatchDispatch(item) {
		return $auth.user?.role === 'audit_supervisor' && item.status === 'pending_dispatch';
	}

	function canBatchArchive(item) {
		if ($auth.user?.role !== 'venue_reviewer') return false;
		if (item.current_line !== 'archiving') return false;
		if (item.status === 'closed') return false;
		if (item.has_correction) return false;
		if (!item.team_audit_passed || !item.schedule_published) return false;
		return true;
	}

	function isItemSelectable(item) {
		return canBatchDispatch(item) || canBatchArchive(item);
	}

	function toggleSelect(item, e) {
		e.stopPropagation();
		if (!isItemSelectable(item)) return;
		if (selectedIds.includes(item.id)) {
			selectedIds = selectedIds.filter(id => id !== item.id);
		} else {
			selectedIds = [...selectedIds, item.id];
		}
	}

	function selectAll(e) {
		e.stopPropagation();
		const selectable = registrations.filter(isItemSelectable);
		if (selectedIds.length === selectable.length) {
			selectedIds = [];
		} else {
			selectedIds = selectable.map(item => item.id);
		}
	}

	$: dispatchableCount = registrations.filter(canBatchDispatch).length;
	$: archiveableCount = registrations.filter(canBatchArchive).length;
	$: selectedDispatchable = selectedIds.filter(id => registrations.find(r => r.id === id)?.status === 'pending_dispatch').length;
	$: selectedArchiveable = selectedIds.filter(id => {
		const r = registrations.find(r => r.id === id);
		return r && canBatchArchive(r);
	}).length;
	$: canShowBatchDispatch = selectedDispatchable > 0 && $auth.user?.role === 'audit_supervisor';
	$: canShowBatchArchive = selectedArchiveable > 0 && $auth.user?.role === 'venue_reviewer';

	function handleBatchDispatch() {
		batchAction = 'dispatch';
		showBatchModal = true;
	}

	function handleBatchArchive() {
		batchAction = 'archive';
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
		try {
			const idsToSubmit = batchAction === 'dispatch' ? selectedIds.filter(id => {
				const r = registrations.find(r => r.id === id);
				return r && canBatchDispatch(r);
			}) : selectedIds.filter(id => {
				const r = registrations.find(r => r.id === id);
				return r && canBatchArchive(r);
			});

			await api.batchUpdate(idsToSubmit, batchAction, batchForm.remark, batchForm.evidence_files, batchForm.has_exception ? batchForm.exception_reason : '');
			showBatchModal = false;
			selectedIds = [];
			resetBatchForm();
			loadData();
			alert('批量操作提交成功');
		} catch (e) {
			alert(e.message);
		}
	}

	function cancelBatch() {
		showBatchModal = false;
		resetBatchForm();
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
			{#if selectedIds.length > 0}
				<span class="selected-count">，已选 <strong>{selectedIds.length}</strong> 条</span>
			{/if}
			{#if canShowBatchDispatch}
				<button class="btn-batch-dispatch" on:click={handleBatchDispatch}>
					批量派发 ({selectedDispatchable})
				</button>
			{/if}
			{#if canShowBatchArchive}
				<button class="btn-batch-archive" on:click={handleBatchArchive}>
					批量归档 ({selectedArchiveable})
				</button>
			{/if}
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
						<th class="col-select">
							<input type="checkbox" 
								checked={selectedIds.length > 0 && selectedIds.length === registrations.filter(isItemSelectable).length}
								indeterminate={selectedIds.length > 0 && selectedIds.length < registrations.filter(isItemSelectable).length}
								on:change={selectAll}
								disabled={registrations.filter(isItemSelectable).length === 0}
							/>
						</th>
						<th>报名单号</th>
						<th>赛事名称</th>
						<th>队伍名称</th>
						<th>业务线</th>
						<th>状态</th>
						<th>证据</th>
						<th>异常原因</th>
						<th>紧急度</th>
						<th>截止日期</th>
						<th>创建人</th>
						<th>当前处理人</th>
					</tr>
				</thead>
				<tbody>
					{#each registrations as item (item.id)}
						<tr class:row-disabled={!isItemSelectable(item)} on:click={() => goToDetail(item.id)}>
							<td class="col-select" on:click|stopPropagation>
								<input type="checkbox" 
									checked={selectedIds.includes(item.id)}
									disabled={!isItemSelectable(item)}
									on:change={(e) => toggleSelect(item, e)}
								/>
							</td>
							<td>
								<span class="reg-no">{item.registration_no}</span>
								{#if item.has_correction}
									<span class="correction-badge">补正</span>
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
								{#if !isItemSelectable(item) && item.status !== 'closed'}
									<span class="lock-badge" title="不符合批量条件">🔒</span>
								{/if}
								{#if item.batch_info && item.batch_info.error_message}
									<div class="batch-error-hint" title="失败原因: {item.batch_info.error_message}">
										❌ {item.batch_info.error_message.slice(0, 15)}
									</div>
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
								{#if item.evidence_count > 0}
									<span class="evidence-badge">📎 {item.evidence_count}</span>
								{:else}
									<span class="no-evidence">-</span>
								{/if}
							</td>
							<td>
								{#if item.has_exception}
									<span class="exception-text" title={item.exception_reason}>
										⚠️ {item.exception_reason?.slice(0, 12) || '异常'}
									</span>
								{:else}
									<span class="no-exception">-</span>
								{/if}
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
					<h3>{batchAction === 'dispatch' ? '批量派发核验' : '批量归档'}</h3>
					<button class="close-btn" on:click={cancelBatch}>×</button>
				</div>
				<div class="modal-body">
					<div class="batch-info">
						<span class="info-label">本次操作：</span>
						<span class="info-value">
							{batchAction === 'dispatch' ? `派发 ${selectedDispatchable} 条报名单到核验线` : `归档 ${selectedArchiveable} 条报名单`}
						</span>
					</div>

					<div class="section-title">备注</div>
					<div class="form-group">
						<textarea bind:value={batchForm.remark} rows="2" placeholder="请输入操作备注（可选）"></textarea>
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
								<input type="text" bind:value={newBatchEvidence.file_name} placeholder="如：审批表.pdf" />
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
					<button class="btn-primary" on:click={submitBatch}>确认{batchAction === 'dispatch' ? '派发' : '归档'}</button>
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

	.btn-secondary {
		background: #3b82f6;
		color: white;
		border: none;
		padding: 8px 16px;
		border-radius: 6px;
		cursor: pointer;
		font-size: 13px;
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

	.col-select {
		width: 40px;
		text-align: center;
	}

	.col-select input[type="checkbox"] {
		width: 16px;
		height: 16px;
		cursor: pointer;
	}

	.col-select input[type="checkbox"]:disabled {
		cursor: not-allowed;
		opacity: 0.4;
	}

	.row-disabled {
		opacity: 0.6;
	}

	.row-disabled:hover {
		background: #f7fafc !important;
	}

	.lock-badge {
		margin-left: 4px;
		font-size: 11px;
		opacity: 0.7;
	}

	.selected-count {
		margin-left: 8px;
		color: #667eea;
		font-weight: 500;
	}

	.selected-count strong {
		color: #667eea;
		font-size: 14px;
	}

	.btn-batch-dispatch,
	.btn-batch-archive {
		margin-left: 12px;
		padding: 6px 14px;
		border: none;
		border-radius: 6px;
		cursor: pointer;
		font-size: 13px;
		font-weight: 500;
		transition: all 0.2s;
	}

	.btn-batch-dispatch {
		background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
		color: white;
	}

	.btn-batch-dispatch:hover {
		transform: translateY(-1px);
		box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
	}

	.btn-batch-archive {
		background: linear-gradient(135deg, #10b981 0%, #059669 100%);
		color: white;
	}

	.btn-batch-archive:hover {
		transform: translateY(-1px);
		box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
	}

	.batch-info {
		background: #f0f9ff;
		border: 1px solid #e0f2fe;
		border-radius: 8px;
		padding: 12px 16px;
		margin-bottom: 8px;
	}

	.info-label {
		color: #64748b;
		font-size: 13px;
		font-weight: 500;
	}

	.info-value {
		color: #0369a1;
		font-size: 14px;
		font-weight: 600;
	}
</style>
