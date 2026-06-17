<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { api, statusLabels, lineLabels, urgencyLabels, actionLabels, roleLabels, evidenceTypeLabels, batchStatusLabels } from '$lib/api/client.js';
	import { auth } from '$lib/stores/auth.js';
	
	let loading = true;
	let detail = null;
	let activeTab = 'info';
	let correctionReason = '';
	let remark = '';
	let actionLoading = false;
	let actionEvidenceFiles = [];
	let actionExceptionReason = '';
	let actionHasException = false;
	let newActionEvidence = {
		file_name: '',
		file_url: '',
		evidence_type: 'other',
		description: '',
		is_exception: false,
		exception_note: ''
	};
	let evidenceFilter = '';

	$: id = $page.params.id;

	$: filteredEvidence = evidenceFilter 
		? (detail?.evidence_files || []).filter(e => e.evidence_type === evidenceFilter)
		: (detail?.evidence_files || []);

	function addActionEvidence() {
		if (!newActionEvidence.file_name.trim()) return;
		actionEvidenceFiles = [...actionEvidenceFiles, { ...newActionEvidence, file_size: 0, file_type: '' }];
		newActionEvidence = {
			file_name: '',
			file_url: '',
			evidence_type: 'other',
			description: '',
			is_exception: false,
			exception_note: ''
		};
	}

	function removeActionEvidence(idx) {
		actionEvidenceFiles = actionEvidenceFiles.filter((_, i) => i !== idx);
	}

	function resetActionForm() {
		correctionReason = '';
		remark = '';
		actionEvidenceFiles = [];
		actionExceptionReason = '';
		actionHasException = false;
		newActionEvidence = {
			file_name: '',
			file_url: '',
			evidence_type: 'other',
			description: '',
			is_exception: false,
			exception_note: ''
		};
	}
	
	async function loadDetail() {
		loading = true;
		try {
			detail = await api.getRegistration(id);
		} catch (e) {
			alert(e.message);
		} finally {
			loading = false;
		}
	}
	
	function formatDate(dateStr) {
		if (!dateStr) return '-';
		const d = new Date(dateStr);
		return d.toLocaleString('zh-CN');
	}
	
	function formatDateShort(dateStr) {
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
	
	function canDispatch() {
		return $auth.user?.role === 'audit_supervisor' 
			&& detail?.registration?.status === 'pending_dispatch';
	}
	
	function canVerifyTeam() {
		return $auth.user?.role === 'audit_supervisor' 
			&& detail?.registration?.current_line === 'verification'
			&& !detail?.registration?.team_audit_passed;
	}
	
	function canVerifySchedule() {
		return $auth.user?.role === 'audit_supervisor' 
			&& detail?.registration?.current_line === 'verification'
			&& !detail?.registration?.schedule_published;
	}
	
	function canRequestCorrection() {
		return $auth.user?.role === 'registration_clerk' 
			&& detail?.registration?.current_line !== 'archiving'
			&& detail?.registration?.status !== 'closed';
	}
	
	function canResolveCorrection() {
		return $auth.user?.role === 'audit_supervisor' 
			&& detail?.registration?.has_correction;
	}
	
	function canSubmitForReview() {
		return $auth.user?.role === 'audit_supervisor' 
			&& detail?.registration?.current_line === 'verification'
			&& detail?.registration?.team_audit_passed
			&& detail?.registration?.schedule_published
			&& !detail?.registration?.has_correction;
	}
	
	function canArchive() {
		return $auth.user?.role === 'venue_reviewer' 
			&& detail?.registration?.current_line === 'archiving'
			&& detail?.registration?.status !== 'closed';
	}
	
	async function performAction(action) {
		if (action === 'request_correction' && !correctionReason.trim()) {
			alert('请填写补正原因');
			return;
		}
		
		actionLoading = true;
		try {
			await api.updateRegistration(id, {
				action,
				correction_reason: correctionReason,
				remark,
				evidence_files: actionEvidenceFiles,
				exception_reason: actionHasException ? actionExceptionReason : '',
				has_exception: actionHasException
			});
			resetActionForm();
			await loadDetail();
		} catch (e) {
			alert(e.message);
		} finally {
			actionLoading = false;
		}
	}
	
	function goBack() {
		goto('/');
	}
	
	function getActionLabel(action) {
		return actionLabels[action] || action;
	}
	
	onMount(() => {
		loadDetail();
	});
</script>

<div class="detail-page">
	<div class="page-header">
		<button class="back-btn" on:click={goBack}>← 返回</button>
		<div>
			<h1>
				{detail?.registration?.registration_no || '加载中...'}
			</h1>
			<p class="subtitle">{detail?.registration?.event_name || ''}</p>
		</div>
		{#if detail?.registration?.status !== 'closed'}
			<span class="status-badge {getStatusClass(detail?.registration?.status)}">
				{statusLabels[detail?.registration?.status]}
			</span>
		{/if}
	</div>
	
	{#if loading}
		<div class="loading">加载中...</div>
	{:else if detail}
		<div class="detail-content">
			<div class="main-content">
				<div class="card">
					<div class="card-header">
						<h3>基本信息</h3>
						<span class="line-tag {getLineClass(detail.registration.current_line)}">
							{lineLabels[detail.registration.current_line]}
						</span>
					</div>
					<div class="info-grid">
						<div class="info-item">
							<label>报名单号</label>
							<span class="reg-no">{detail.registration.registration_no}</span>
						</div>
						<div class="info-item">
							<label>赛事名称</label>
							<span>{detail.registration.event_name}</span>
						</div>
						<div class="info-item">
							<label>队伍名称</label>
							<span>{detail.registration.team_name}</span>
						</div>
						<div class="info-item">
							<label>联系人</label>
							<span>{detail.registration.contact_person || '-'}</span>
						</div>
						<div class="info-item">
							<label>联系电话</label>
							<span>{detail.registration.contact_phone || '-'}</span>
						</div>
						<div class="info-item">
							<label>比赛场馆</label>
							<span>{detail.registration.venue || '-'}</span>
						</div>
						<div class="info-item">
							<label>比赛日期</label>
							<span>{formatDateShort(detail.registration.event_date)}</span>
						</div>
						<div class="info-item">
							<label>截止日期</label>
							<span class="urgency-text {getUrgencyClass(detail.urgency_group)}">
								{formatDateShort(detail.registration.due_date)}
								({urgencyLabels[detail.urgency_group]})
							</span>
						</div>
						<div class="info-item">
							<label>创建人</label>
							<span>{detail.registration.created_by_name || '-'}</span>
						</div>
						<div class="info-item">
							<label>当前处理人</label>
							<span>{detail.registration.current_handler_name || '-'}</span>
						</div>
						<div class="info-item full-width">
							<label>备注</label>
							<span>{detail.registration.remark || '-'}</span>
						</div>
						{#if detail.registration.has_exception}
							<div class="info-item full-width">
								<label>异常原因</label>
								<span class="exception-reason-text">⚠️ {detail.registration.exception_reason || '-'}</span>
							</div>
						{/if}
						{#if detail.registration.batch_processed}
							<div class="info-item">
								<label>批量操作标记</label>
								<span class="batch-tag">已批量处理</span>
							</div>
						{/if}
						<div class="info-item">
							<label>证据材料数</label>
							<span>📎 {detail.registration.evidence_count || 0} 份</span>
						</div>
					</div>
				</div>
				
				<div class="card">
					<div class="card-header">
						<h3>核验状态</h3>
					</div>
					<div class="verification-status">
						<div class="ver-item {detail.registration.team_audit_passed ? 'passed' : 'pending'}">
							<div class="ver-icon">
								{detail.registration.team_audit_passed ? '✓' : '○'}
							</div>
							<div class="ver-content">
								<div class="ver-title">队伍审核</div>
								<div class="ver-desc">
									{detail.registration.team_audit_passed ? '已通过' : '待审核'}
								</div>
							</div>
						</div>
						<div class="ver-item {detail.registration.schedule_published ? 'passed' : 'pending'}">
							<div class="ver-icon">
								{detail.registration.schedule_published ? '✓' : '○'}
							</div>
							<div class="ver-content">
								<div class="ver-title">赛程发布</div>
								<div class="ver-desc">
									{detail.registration.schedule_published ? '已发布' : '未发布'}
								</div>
							</div>
						</div>
						<div class="ver-item {detail.registration.has_correction ? 'correction' : 'normal'}">
							<div class="ver-icon">
								{detail.registration.has_correction ? '!' : '✓'}
							</div>
							<div class="ver-content">
								<div class="ver-title">补正状态</div>
								<div class="ver-desc">
									{detail.registration.has_correction ? '补正中' : '无补正'}
								</div>
								{#if detail.registration.has_correction && detail.registration.correction_reason}
									<div class="correction-reason">
										原因：{detail.registration.correction_reason}
									</div>
								{/if}
							</div>
						</div>
					</div>
				</div>
				
				<div class="card">
					<div class="card-header">
						<h3>证据材料</h3>
						<div class="evidence-filter">
							<button 
								class="ev-filter-btn {evidenceFilter === '' ? 'active' : ''}"
								on:click={() => evidenceFilter = ''}
							>
								全部 ({detail.evidence_files?.length || 0})
							</button>
							{#each Object.entries(evidenceTypeLabels) as [key, label]}
								<button 
									class="ev-filter-btn {evidenceFilter === key ? 'active' : ''}"
									on:click={() => evidenceFilter = key}
								>
									{label} ({(detail.evidence_files || []).filter(e => e.evidence_type === key).length})
								</button>
							{/each}
						</div>
					</div>
					<div class="evidence-files-list">
						{#if filteredEvidence.length === 0}
							<div class="empty-hint">暂无证据材料</div>
						{:else}
							{#each filteredEvidence as ev}
								<div class="evidence-file-card {ev.is_exception ? 'has-exception' : ''}">
									<div class="ev-file-icon">📎</div>
									<div class="ev-file-info">
										<div class="ev-file-name">
											{ev.file_name}
											{#if ev.is_exception}
												<span class="ev-exception-tag">异常</span>
											{/if}
										</div>
										<div class="ev-file-meta">
											<span class="ev-type-tag">{evidenceTypeLabels[ev.evidence_type] || ev.evidence_type}</span>
											<span class="ev-upload-time">{formatDate(ev.created_at)}</span>
											<span class="ev-uploader">{ev.uploader_name || '-'}</span>
										</div>
										{#if ev.description}
											<div class="ev-file-desc">{ev.description}</div>
										{/if}
										{#if ev.is_exception && ev.exception_note}
											<div class="ev-exception-note">异常说明：{ev.exception_note}</div>
										{/if}
									</div>
								</div>
							{/each}
						{/if}
					</div>
				</div>
				
				{#if detail.corrections && detail.corrections.length > 0}
					<div class="card">
						<div class="card-header">
							<h3>补正记录</h3>
						</div>
						<div class="correction-list">
							{#each detail.corrections as corr}
								<div class="correction-item {corr.is_resolved ? 'resolved' : 'active'}">
									<div class="correction-header">
										<span class="correction-status">
											{corr.is_resolved ? '已解决' : '待处理'}
										</span>
										<span class="correction-time">{formatDate(corr.created_at)}</span>
									</div>
									<div class="correction-reason">
										<strong>补正原因：</strong>{corr.reason}
									</div>
									<div class="correction-initiator">
										发起人：{corr.initiator_name}
									</div>
									{#if corr.evidence_files && corr.evidence_files.length > 0}
										<div class="correction-evidence">
											<strong>补正证据：</strong>
											{#each corr.evidence_files as ef}
												<span class="mini-ev-tag">{ef.file_name || ef.name}</span>
											{/each}
										</div>
									{/if}
									{#if corr.exception_reason}
										<div class="correction-exception">
											<strong>异常：</strong>{corr.exception_reason}
										</div>
									{/if}
									{#if corr.is_resolved}
										<div class="correction-resolution">
											<strong>解决说明：</strong>{corr.resolution_note || '-'}
											<div class="resolved-time">
												解决时间：{formatDate(corr.resolved_at)}
											</div>
										</div>
									{/if}
								</div>
							{/each}
						</div>
					</div>
				{/if}
				
				<div class="card">
					<div class="card-header">
						<h3>审计轨迹</h3>
					</div>
					<div class="audit-timeline">
						{#each detail.audit_logs as log}
									<div class="timeline-item">
										<div class="timeline-dot"></div>
										<div class="timeline-content">
											<div class="timeline-header">
												<span class="action-text">
													{getActionLabel(log.action)}
													{#if log.batch_operation_id}
														<span class="batch-mini-tag">批量</span>
													{/if}
												</span>
												<span class="time-text">{formatDate(log.created_at)}</span>
											</div>
											<div class="timeline-detail">
												操作人：{log.operator_name} ({roleLabels[log.operator_role] || log.operator_role})
											</div>
											{#if log.from_status && log.to_status && log.from_status !== log.to_status}
												<div class="timeline-detail">
													状态：{statusLabels[log.from_status]} → {statusLabels[log.to_status]}
												</div>
											{/if}
											{#if log.from_line && log.to_line && log.from_line !== log.to_line}
												<div class="timeline-detail">
													业务线：{lineLabels[log.from_line]} → {lineLabels[log.to_line]}
												</div>
											{/if}
											{#if log.remark}
												<div class="timeline-remark">
													备注：{log.remark}
												</div>
											{/if}
											{#if log.evidence_files && log.evidence_files.length > 0}
												<div class="timeline-evidence">
													📎 证据：
													{#each log.evidence_files as ef}
														<span class="mini-ev-tag">{ef.file_name || ef.name}</span>
													{/each}
												</div>
											{/if}
											{#if log.exception_reason}
												<div class="timeline-exception">
													⚠️ 异常：{log.exception_reason}
												</div>
											{/if}
										</div>
									</div>
								{/each}
					</div>
				</div>
				
				{#if detail.batch_results && detail.batch_results.length > 0}
					<div class="card">
						<div class="card-header">
							<h3>批量办理结果</h3>
						</div>
						<div class="batch-results-list">
							{#each detail.batch_results as br}
								<div class="batch-result-item">
									<div class="br-header">
										<span class="br-operation">{br.batch_operation_no || '批量操作'}</span>
										<span class="br-status {br.status}">{batchStatusLabels[br.status] || br.status}</span>
									</div>
									<div class="br-detail">操作：{actionLabels[br.action] || br.action}</div>
									<div class="br-detail">办理时间：{formatDate(br.created_at)}</div>
									<div class="br-detail">处理人：{br.operator_name} ({roleLabels[br.operator_role] || br.operator_role})</div>
									<div class="br-detail">进度：成功 {br.success_count} / 共 {br.total_count} 条</div>
									{#if br.remark}
										<div class="br-detail">备注：{br.remark}</div>
									{/if}
									{#if br.batch_evidence && br.batch_evidence.length > 0}
										<div class="br-evidence">
											📎 批量证据：
											{#each br.batch_evidence as ef}
												<span class="mini-ev-tag">{ef.file_name || ef.name}</span>
											{/each}
										</div>
									{/if}
									{#if br.evidence_files && br.evidence_files.length > 0}
										<div class="br-evidence">
											📎 本条证据：
											{#each br.evidence_files as ef}
												<span class="mini-ev-tag">{ef.file_name || ef.name}</span>
											{/each}
										</div>
									{/if}
									{#if br.exception_reason}
										<div class="br-exception">
											⚠️ 批量异常：{br.exception_reason}
										</div>
									{/if}
									{#if br.success === false && br.error_message}
										<div class="br-error">❌ 失败原因：{br.error_message}</div>
									{/if}
									{#if br.success === true}
										<div class="br-success">✅ 办理成功</div>
									{/if}
								</div>
							{/each}
						</div>
					</div>
				{/if}
			</div>
			
			<div class="side-panel">
				<div class="card action-card">
					<div class="card-header">
						<h3>可用操作</h3>
					</div>
					<div class="action-list">
						{#if detail.registration.status === 'closed'}
							<div class="no-actions">
								<p>该报名单已归档关闭</p>
							</div>
						{:else}
							<div class="action-common-form">
								<h4>操作信息</h4>
								<div class="form-group">
									<label>备注</label>
									<textarea bind:value={remark} rows="2" placeholder="选填，操作备注说明"></textarea>
								</div>
								
								<div class="section-subtitle">
									<span>证据材料</span>
								</div>
								<div class="action-evidence-list">
									{#if actionEvidenceFiles.length === 0}
										<div class="empty-hint-sm">未添加证据</div>
									{:else}
										{#each actionEvidenceFiles as aev, aidx}
											<div class="action-ev-item">
												<span class="aev-type">{evidenceTypeLabels[aev.evidence_type]}</span>
												<span class="aev-name">{aev.file_name}</span>
												{#if aev.is_exception}<span class="aev-exc">异常</span>{/if}
												<button class="remove-btn-sm" on:click={() => removeActionEvidence(aidx)}>×</button>
											</div>
										{/each}
									{/if}
								</div>
								<div class="add-ev-compact">
									<div class="form-row-sm">
										<input type="text" bind:value={newActionEvidence.file_name} placeholder="文件名" />
										<select bind:value={newActionEvidence.evidence_type}>
											{#each Object.entries(evidenceTypeLabels) as [key, label]}
												<option value={key}>{label}</option>
											{/each}
										</select>
									</div>
									<div class="form-row-sm">
										<input type="text" bind:value={newActionEvidence.description} placeholder="描述（选填）" />
										<label class="chk-sm">
											<input type="checkbox" bind:checked={newActionEvidence.is_exception} />
											异常
										</label>
									</div>
									<button class="btn-xs" on:click={addActionEvidence}>+ 添加证据</button>
								</div>

								<div class="section-subtitle">
									<label class="chk-sm">
										<input type="checkbox" bind:checked={actionHasException} />
										登记异常
									</label>
								</div>
								{#if actionHasException}
									<div class="form-group">
										<textarea bind:value={actionExceptionReason} rows="2" placeholder="异常原因..."></textarea>
									</div>
								{/if}
							</div>

							{#if canDispatch()}
								<button class="action-btn primary" disabled={actionLoading} on:click={() => performAction('dispatch')}>
									派发报名单
								</button>
							{/if}
							
							{#if canVerifyTeam()}
								<button class="action-btn success" disabled={actionLoading} on:click={() => performAction('verify_team')}>
									队伍审核通过
								</button>
							{/if}
							
							{#if canVerifySchedule()}
								<button class="action-btn success" disabled={actionLoading} on:click={() => performAction('verify_schedule')}>
									发布赛程
								</button>
							{/if}
							
							{#if canResolveCorrection()}
								<button class="action-btn warning" disabled={actionLoading} on:click={() => performAction('resolve_correction')}>
									处理补正
								</button>
							{/if}
							
							{#if canSubmitForReview()}
								<button class="action-btn info" disabled={actionLoading} on:click={() => performAction('submit_for_review')}>
									提交复核归档
								</button>
							{/if}
							
							{#if canArchive()}
								<button class="action-btn success" disabled={actionLoading} on:click={() => performAction('archive')}>
									归档关闭
								</button>
							{/if}
							
							{#if canRequestCorrection()}
								<div class="correction-form">
									<h4>发起补正</h4>
									<p class="hint">队伍审核、赛程发布信息不齐时，发起补正</p>
									<textarea 
										bind:value={correctionReason} 
										placeholder="请填写补正原因..."
										rows="3"
									></textarea>
									<button 
										class="action-btn danger" 
										disabled={actionLoading || !correctionReason.trim()}
										on:click={() => performAction('request_correction')}
									>
										发起补正
									</button>
								</div>
							{/if}
							
							{#if !canDispatch() && !canVerifyTeam() && !canVerifySchedule() && !canResolveCorrection() && !canSubmitForReview() && !canArchive() && !canRequestCorrection()}
								<div class="no-actions">
									<p>您当前没有可执行的操作</p>
									<p class="hint">请切换其他角色账号查看更多操作</p>
								</div>
							{/if}
						{/if}
					</div>
				</div>
				
				<div class="card stats-card">
					<div class="card-header">
						<h3>流程进度</h3>
					</div>
					<div class="progress-steps">
						<div class="step {detail.registration.current_line === 'registration' || detail.registration.current_line === 'verification' || detail.registration.current_line === 'archiving' ? 'done' : ''} {detail.registration.current_line === 'registration' ? 'current' : ''}">
							<div class="step-icon">1</div>
							<div class="step-info">
								<div class="step-title">赛事报名单登记</div>
								<div class="step-desc">场馆前台建单</div>
							</div>
						</div>
						<div class="step-line"></div>
						<div class="step {detail.registration.current_line === 'verification' || detail.registration.current_line === 'archiving' ? 'done' : ''} {detail.registration.current_line === 'verification' ? 'current' : ''}">
							<div class="step-icon">2</div>
							<div class="step-info">
								<div class="step-title">过程核验</div>
								<div class="step-desc">运营主管推进</div>
							</div>
						</div>
						<div class="step-line"></div>
						<div class="step {detail.registration.current_line === 'archiving' ? 'done' : ''} {detail.registration.current_line === 'archiving' ? 'current' : ''}">
							<div class="step-icon">3</div>
							<div class="step-info">
								<div class="step-title">复核归档</div>
								<div class="step-desc">场馆经理复核</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.detail-page {
		padding: 24px;
	}
	
	.page-header {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-bottom: 24px;
	}
	
	.back-btn {
		background: none;
		border: none;
		color: #667eea;
		cursor: pointer;
		font-size: 14px;
		padding: 8px 12px;
		border-radius: 6px;
	}
	
	.back-btn:hover {
		background: #f0f4ff;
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
	
	.status-badge {
		padding: 6px 14px;
		border-radius: 20px;
		font-size: 13px;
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
	
	.detail-content {
		display: grid;
		grid-template-columns: 1fr 320px;
		gap: 24px;
	}
	
	.main-content {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	
	.side-panel {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	
	.card {
		background: white;
		border-radius: 12px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.1);
		overflow: hidden;
	}
	
	.card-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 16px 20px;
		border-bottom: 1px solid #e2e8f0;
	}
	
	.card-header h3 {
		margin: 0;
		font-size: 16px;
		color: #1a202c;
	}
	
	.line-tag {
		padding: 4px 12px;
		border-radius: 20px;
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
	
	.info-grid {
		padding: 20px;
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 16px;
	}
	
	.info-item {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	
	.info-item.full-width {
		grid-column: 1 / -1;
	}
	
	.info-item label {
		font-size: 12px;
		color: #a0aec0;
	}
	
	.info-item span {
		font-size: 14px;
		color: #2d3748;
	}
	
	.reg-no {
		font-family: monospace;
		font-weight: 500;
	}
	
	.urgency-text.urgency-normal {
		color: #16a34a;
	}
	
	.urgency-text.urgency-approaching {
		color: #d97706;
	}
	
	.urgency-text.urgency-overdue {
		color: #dc2626;
		font-weight: 500;
	}
	
	.verification-status {
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	
	.ver-item {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 12px;
		border-radius: 8px;
		background: #f7fafc;
	}
	
	.ver-item.passed {
		background: #f0fdf4;
	}
	
	.ver-item.pending {
		background: #fffbeb;
	}
	
	.ver-item.correction {
		background: #fef2f2;
	}
	
	.ver-icon {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 600;
		font-size: 14px;
		flex-shrink: 0;
	}
	
	.ver-item.passed .ver-icon {
		background: #10b981;
		color: white;
	}
	
	.ver-item.pending .ver-icon {
		background: #f59e0b;
		color: white;
	}
	
	.ver-item.correction .ver-icon {
		background: #ef4444;
		color: white;
	}
	
	.ver-item.normal .ver-icon {
		background: #10b981;
		color: white;
	}
	
	.ver-content {
		flex: 1;
	}
	
	.ver-title {
		font-size: 14px;
		font-weight: 500;
		color: #2d3748;
	}
	
	.ver-desc {
		font-size: 12px;
		color: #718096;
		margin-top: 2px;
	}
	
	.correction-reason {
		margin-top: 6px;
		font-size: 12px;
		color: #dc2626;
		background: white;
		padding: 6px 8px;
		border-radius: 4px;
	}
	
	.correction-list {
		padding: 16px 20px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	
	.correction-item {
		padding: 12px;
		border-radius: 8px;
		border-left: 3px solid #ef4444;
		background: #fef2f2;
	}
	
	.correction-item.resolved {
		border-left-color: #10b981;
		background: #f0fdf4;
	}
	
	.correction-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 6px;
	}
	
	.correction-status {
		font-size: 12px;
		font-weight: 500;
		color: #dc2626;
	}
	
	.correction-item.resolved .correction-status {
		color: #059669;
	}
	
	.correction-time {
		font-size: 11px;
		color: #a0aec0;
	}
	
	.correction-initiator {
		font-size: 12px;
		color: #718096;
		margin-top: 4px;
	}
	
	.correction-resolution {
		margin-top: 8px;
		padding-top: 8px;
		border-top: 1px dashed #bbf7d0;
		font-size: 12px;
		color: #059669;
	}
	
	.resolved-time {
		margin-top: 4px;
		color: #718096;
		font-size: 11px;
	}
	
	.audit-timeline {
		padding: 20px;
	}
	
	.timeline-item {
		display: flex;
		gap: 12px;
		padding-bottom: 20px;
		position: relative;
	}
	
	.timeline-item:last-child {
		padding-bottom: 0;
	}
	
	.timeline-item:not(:last-child)::after {
		content: '';
		position: absolute;
		left: 7px;
		top: 20px;
		bottom: 0;
		width: 2px;
		background: #e2e8f0;
	}
	
	.timeline-dot {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: #667eea;
		flex-shrink: 0;
		margin-top: 2px;
	}
	
	.timeline-content {
		flex: 1;
	}
	
	.timeline-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	
	.action-text {
		font-size: 14px;
		font-weight: 500;
		color: #2d3748;
	}
	
	.time-text {
		font-size: 12px;
		color: #a0aec0;
	}
	
	.timeline-detail {
		font-size: 12px;
		color: #718096;
		margin-top: 4px;
	}
	
	.timeline-remark {
		font-size: 12px;
		color: #4a5568;
		margin-top: 6px;
		padding: 6px 8px;
		background: #f7fafc;
		border-radius: 4px;
	}
	
	.action-list {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	
	.action-btn {
		width: 100%;
		padding: 10px 16px;
		border: none;
		border-radius: 8px;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
		transition: opacity 0.2s;
	}
	
	.action-btn:hover:not(:disabled) {
		opacity: 0.9;
	}
	
	.action-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	
	.action-btn.primary {
		background: #3b82f6;
		color: white;
	}
	
	.action-btn.success {
		background: #10b981;
		color: white;
	}
	
	.action-btn.warning {
		background: #f59e0b;
		color: white;
	}
	
	.action-btn.danger {
		background: #ef4444;
		color: white;
	}
	
	.action-btn.info {
		background: #8b5cf6;
		color: white;
	}
	
	.correction-form {
		margin-top: 8px;
		padding-top: 12px;
		border-top: 1px solid #e2e8f0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	
	.correction-form h4 {
		margin: 0;
		font-size: 14px;
		color: #2d3748;
	}
	
	.correction-form .hint {
		margin: 0;
		font-size: 12px;
		color: #a0aec0;
	}
	
	.correction-form textarea {
		width: 100%;
		padding: 8px 10px;
		border: 1px solid #e2e8f0;
		border-radius: 6px;
		font-size: 13px;
		font-family: inherit;
		resize: vertical;
		box-sizing: border-box;
	}
	
	.no-actions {
		text-align: center;
		padding: 20px 0;
		color: #a0aec0;
	}
	
	.no-actions p {
		margin: 4px 0;
		font-size: 13px;
	}
	
	.no-actions .hint {
		font-size: 12px;
		color: #cbd5e0;
	}
	
	.stats-card .progress-steps {
		padding: 20px 16px;
	}
	
	.progress-steps {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	
	.step {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px;
		border-radius: 8px;
		background: #f7fafc;
	}
	
	.step.done {
		background: #f0fdf4;
	}
	
	.step.current {
		background: #dbeafe;
		border: 1px solid #3b82f6;
	}
	
	.step-icon {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: #cbd5e0;
		color: white;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 13px;
		font-weight: 600;
		flex-shrink: 0;
	}
	
	.step.done .step-icon {
		background: #10b981;
	}
	
	.step.current .step-icon {
		background: #3b82f6;
	}
	
	.step-info {
		flex: 1;
	}
	
	.step-title {
		font-size: 13px;
		font-weight: 500;
		color: #2d3748;
	}
	
	.step-desc {
		font-size: 11px;
		color: #a0aec0;
		margin-top: 2px;
	}
	
	.step-line {
		height: 16px;
		width: 2px;
		background: #e2e8f0;
		margin-left: 23px;
	}
	
	.step.done + .step-line {
		background: #10b981;
	}
	
	.loading {
		text-align: center;
		padding: 60px;
		color: #a0aec0;
	}

	.exception-reason-text {
		color: #dc2626;
		font-weight: 500;
	}

	.batch-tag {
		display: inline-block;
		padding: 3px 10px;
		background: #ede9fe;
		color: #7c3aed;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 500;
	}

	.evidence-filter {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.ev-filter-btn {
		padding: 4px 12px;
		border: 1px solid #e2e8f0;
		background: white;
		border-radius: 14px;
		font-size: 12px;
		cursor: pointer;
		color: #718096;
	}

	.ev-filter-btn.active {
		background: #667eea;
		color: white;
		border-color: #667eea;
	}

	.evidence-files-list {
		padding: 16px 20px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.empty-hint {
		padding: 16px;
		text-align: center;
		color: #a0aec0;
		font-size: 13px;
		background: #f7fafc;
		border-radius: 6px;
	}

	.evidence-file-card {
		display: flex;
		gap: 12px;
		padding: 12px;
		background: #f7fafc;
		border-radius: 8px;
		border-left: 3px solid #667eea;
	}

	.evidence-file-card.has-exception {
		border-left-color: #ef4444;
		background: #fef2f2;
	}

	.ev-file-icon {
		font-size: 22px;
		flex-shrink: 0;
	}

	.ev-file-info {
		flex: 1;
		min-width: 0;
	}

	.ev-file-name {
		font-size: 14px;
		font-weight: 500;
		color: #2d3748;
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.ev-exception-tag {
		background: #fee2e2;
		color: #dc2626;
		font-size: 11px;
		padding: 2px 6px;
		border-radius: 4px;
		font-weight: 500;
	}

	.ev-file-meta {
		display: flex;
		gap: 10px;
		margin-top: 4px;
		font-size: 12px;
		color: #a0aec0;
		flex-wrap: wrap;
	}

	.ev-type-tag {
		background: #e0e7ff;
		color: #4f46e5;
		padding: 1px 8px;
		border-radius: 4px;
		font-weight: 500;
	}

	.ev-file-desc {
		font-size: 13px;
		color: #4a5568;
		margin-top: 6px;
	}

	.ev-exception-note {
		font-size: 12px;
		color: #dc2626;
		margin-top: 4px;
		padding: 4px 8px;
		background: #fee2e2;
		border-radius: 4px;
	}

	.mini-ev-tag {
		display: inline-block;
		padding: 1px 6px;
		background: #e0e7ff;
		color: #4f46e5;
		border-radius: 4px;
		font-size: 11px;
		margin: 0 2px;
	}

	.correction-evidence,
	.correction-exception {
		margin-top: 6px;
		font-size: 12px;
		color: #4a5568;
	}

	.correction-exception {
		color: #dc2626;
	}

	.batch-mini-tag {
		display: inline-block;
		padding: 1px 6px;
		background: #ede9fe;
		color: #7c3aed;
		border-radius: 4px;
		font-size: 10px;
		font-weight: 500;
		margin-left: 4px;
		vertical-align: middle;
	}

	.timeline-evidence,
	.timeline-exception {
		margin-top: 6px;
		font-size: 12px;
	}

	.timeline-evidence {
		color: #4f46e5;
	}

	.timeline-exception {
		color: #dc2626;
		padding: 4px 8px;
		background: #fef2f2;
		border-radius: 4px;
	}

	.batch-results-list {
		padding: 16px 20px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.batch-result-item {
		padding: 12px;
		background: #f7fafc;
		border-radius: 8px;
		border-left: 3px solid #667eea;
	}

	.br-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 6px;
	}

	.br-operation {
		font-weight: 500;
		color: #2d3748;
		font-size: 14px;
	}

	.br-status {
		padding: 2px 10px;
		border-radius: 10px;
		font-size: 12px;
		font-weight: 500;
	}

	.br-status.success {
		background: #d1fae5;
		color: #059669;
	}

	.br-status.failed {
		background: #fee2e2;
		color: #dc2626;
	}

	.br-status.pending,
	.br-status.processing {
		background: #fef3c7;
		color: #d97706;
	}

	.br-status.skipped {
		background: #e2e8f0;
		color: #718096;
	}

	.br-detail {
		font-size: 12px;
		color: #718096;
		margin-top: 2px;
	}

	.br-error {
		font-size: 12px;
		color: #dc2626;
		margin-top: 4px;
		padding: 4px 8px;
		background: #fef2f2;
		border-radius: 4px;
	}

	.br-evidence {
		font-size: 12px;
		color: #374151;
		margin-top: 4px;
	}

	.br-exception {
		font-size: 12px;
		color: #d97706;
		margin-top: 4px;
		padding: 4px 8px;
		background: #fffbeb;
		border-radius: 4px;
	}

	.br-success {
		font-size: 12px;
		color: #059669;
		margin-top: 4px;
		padding: 4px 8px;
		background: #ecfdf5;
		border-radius: 4px;
	}

	.action-common-form {
		padding: 12px;
		background: #f7fafc;
		border-radius: 8px;
		margin-bottom: 12px;
	}

	.action-common-form h4 {
		margin: 0 0 10px;
		font-size: 13px;
		color: #2d3748;
		font-weight: 600;
	}

	.action-common-form .form-group {
		margin-bottom: 10px;
	}

	.action-common-form .form-group label {
		font-size: 12px;
	}

	.action-common-form .form-group textarea,
	.action-common-form .form-group input,
	.action-common-form .form-group select {
		padding: 8px 10px;
		font-size: 13px;
	}

	.section-subtitle {
		font-size: 12px;
		font-weight: 600;
		color: #4a5568;
		margin: 10px 0 6px;
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.action-evidence-list {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-bottom: 6px;
	}

	.empty-hint-sm {
		padding: 6px;
		text-align: center;
		color: #a0aec0;
		font-size: 12px;
		background: white;
		border-radius: 4px;
	}

	.action-ev-item {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 8px;
		background: white;
		border-radius: 4px;
		font-size: 12px;
	}

	.aev-type {
		background: #e0e7ff;
		color: #4f46e5;
		padding: 1px 6px;
		border-radius: 4px;
		font-size: 10px;
		font-weight: 500;
		flex-shrink: 0;
	}

	.aev-name {
		flex: 1;
		color: #2d3748;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.aev-exc {
		background: #fee2e2;
		color: #dc2626;
		padding: 1px 6px;
		border-radius: 4px;
		font-size: 10px;
		font-weight: 500;
	}

	.remove-btn-sm {
		background: none;
		border: none;
		color: #a0aec0;
		cursor: pointer;
		font-size: 16px;
		line-height: 1;
		padding: 0 2px;
	}

	.remove-btn-sm:hover {
		color: #ef4444;
	}

	.add-ev-compact {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.form-row-sm {
		display: flex;
		gap: 4px;
	}

	.form-row-sm input,
	.form-row-sm select {
		flex: 1;
		padding: 6px 8px;
		border: 1px solid #e2e8f0;
		border-radius: 4px;
		font-size: 12px;
		background: white;
		font-family: inherit;
	}

	.chk-sm {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 12px;
		color: #4a5568;
		cursor: pointer;
		font-weight: 500;
	}

	.chk-sm input[type="checkbox"] {
		width: 14px;
		height: 14px;
	}

	.btn-xs {
		align-self: flex-start;
		padding: 4px 10px;
		background: #3b82f6;
		color: white;
		border: none;
		border-radius: 4px;
		font-size: 12px;
		cursor: pointer;
	}

	.btn-xs:hover {
		opacity: 0.9;
	}
</style>
