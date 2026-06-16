<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { auth } from '$lib/stores';
	import {
		api,
		statusColors,
		warningColors,
		rolePermissions,
		statusFlowMap,
		statusRequiresException,
		statusExceptionHints,
		formatDate,
		formatDateOnly,
		maskIdCard,
		getStatusLabel
	} from '$lib/api';

	let form = null;
	let loading = true;
	let error = '';
	let successMessage = '';

	let activeTab = 'registration';
	let formId;

	$: currentStage = form ? getCurrentStage(form.status) : '';

	function getCurrentStage(status) {
		switch (status) {
			case 'pending_assignment':
			case 'returned_for_correction':
			case 'missing_materials':
				return 'registration';
			case 'processing':
			case 'timeout':
				return 'review';
			case 'pending_review':
			case 'status_conflict':
				return 'supervise';
			case 'closed':
				return 'done';
			default:
				return '';
		}
	}

	let showStatusModal = false;
	let statusAction = {
		new_status: '',
		notes: '',
		exception_reason: '',
		warning_level: ''
	};

	let showEvidenceModal = false;
	let evidenceForm = {
		evidence_type: '',
		evidence_name: '',
		description: '',
		is_valid: true
	};

	let evidenceTypeOptions = [];
	let statusOptions = [];
	let warningLevelOptions = [];

	$: currentUser = $auth.user;
	$: userRole = currentUser?.role || '';
	$: permissions = rolePermissions[userRole] || {};

	$: allowedTransitions = form?.allowed_transitions || [];
	$: availableStatuses = allowedTransitions.length > 0
		? allowedTransitions.map(t => t.target_status)
		: (statusFlowMap[form?.status] || []);

	$: transitionMap = {};
	$: {
		transitionMap = {};
		for (const t of allowedTransitions) {
			transitionMap[t.target_status] = t;
		}
	}

	$: pendingReviewActionsForSupervisor = form?.status === 'pending_review' && permissions.canSupervise;
	$: statusConflictActionsForSupervisor = form?.status === 'status_conflict' && permissions.canSupervise;
	$: canOpenStatusModal = allowedTransitions.length > 0;

	$: canEditRegistration =
		permissions.canCreate ||
		permissions.canCorrect ||
		(form?.status === 'returned_for_correction' && permissions.canCorrect);

	$: canEditVerification =
		permissions.canProcess || permissions.canReview;

	$: canEditReview = permissions.canSupervise;

	$: isCorrectionState =
		form?.status === 'returned_for_correction' ||
		form?.status === 'missing_materials' ||
		form?.status === 'timeout';

	async function loadForm() {
		loading = true;
		error = '';
		try {
			form = await api.getForm(formId);
		} catch (e) {
			error = e.message || '加载失败';
		} finally {
			loading = false;
		}
	}

	async function loadConstants() {
		try {
			const data = await api.getConstants();
			evidenceTypeOptions = data.evidence_types;
			statusOptions = data.form_statuses;
			warningLevelOptions = data.warning_levels;
		} catch (e) {
			console.error('加载常量失败:', e);
		}
	}

	async function handleStatusChange() {
		if (!statusAction.new_status) {
			error = '请选择目标状态';
			return;
		}
		const transitionInfo = transitionMap[statusAction.new_status];
		const needException = transitionInfo
			? transitionInfo.requires_exception_reason
			: statusRequiresException[statusAction.new_status];

		if (needException && !statusAction.exception_reason.trim()) {
			error = '请填写异常原因';
			return;
		}

		try {
			const payload = {
				new_status: statusAction.new_status,
				notes: statusAction.notes,
				exception_reason: statusAction.exception_reason || '',
				warning_level: statusAction.warning_level || undefined
			};

			form = await api.updateFormStatus(formId, payload);
			showStatusModal = false;
			successMessage = '状态更新成功：' + getStatusLabel(statusAction.new_status);
			statusAction = { new_status: '', notes: '', exception_reason: '', warning_level: '' };
			setTimeout(() => (successMessage = ''), 3000);
		} catch (e) {
			error = e.message || '状态更新失败';
		}
	}

	async function handleAddEvidence() {
		if (!evidenceForm.evidence_type || !evidenceForm.evidence_name) {
			error = '请填写材料类型和名称';
			return;
		}

		try {
			await api.addEvidence(formId, evidenceForm);
			showEvidenceModal = false;
			evidenceForm = { evidence_type: '', evidence_name: '', description: '', is_valid: true };
			await loadForm();
			successMessage = '证据材料添加成功';
			setTimeout(() => (successMessage = ''), 3000);
		} catch (e) {
			error = e.message || '添加失败';
		}
	}

	async function updateEvidenceValidity(evidenceId, isValid) {
		try {
			await api.updateEvidence(evidenceId, { is_valid: isValid });
			await loadForm();
			successMessage = isValid ? '材料已标记为有效' : '材料已标记为无效';
			setTimeout(() => (successMessage = ''), 3000);
		} catch (e) {
			error = e.message || '更新失败';
		}
	}

	function openStatusModal() {
		statusAction = { new_status: '', notes: '', exception_reason: '', warning_level: '' };
		showStatusModal = true;
	}

	function openEvidenceModal() {
		showEvidenceModal = true;
	}

	function getStatusLabel(statusValue) {
		const opt = statusOptions.find(o => o.value === statusValue);
		return opt ? opt.label : statusValue;
	}

	function getWarningLabel(warningValue) {
		const opt = warningLevelOptions.find(o => o.value === warningValue);
		return opt ? opt.label : warningValue;
	}

	function getEvidenceTypeLabel(typeValue) {
		const opt = evidenceTypeOptions.find(o => o.value === typeValue);
		return opt ? opt.label : typeValue;
	}

	function clearError() {
		error = '';
	}

	onMount(() => {
		if (!$auth.isAuthenticated) {
			goto('/');
			return;
		}
		formId = $page.params.id;
		loadConstants();
		loadForm();
	});
