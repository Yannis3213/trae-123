<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { api, statusLabels, lineLabels, urgencyLabels, actionLabels, roleLabels } from '$lib/api/client.js';
	import { auth } from '$lib/stores/auth.js';
	
	let loading = true;
	let detail = null;
	let activeTab = 'info';
	let correctionReason = '';
	let remark = '';
	let actionLoading = false;
	
	$: id = $page.params.id;
	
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
				remark
			});
			correctionReason = '';
			remark = '';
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
										<span class="action-text">{getActionLabel(log.action)}</span>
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
								</div>
							</div>
						{/each}
					</div>
				</div>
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
</style>