</script>

<div class="detail-page">
	{#if loading}
		<div class="loading">加载中...</div>
	{:else if !form}
		<div class="error-box">加载失败，请返回重试</div>
	{:else}
		<div class="detail-header">
			<div class="header-left">
				<button class="back-btn" on:click={() => goto('/dashboard')}>← 返回列表</button>
				<div>
					<h1>{form.form_no}</h1>
					<p class="subtitle">
						{form.business_type_display} · 申请人：{form.applicant_name}
					</p>
				</div>
			</div>
			<div class="header-right">
				<span class="status-badge {statusColors[form.status]}">
					{form.status_display}
				</span>
				<span class="warning-badge {warningColors[form.warning_level]}">
					{form.warning_level_display}
				</span>
			</div>
		</div>

		{#if successMessage}
			<div class="success-box">{successMessage}</div>
		{/if}

		{#if error}
			<div class="error-box" on:click={clearError}>{error} ×</div>
		{/if}

		{#if form.exception_reason}
			<div class="exception-box">
				<span class="exception-icon">⚠️</span>
				<div>
					<div class="exception-title">异常原因</div>
					<div class="exception-content">{form.exception_reason}</div>
				</div>
			</div>
		{/if}

		{#if form.correction_notes}
			<div class="correction-box">
				<span class="correction-icon">📝</span>
				<div>
					<div class="correction-title">补正说明</div>
					<div class="correction-content">{form.correction_notes}</div>
				</div>
			</div>
		{/if}

		<div class="info-cards">
			<div class="info-card">
				<h3>申请人信息</h3>
				<div class="info-grid">
					<div class="info-item">
						<span class="info-label">姓名</span>
						<span class="info-value">{form.applicant_name}</span>
					</div>
					<div class="info-item">
						<span class="info-label">身份证号</span>
						<span class="info-value">{maskIdCard(form.applicant_id_card)}</span>
					</div>
					<div class="info-item">
						<span class="info-label">联系电话</span>
						<span class="info-value">{form.applicant_phone}</span>
					</div>
					<div class="info-item">
						<span class="info-label">住址</span>
						<span class="info-value">{form.applicant_address}</span>
					</div>
				</div>
			</div>

			<div class="info-card">
				<h3>办理责任链</h3>
				<div class="current-owner-bar">
					<span class="owner-label">当前处理人</span>
					{#if form.current_owner}
						<span class="owner-value">
							{form.current_owner.first_name}{form.current_owner.last_name}
							<span class="owner-role">({form.current_owner.role_display})</span>
						</span>
					{:else}
						<span class="owner-value none">暂无 / 等待分配</span>
					{/if}
				</div>
				<div class="responsibility-chain">
					<div class="chain-item {form.registrar ? 'completed' : ''} {currentStage === 'registration' ? 'active' : ''}">
						<span class="chain-role">登记员</span>
						<span class="chain-person">
							{#if form.registrar}
								{form.registrar.first_name}{form.registrar.last_name}
							{:else}
								未指派
							{/if}
						</span>
						{#if currentStage === 'registration'}
							<span class="stage-badge">当前环节</span>
						{/if}
					</div>
					<div class="chain-arrow">→</div>
					<div class="chain-item {form.reviewer ? 'completed' : ''} {currentStage === 'review' ? 'active' : ''}">
						<span class="chain-role">审核主管</span>
						<span class="chain-person">
							{#if form.reviewer}
								{form.reviewer.first_name}{form.reviewer.last_name}
							{:else}
								未处理
							{/if}
						</span>
						{#if currentStage === 'review'}
							<span class="stage-badge">当前环节</span>
						{/if}
					</div>
					<div class="chain-arrow">→</div>
					<div class="chain-item {form.supervisor ? 'completed' : ''} {currentStage === 'supervise' ? 'active' : ''} {currentStage === 'done' ? 'all-done' : ''}">
						<span class="chain-role">复核负责人</span>
						<span class="chain-person">
							{#if form.supervisor}
								{form.supervisor.first_name}{form.supervisor.last_name}
							{:else}
								待复核
							{/if}
						</span>
						{#if currentStage === 'supervise'}
							<span class="stage-badge">当前环节</span>
						{/if}
						{#if currentStage === 'done'}
							<span class="stage-badge done">已办结</span>
						{/if}
					</div>
				</div>
			</div>

			<div class="info-card">
				<h3>时间信息</h3>
				<div class="info-grid">
					<div class="info-item">
						<span class="info-label">创建时间</span>
						<span class="info-value">{formatDate(form.created_at)}</span>
					</div>
					<div class="info-item">
						<span class="info-label">更新时间</span>
						<span class="info-value">{formatDate(form.updated_at)}</span>
					</div>
					<div class="info-item">
						<span class="info-label">截止时间</span>
						<span class="info-value">{formatDateOnly(form.deadline)}</span>
					</div>
					<div class="info-item">
						<span class="info-label">办结时间</span>
						<span class="info-value">{formatDateOnly(form.closed_at)}</span>
					</div>
				</div>
			</div>
		</div>

		<div class="function-tabs">
			<button
				class="tab-btn {activeTab === 'registration' ? 'active' : ''}"
				class:disabled={!canEditRegistration && form.status !== 'closed'}
				on:click={() => (activeTab = 'registration')}
			>
				📋 户籍办理单登记
				{#if isCorrectionState && permissions.canCorrect}
					<span class="tab-badge">补正</span>
				{/if}
			</button>
			<button
				class="tab-btn {activeTab === 'verification' ? 'active' : ''}"
				class:disabled={!canEditVerification}
				on:click={() => (activeTab = 'verification')}
			>
				🔍 过程核验
			</button>
			<button
				class="tab-btn {activeTab === 'review' ? 'active' : ''}"
				class:disabled={!canEditReview}
				on:click={() => (activeTab = 'review')}
			>
				✅ 复核归档
			</button>
		</div>

		<div class="tab-content">
			{#if activeTab === 'registration'}
				<div class="panel">
					<div class="panel-header">
						<h2>申请信息登记</h2>
						{#if canEditRegistration && form.status !== 'closed'}
							<div class="panel-actions">
								<button class="secondary-btn" on:click={openEvidenceModal}>
									+ 添加证据材料
								</button>
								{#if canOpenStatusModal}
									<button class="primary-btn" on:click={openStatusModal}>
										变更状态
									</button>
								{/if}
							</div>
						{/if}
					</div>

					<div class="panel-body">
						<div class="form-section">
							<h3>申请事由</h3>
							<p class="description-text">{form.description}</p>
						</div>

						<div class="form-section">
							<div class="section-header">
								<h3>证据材料清单</h3>
								<span class="material-count">共 {form.evidences.length} 份</span>
							</div>
							{#if form.evidences.length === 0}
								<div class="empty-state-small">暂无证据材料</div>
							{:else}
								<div class="evidence-list">
									{#each form.evidences as evidence}
										<div class="evidence-item" class:invalid={!evidence.is_valid}>
											<div class="evidence-main">
												<span class="evidence-type-tag">{getEvidenceTypeLabel(evidence.evidence_type)}</span>
												<span class="evidence-name">{evidence.evidence_name}</span>
												{#if !evidence.is_valid}
													<span class="invalid-tag">已失效</span>
												{/if}
											</div>
											{#if evidence.description}
												<p class="evidence-desc">{evidence.description}</p>
											{/if}
											<div class="evidence-meta">
												<span>
													上传人：{evidence.uploaded_by?.first_name || '-'}{evidence.uploaded_by?.last_name || ''}
												</span>
												<span>{formatDate(evidence.uploaded_at)}</span>
												{#if canEditRegistration || canEditVerification || canEditReview}
													<button
														class="link-btn"
														on:click={() => updateEvidenceValidity(evidence.id, !evidence.is_valid)}
													>
														{evidence.is_valid ? '标记无效' : '标记有效'}
													</button>
												{/if}
											</div>
										</div>
									{/each}
								</div>
							{/if}
						</div>
					</div>
				</div>
			{:else if activeTab === 'verification'}
				<div class="panel">
					<div class="panel-header">
						<h2>过程核验处理</h2>
						{#if canEditVerification && canOpenStatusModal}
							<div class="panel-actions">
								<button class="secondary-btn" on:click={openEvidenceModal}>
									+ 补充材料
								</button>
								<button class="primary-btn" on:click={openStatusModal}>
									提交审核结果
								</button>
							</div>
						{/if}
					</div>

					<div class="panel-body">
						<div class="verification-guide">
							<div class="guide-item">
								<span class="guide-icon">1️⃣</span>
								<div>
									<div class="guide-title">核验申请材料</div>
									<div class="guide-desc">检查身份证、户口簿及相关证明材料是否齐全有效</div>
								</div>
							</div>
							<div class="guide-item">
								<span class="guide-icon">2️⃣</span>
								<div>
									<div class="guide-title">核实业务真实性</div>
									<div class="guide-desc">核对申请人信息与系统记录是否一致</div>
								</div>
							</div>
							<div class="guide-item">
								<span class="guide-icon">3️⃣</span>
								<div>
									<div class="guide-title">作出审核结论</div>
									<div class="guide-desc">审核通过提交复核，或说明原因退回补正</div>
								</div>
							</div>
						</div>

						{#if canEditVerification}
							<div class="status-actions">
								<h3>快速操作</h3>
								<div class="action-grid">
									{#if availableStatuses.includes('pending_review')}
										<button
											class="action-btn success"
											on:click={() => {
												statusAction.new_status = 'pending_review';
												statusAction.notes = '材料核验通过，提交复核';
												showStatusModal = true;
											}}
										>
											✓ 审核通过，提交复核
										</button>
									{/if}
									{#if availableStatuses.includes('returned_for_correction')}
										<button
											class="action-btn warning"
											on:click={() => {
												statusAction.new_status = 'returned_for_correction';
												showStatusModal = true;
											}}
										>
											↩ 退回补正
										</button>
									{/if}
									{#if availableStatuses.includes('missing_materials')}
										<button
											class="action-btn danger"
											on:click={() => {
												statusAction.new_status = 'missing_materials';
												showStatusModal = true;
											}}
										>
											⚠ 材料缺失
										</button>
									{/if}
									{#if availableStatuses.includes('timeout')}
										<button
											class="action-btn danger"
											on:click={() => {
												statusAction.new_status = 'timeout';
												statusAction.warning_level = 'critical';
												showStatusModal = true;
											}}
										>
											⏰ 标记超时
										</button>
									{/if}
								</div>
							</div>
						{/if}
					</div>
				</div>
			{:else if activeTab === 'review'}
				<div class="panel">
					<div class="panel-header">
						<h2>复核归档</h2>
						{#if canEditReview && canOpenStatusModal}
							<div class="panel-actions">
								<button class="primary-btn" on:click={openStatusModal}>
									完成复核
								</button>
							</div>
						{/if}
					</div>

					<div class="panel-body">
						{#if form.status === 'pending_review' || form.status === 'status_conflict'}
							<div class="review-notice">
								<div class="notice-icon">📋</div>
								<div>
									<div class="notice-title">
										{form.status === 'status_conflict' ? '状态冲突待处置' : '待复核办理单'}
									</div>
									<div class="notice-desc">
										{#if form.status === 'status_conflict'}
											请先确认冲突来源，决定是否解除冲突继续处理，或直接办结归档。
										{:else}
											请仔细核验所有材料和审核过程，确认无误后办结归档。
											如发现问题，请退回补正。
										{/if}
									</div>
									{#if form.exception_reason}
										<div class="notice-reason">
											<strong>异常原因：</strong>{form.exception_reason}
										</div>
									{/if}
								</div>
							</div>
						{/if}

						{#if canEditReview && allowedTransitions.length > 0}
							<div class="status-actions">
								<h3>复核结论（仅复核负责人可见）</h3>
								<div class="action-grid">
									{#each allowedTransitions as t}
										{@const isClose = t.target_status === 'closed'}
										{@const isReturn = t.target_status === 'returned_for_correction'}
										{@const isMissing = t.target_status === 'missing_materials'}
										{@const isTimeout = t.target_status === 'timeout'}
										{@const isConflict = t.target_status === 'status_conflict'}
										{@const isResolveProcessing = t.target_status === 'processing' && form.status === 'status_conflict'}

										<button
											class="action-btn large {isClose ? 'success' : isReturn || isMissing ? 'warning' : isConflict || isTimeout ? 'danger' : 'primary'}"
											on:click={() => {
												statusAction.new_status = t.target_status;
												statusAction.notes = isClose
													? '复核通过，材料齐全，准予归档'
													: isResolveProcessing
														? '状态冲突已解决，继续处理'
														: '';
												showStatusModal = true;
											}}
										>
											{#if isClose}
												✅ {t.target_status_display}
											{:else if isReturn}
												↩ {t.target_status_display}
											{:else if isMissing}
												📎 {t.target_status_display}
											{:else if isTimeout}
												⏰ {t.target_status_display}
											{:else if isConflict}
												⚠️ {t.target_status_display}
											{:else if isResolveProcessing}
												🔄 {t.target_status_display}（解除冲突）
											{:else}
												➡️ {t.target_status_display}
											{/if}
										</button>
									{/each}
								</div>
								{#if form.status === 'pending_review' || form.status === 'status_conflict'}
									<div class="role-permission-hint">
										ℹ️ 仅复核负责人（supervisor）可执行待复核阶段的归档、退回、缺料、超时、冲突处置操作
									</div>
								{/if}
							</div>
						{/if}

						{#if !canEditReview && (form.status === 'pending_review' || form.status === 'status_conflict')}
							<div class="no-permission-box">
								<div class="lock-icon">🔒</div>
								<div>
									<div class="lock-title">待复核阶段</div>
									<div class="lock-desc">
										当前登录角色为「{currentUser?.role_display}」，
										待复核阶段仅<strong>派出所复核负责人（supervisor）</strong>可执行退回、归档、冲突处置操作。
									</div>
								</div>
							</div>
						{/if}
					</div>
				</div>
			{/if}
		</div>

		<div class="records-section">
			<h2>操作记录（责任追踪）</h2>
			<div class="timeline">
				{#each form.operation_records as record, index}
					<div class="timeline-item">
						<div class="timeline-dot"></div>
						<div class="timeline-content">
							<div class="timeline-header">
								<span class="timeline-action">{record.action}</span>
								<span class="timeline-role-badge">{record.operator_role_display}</span>
							</div>
							{#if record.notes}
								<p class="timeline-notes">{record.notes}</p>
							{/if}
							<div class="timeline-meta">
								<span>操作人：{record.operator?.first_name || '-'}{record.operator?.last_name || ''}</span>
								<span>{formatDate(record.created_at)}</span>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>

		{#if showStatusModal}
			<div class="modal-overlay" on:click={() => (showStatusModal = false)}>
				<div class="modal" on:click|stopPropagation>
					<div class="modal-header">
						<h3>变更办理单状态</h3>
						<button class="close-btn" on:click={() => (showStatusModal = false)}>×</button>
					</div>
					<div class="modal-body">
						<div class="form-group">
							<label>当前状态</label>
							<div class="current-status-display">
								<span class="status-badge {statusColors[form.status]}">
									{form.status_display}
								</span>
								{#if form.current_owner}
									<span class="current-owner-hint">
										当前处理人：{form.current_owner.first_name}{form.current_owner.last_name}（{form.current_owner.role_display}）
									</span>
								{/if}
							</div>
						</div>
						<div class="form-group">
							<label>目标状态 *</label>
							<select bind:value={statusAction.new_status} required>
								<option value="">请选择目标状态</option>
								{#if allowedTransitions && allowedTransitions.length > 0}
									{#each allowedTransitions as t}
										<option value={t.target_status}>{t.target_status_display}</option>
									{/each}
								{:else}
									{#each availableStatuses as statusVal}
										<option value={statusVal}>{getStatusLabel(statusVal)}</option>
									{/each}
								{/if}
							</select>
						</div>

						{#if statusAction.new_status}
							{@const t = transitionMap[statusAction.new_status]}
							{@const needException = t ? t.requires_exception_reason : statusRequiresException[statusAction.new_status]}
							{@const hint = t ? t.exception_hint : (statusExceptionHints[statusAction.new_status] || '')}
							{@const suggested = t ? t.suggested_owner : null}

							{#if suggested && suggested.role !== 'closed'}
								<div class="suggested-owner-card">
									<div class="owner-icon">→</div>
									<div class="owner-body">
										<div class="owner-title">流转后建议责任人</div>
										<div class="owner-name">
											{suggested.first_name || ''}{suggested.last_name || ''}
											{#if suggested.username && !(suggested.first_name)}
												（{suggested.username}）
											{/if}
										</div>
										<div class="owner-role">{suggested.role_display}</div>
									</div>
								</div>
							{/if}

							{#if needException}
								<div class="form-group">
									<label>
										异常原因 *
										<span class="hint-star">必填</span>
									</label>
									<textarea
										bind:value={statusAction.exception_reason}
										placeholder={hint || '请详细说明异常原因...'}
										rows="3"
										required
									></textarea>
									{#if hint}
										<div class="form-hint">{hint}</div>
									{/if}
								</div>
							{/if}
						{/if}

						{#if statusAction.new_status === 'timeout' || statusAction.new_status === 'status_conflict'}
							<div class="form-group">
								<label>预警等级</label>
								<select bind:value={statusAction.warning_level}>
									<option value="">保持当前等级</option>
									{#each warningLevelOptions as level}
										<option value={level.value}>{level.label}</option>
									{/each}
								</select>
							</div>
						{/if}
						<div class="form-group">
							<label>操作备注</label>
							<textarea
								bind:value={statusAction.notes}
								placeholder="请输入操作备注说明（可选）..."
								rows="3"
							></textarea>
						</div>
					</div>
					<div class="modal-footer">
						<button class="secondary-btn" on:click={() => (showStatusModal = false)}>取消</button>
						<button class="primary-btn" on:click={handleStatusChange}>确认变更</button>
					</div>
				</div>
			</div>
		{/if}

		{#if showEvidenceModal}
			<div class="modal-overlay" on:click={() => (showEvidenceModal = false)}>
				<div class="modal" on:click|stopPropagation>
					<div class="modal-header">
						<h3>添加证据材料</h3>
						<button class="close-btn" on:click={() => (showEvidenceModal = false)}>×</button>
					</div>
					<div class="modal-body">
						<div class="form-group">
							<label>材料类型 *</label>
							<select bind:value={evidenceForm.evidence_type} required>
								<option value="">请选择材料类型</option>
								{#each evidenceTypeOptions as type}
									<option value={type.value}>{type.label}</option>
								{/each}
							</select>
						</div>
						<div class="form-group">
							<label>材料名称 *</label>
							<input
								type="text"
								bind:value={evidenceForm.evidence_name}
								placeholder="请输入材料名称"
								required
							/>
						</div>
						<div class="form-group">
							<label>材料说明</label>
							<textarea
								bind:value={evidenceForm.description}
								placeholder="请输入材料说明..."
								rows="3"
							></textarea>
						</div>
						<div class="form-group checkbox-group">
							<label>
								<input type="checkbox" bind:checked={evidenceForm.is_valid} />
								标记为有效材料
							</label>
						</div>
					</div>
					<div class="modal-footer">
						<button class="secondary-btn" on:click={() => (showEvidenceModal = false)}>取消</button>
						<button class="primary-btn" on:click={handleAddEvidence}>添加材料</button>
					</div>
				</div>
			</div>
		{/if}
	{/if}
</div>

<style>
	.detail-page {
		padding: 0;
	}

	.detail-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: 20px;
		flex-wrap: wrap;
		gap: 16px;
	}

	.header-left {
		display: flex;
		align-items: center;
		gap: 16px;
	}

	.back-btn {
		background: none;
		border: none;
		color: #6b7280;
		cursor: pointer;
		font-size: 14px;
		padding: 8px 12px;
		border-radius: 6px;
		transition: all 0.2s;
	}

	.back-btn:hover {
		background: #f3f4f6;
		color: #374151;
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

	.header-right {
		display: flex;
		gap: 8px;
	}

	.status-badge,
	.warning-badge {
		display: inline-block;
		padding: 6px 14px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 500;
		border: 1px solid transparent;
	}

	.success-box {
		background: #f0fdf4;
		border: 1px solid #bbf7d0;
		color: #166534;
		padding: 12px 16px;
		border-radius: 8px;
		margin-bottom: 16px;
	}

	.error-box {
		background: #fef2f2;
		border: 1px solid #fecaca;
		color: #dc2626;
		padding: 12px 16px;
		border-radius: 8px;
		margin-bottom: 16px;
		cursor: pointer;
	}

	.exception-box {
		background: #fff7ed;
		border: 1px solid #fed7aa;
		border-left: 4px solid #f97316;
		padding: 16px;
		border-radius: 8px;
		margin-bottom: 16px;
		display: flex;
		gap: 12px;
		align-items: flex-start;
	}

	.exception-icon {
		font-size: 24px;
	}

	.exception-title {
		font-weight: 600;
		color: #c2410c;
		margin-bottom: 4px;
	}

	.exception-content {
		color: #7c2d12;
		font-size: 14px;
	}

	.correction-box {
		background: #eff6ff;
		border: 1px solid #bfdbfe;
		border-left: 4px solid #3b82f6;
		padding: 16px;
		border-radius: 8px;
		margin-bottom: 16px;
		display: flex;
		gap: 12px;
		align-items: flex-start;
	}

	.correction-icon {
		font-size: 24px;
	}

	.correction-title {
		font-weight: 600;
		color: #1e40af;
		margin-bottom: 4px;
	}

	.correction-content {
		color: #1e3a8a;
		font-size: 14px;
	}

	.info-cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
		gap: 16px;
		margin-bottom: 24px;
	}

	.info-card {
		background: white;
		border-radius: 8px;
		padding: 20px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	}

	.info-card h3 {
		font-size: 14px;
		font-weight: 600;
		color: #6b7280;
		margin: 0 0 16px 0;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.info-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}

	.info-item {
		display: flex;
		flex-direction: column;
	}

	.info-label {
		font-size: 12px;
		color: #9ca3af;
		margin-bottom: 4px;
	}

	.info-value {
		font-size: 14px;
		color: #374151;
	}

	.responsibility-chain {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.current-owner-bar {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 12px;
		background: #eff6ff;
		border-radius: 6px;
		margin-bottom: 12px;
		border: 1px solid #bfdbfe;
	}

	.owner-label {
		font-size: 12px;
		color: #6b7280;
		white-space: nowrap;
	}

	.owner-value {
		font-size: 14px;
		font-weight: 600;
		color: #1e3a5f;
	}

	.owner-value.none {
		color: #9ca3af;
		font-weight: 400;
	}

	.owner-role {
		font-weight: 400;
		font-size: 12px;
		color: #6b7280;
		margin-left: 4px;
	}

	.chain-item {
		flex: 1;
		padding: 12px;
		background: #f9fafb;
		border-radius: 8px;
		border: 2px solid #e5e7eb;
		text-align: center;
		transition: all 0.2s;
	}

	.chain-item.completed {
		background: #f0fdf4;
		border-color: #86efac;
	}

	.chain-item.active {
		background: #eff6ff;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
	}

	.chain-item.all-done {
		background: #f0fdf4;
		border-color: #16a34a;
	}

	.stage-badge {
		display: inline-block;
		margin-top: 6px;
		padding: 2px 8px;
		background: #3b82f6;
		color: white;
		font-size: 11px;
		border-radius: 10px;
		font-weight: 500;
	}

	.stage-badge.done {
		background: #16a34a;
	}

	.chain-role {
		display: block;
		font-size: 12px;
		color: #6b7280;
		margin-bottom: 4px;
	}

	.chain-person {
		display: block;
		font-size: 14px;
		font-weight: 600;
		color: #374151;
	}

	.chain-arrow {
		color: #d1d5db;
		font-size: 20px;
	}

	.function-tabs {
		display: flex;
		gap: 4px;
		border-bottom: 2px solid #e5e7eb;
		margin-bottom: 20px;
	}

	.tab-btn {
		padding: 12px 24px;
		background: none;
		border: none;
		border-bottom: 3px solid transparent;
		font-size: 14px;
		font-weight: 500;
		color: #6b7280;
		cursor: pointer;
		transition: all 0.2s;
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.tab-btn:hover:not(:disabled) {
		color: #1e3a5f;
		background: #f9fafb;
	}

	.tab-btn.active {
		color: #1e3a5f;
		border-bottom-color: #1e3a5f;
	}

	.tab-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.tab-badge {
		background: #ef4444;
		color: white;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 11px;
	}

	.panel {
		background: white;
		border-radius: 8px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
		margin-bottom: 24px;
		overflow: hidden;
	}

	.panel-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 20px;
		border-bottom: 1px solid #f3f4f6;
		flex-wrap: wrap;
		gap: 12px;
	}

	.panel-header h2 {
		font-size: 18px;
		color: #1f2937;
		margin: 0;
	}

	.panel-actions {
		display: flex;
		gap: 8px;
	}

	.panel-body {
		padding: 20px;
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

	.form-section {
		margin-bottom: 24px;
	}

	.form-section:last-child {
		margin-bottom: 0;
	}

	.form-section h3 {
		font-size: 14px;
		font-weight: 600;
		color: #374151;
		margin: 0 0 12px 0;
	}

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 12px;
	}

	.material-count {
		font-size: 13px;
		color: #6b7280;
	}

	.description-text {
		background: #f9fafb;
		padding: 16px;
		border-radius: 6px;
		color: #374151;
		line-height: 1.7;
		margin: 0;
	}

	.empty-state-small {
		text-align: center;
		padding: 40px;
		color: #9ca3af;
		font-size: 14px;
		background: #f9fafb;
		border-radius: 6px;
	}

	.evidence-list {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.evidence-item {
		padding: 16px;
		background: #f9fafb;
		border-radius: 6px;
		border-left: 4px solid #10b981;
		transition: all 0.2s;
	}

	.evidence-item.invalid {
		border-left-color: #ef4444;
		opacity: 0.6;
	}

	.evidence-main {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 8px;
		flex-wrap: wrap;
	}

	.evidence-type-tag {
		background: #e0e7ff;
		color: #3730a3;
		padding: 3px 10px;
		border-radius: 4px;
		font-size: 12px;
		font-weight: 500;
	}

	.evidence-name {
		font-weight: 500;
		color: #374151;
	}

	.invalid-tag {
		background: #fee2e2;
		color: #dc2626;
		padding: 3px 10px;
		border-radius: 4px;
		font-size: 12px;
		font-weight: 500;
	}

	.evidence-desc {
		color: #6b7280;
		font-size: 13px;
		margin: 0 0 8px 0;
	}

	.evidence-meta {
		display: flex;
		gap: 16px;
		font-size: 12px;
		color: #9ca3af;
		flex-wrap: wrap;
	}

	.link-btn {
		background: none;
		border: none;
		color: #3b82f6;
		cursor: pointer;
		font-size: 12px;
		padding: 0;
	}

	.link-btn:hover {
		text-decoration: underline;
	}

	.verification-guide {
		background: #f0f9ff;
		border-radius: 8px;
		padding: 20px;
		margin-bottom: 24px;
	}

	.guide-item {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		margin-bottom: 16px;
	}

	.guide-item:last-child {
		margin-bottom: 0;
	}

	.guide-icon {
		font-size: 20px;
	}

	.guide-title {
		font-weight: 600;
		color: #0c4a6e;
		margin-bottom: 2px;
	}

	.guide-desc {
		color: #0369a1;
		font-size: 13px;
	}

	.status-actions h3 {
		font-size: 14px;
		font-weight: 600;
		color: #374151;
		margin: 0 0 16px 0;
	}

	.action-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 12px;
	}

	.action-btn {
		padding: 16px;
		border: 2px solid transparent;
		border-radius: 8px;
		font-size: 14px;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.2s;
		text-align: center;
	}

	.action-btn.success {
		background: #f0fdf4;
		color: #166534;
		border-color: #86efac;
	}

	.action-btn.success:hover {
		background: #dcfce7;
	}

	.action-btn.warning {
		background: #fff7ed;
		color: #c2410c;
		border-color: #fdba74;
	}

	.action-btn.warning:hover {
		background: #ffedd5;
	}

	.action-btn.danger {
		background: #fef2f2;
		color: #991b1b;
		border-color: #fca5a5;
	}

	.action-btn.danger:hover {
		background: #fee2e2;
	}

	.action-btn.primary {
		background: #eff6ff;
		color: #1e40af;
		border-color: #93c5fd;
	}

	.action-btn.primary:hover {
		background: #dbeafe;
	}

	.action-btn.large {
		padding: 20px;
		font-size: 15px;
	}

	.review-notice {
		background: #fef3c7;
		border: 1px solid #fcd34d;
		border-radius: 8px;
		padding: 20px;
		display: flex;
		gap: 16px;
		align-items: flex-start;
		margin-bottom: 24px;
	}

	.notice-icon {
		font-size: 32px;
	}

	.notice-title {
		font-weight: 600;
		color: #92400e;
		margin-bottom: 4px;
	}

	.notice-desc {
		color: #78350f;
		font-size: 14px;
	}

	.records-section {
		background: white;
		border-radius: 8px;
		padding: 24px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	}

	.records-section h2 {
		font-size: 18px;
		color: #1f2937;
		margin: 0 0 20px 0;
	}

	.timeline {
		position: relative;
		padding-left: 24px;
	}

	.timeline::before {
		content: '';
		position: absolute;
		left: 8px;
		top: 8px;
		bottom: 8px;
		width: 2px;
		background: #e5e7eb;
	}

	.timeline-item {
		position: relative;
		padding-bottom: 24px;
	}

	.timeline-item:last-child {
		padding-bottom: 0;
	}

	.timeline-dot {
		position: absolute;
		left: -24px;
		top: 4px;
		width: 12px;
		height: 12px;
		background: #3b82f6;
		border-radius: 50%;
		border: 3px solid #dbeafe;
	}

	.timeline-content {
		background: #f9fafb;
		padding: 12px 16px;
		border-radius: 6px;
	}

	.timeline-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 6px;
		flex-wrap: wrap;
		gap: 8px;
	}

	.timeline-action {
		font-weight: 500;
		color: #374151;
	}

	.timeline-role-badge {
		background: #e0e7ff;
		color: #3730a3;
		padding: 2px 8px;
		border-radius: 4px;
		font-size: 11px;
	}

	.timeline-notes {
		color: #6b7280;
		font-size: 13px;
		margin: 0 0 6px 0;
	}

	.timeline-meta {
		display: flex;
		gap: 16px;
		font-size: 12px;
		color: #9ca3af;
		flex-wrap: wrap;
	}

	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 20px;
	}

	.modal {
		background: white;
		border-radius: 12px;
		width: 100%;
		max-width: 520px;
		max-height: 90vh;
		overflow-y: auto;
	}

	.modal-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 20px 24px;
		border-bottom: 1px solid #f3f4f6;
	}

	.modal-header h3 {
		font-size: 18px;
		color: #1f2937;
		margin: 0;
	}

	.close-btn {
		background: none;
		border: none;
		font-size: 24px;
		color: #9ca3af;
		cursor: pointer;
		line-height: 1;
		padding: 4px;
	}

	.close-btn:hover {
		color: #374151;
	}

	.modal-body {
		padding: 24px;
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 12px;
		padding: 20px 24px;
		border-top: 1px solid #f3f4f6;
	}

	.form-group {
		margin-bottom: 20px;
	}

	.form-group:last-child {
		margin-bottom: 0;
	}

	.form-group label {
		display: block;
		font-size: 14px;
		font-weight: 500;
		color: #374151;
		margin-bottom: 8px;
	}

	.form-group input,
	.form-group select,
	.form-group textarea {
		width: 100%;
		padding: 10px 14px;
		border: 1px solid #d1d5db;
		border-radius: 6px;
		font-size: 14px;
		transition: all 0.2s;
	}

	.form-group input:focus,
	.form-group select:focus,
	.form-group textarea:focus {
		outline: none;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	.current-status-display {
		padding: 8px 0;
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.current-owner-hint {
		font-size: 12px;
		color: #6b7280;
	}

	.hint-star {
		display: inline-block;
		margin-left: 6px;
		padding: 1px 6px;
		background: #fee2e2;
		color: #dc2626;
		font-size: 11px;
		border-radius: 3px;
		font-weight: normal;
	}

	.form-hint {
		margin-top: 4px;
		font-size: 12px;
		color: #6b7280;
		line-height: 1.5;
	}

	.suggested-owner-card {
		display: flex;
		align-items: stretch;
		gap: 12px;
		padding: 10px 12px;
		margin-bottom: 16px;
		background: #eff6ff;
		border: 1px solid #bfdbfe;
		border-radius: 6px;
	}

	.suggested-owner-card .owner-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		font-size: 20px;
		color: #3b82f6;
		font-weight: bold;
	}

	.suggested-owner-card .owner-title {
		font-size: 11px;
		color: #6b7280;
		margin-bottom: 2px;
	}

	.suggested-owner-card .owner-name {
		font-size: 15px;
		font-weight: 600;
		color: #1e3a8a;
	}

	.suggested-owner-card .owner-role {
		font-size: 12px;
		color: #2563eb;
		margin-top: 2px;
	}

	.notice-reason {
		margin-top: 8px;
		padding: 6px 10px;
		background: #fef3c7;
		border-left: 3px solid #f59e0b;
		font-size: 13px;
		color: #92400e;
		line-height: 1.5;
	}

	.role-permission-hint {
		margin-top: 12px;
		padding: 8px 12px;
		background: #f1f5f9;
		color: #475569;
		font-size: 12px;
		border-radius: 4px;
		line-height: 1.5;
	}

	.no-permission-box {
		display: flex;
		gap: 14px;
		padding: 20px;
		margin-top: 10px;
		background: #fafafa;
		border: 1px dashed #d1d5db;
		border-radius: 8px;
		align-items: flex-start;
	}

	.no-permission-box .lock-icon {
		font-size: 28px;
		flex-shrink: 0;
	}

	.no-permission-box .lock-title {
		font-size: 14px;
		font-weight: 600;
		color: #374151;
		margin-bottom: 4px;
	}

	.no-permission-box .lock-desc {
		font-size: 13px;
		color: #6b7280;
		line-height: 1.6;
	}

	.status-actions h3 {
		font-size: 14px;
		font-weight: 600;
		color: #374151;
		margin-bottom: 12px;
		padding-bottom: 8px;
		border-bottom: 1px solid #e5e7eb;
	}

	.checkbox-group label {
		display: flex;
		align-items: center;
		gap: 8px;
		font-weight: normal;
		cursor: pointer;
	}

	.checkbox-group input {
		width: auto;
	}

	.loading {
		text-align: center;
		padding: 60px;
		color: #6b7280;
	}

	.disabled {
		opacity: 0.5;
	}

	@media (max-width: 768px) {
		.info-grid {
			grid-template-columns: 1fr;
		}

		.responsibility-chain {
			flex-direction: column;
		}

		.chain-arrow {
			transform: rotate(90deg);
		}

		.function-tabs {
			overflow-x: auto;
		}

		.tab-btn {
			white-space: nowrap;
		}
	}
</style>
