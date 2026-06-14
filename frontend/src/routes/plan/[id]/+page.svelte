<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import api from '$lib/api';
	import Toast from '$lib/components/Toast.svelte';
	import { currentUser, moduleConfig } from '$lib/store';
	import type { MediaPlan, ProcessingRecord, AuditNote, Attachment, ExceptionRecord } from '$lib/types';
	import { STATUS_MAP, STATUS_COLORS, ROLE_MAP, EXCEPTION_TYPE_MAP } from '$lib/types';

	$: cfg = $moduleConfig;
	$: user = $currentUser;
	$: planId = $page.params.id;

	let loading = true;
	let processing = false;
	let plan: MediaPlan | null = null;
	let processing_records: ProcessingRecord[] = [];
	let attachments: Attachment[] = [];
	let exceptions: ExceptionRecord[] = [];
	let audit_notes: AuditNote[] = [];
	let activeTab = 'info';

	let processAction = '';
	let correctionReason = '';
	let rejectOpinion = '';
	let evidenceDescs: string[] = [''];
	let processRemark = '';

	let toastType: 'success' | 'error' | 'info' | 'warning' = 'info';
	let toastMsg = '';
	let toastDet = '';

	$: isCurrentHandler = plan && plan.current_handler === user.id && plan.current_handler_role === user.role;
	$: planStatus = plan ? (STATUS_MAP[plan.status] || plan.status) : '-';
	$: statusColor = plan ? (STATUS_COLORS[plan.status] || '#999') : '#999';

	$: handlerBlockReason: string | null = (() => {
		if (!plan) return null;
		const r = user.role;
		const mine = isCurrentHandler;
		if (!mine) return null;
		if (r === 'auditor' && plan.reviewer_id) {
			return '该计划单已流转至「复核负责人」环节，审核主管无权再次操作';
		}
		if (r === 'reviewer' && !plan.auditor_id) {
			return '该计划单尚未经「审核主管」核验通过，不得直接复核归档';
		}
		return null;
	})();

	$: availableActions: Array<{ key: string; label: string; variant: string; needsReject?: boolean; needsCorrect?: boolean }> = (() => {
		if (!plan) return [];
		const s = plan.status;
		const r = user.role;
		const mine = isCurrentHandler;
		const list: typeof availableActions = [];
		if (!mine) return list;
		if (handlerBlockReason) return list;

		if (r === 'registrant') {
			if (s === 'draft') list.push({ key: 'submit', label: '提交核验', variant: 'primary' });
			if (s === 'pending_correction') list.push({ key: 'correct', label: '补正后重新提交', variant: 'primary', needsCorrect: true });
		}
		if (r === 'auditor' && s === 'under_review' && !plan.reviewer_id) {
			list.push({ key: 'audit', label: '核验通过 → 进入复核', variant: 'success' });
			list.push({ key: 'reject_to_correct', label: '退回补正', variant: 'danger', needsReject: true });
		}
		if (r === 'reviewer' && s === 'under_review' && plan.auditor_id) {
			list.push({ key: 'review', label: '复核通过 → 办结归档', variant: 'success' });
			list.push({ key: 'reject_to_audit', label: '退回核验', variant: 'danger', needsReject: true });
		}
		return list;
	})();

	$: needsReject = availableActions.find((a) => a.key === processAction)?.needsReject;
	$: needsCorrect = availableActions.find((a) => a.key === processAction)?.needsCorrect;

	onMount(() => {
		if (planId) load();
		$effect(() => {
			if ($page.params.id && $page.params.id !== plan?.id) load();
		});
	});

	async function load() {
		loading = true;
		const res = await api.getMediaPlan(planId);
		if (res.success && res.data) {
			const d = res.data as any;
			plan = d.plan;
			attachments = d.attachments || [];
			processing_records = d.processing_records || [];
			exceptions = d.exceptions || [];
			audit_notes = d.audit_notes || [];
		} else {
			toastType = 'error'; toastMsg = '加载失败'; toastDet = res.message;
		}
		loading = false;
	}

	function addEvidence() { evidenceDescs = [...evidenceDescs, '']; }
	function removeEvidence(i: number) { evidenceDescs = evidenceDescs.filter((_, j) => j !== i); }

	async function doProcess() {
		if (!plan || !processAction || processing) return;
		const hasReject = needsReject ? rejectOpinion.trim() : true;
		const hasCorrect = needsCorrect ? correctionReason.trim() : true;
		const hasEv = evidenceDescs.some((e) => e.trim());

		if (needsReject && !hasReject) {
			toastType = 'warning'; toastMsg = '请填写退回意见'; return;
		}
		if (needsCorrect && !hasCorrect) {
			toastType = 'warning'; toastMsg = '请填写补正说明'; return;
		}
		if (plan.evidence_required && !hasEv) {
			toastType = 'warning'; toastMsg = '请至少填写一条证据说明（必填证据）'; return;
		}

		processing = true;
		const ev = evidenceDescs.filter((e) => e.trim());
		const res = await api.processMediaPlan(plan.id, {
			action: processAction,
			operator_id: user.id,
			operator_name: user.name,
			operator_role: user.role,
			version: plan.version,
			correction_reason: correctionReason || null,
			reject_opinion: rejectOpinion || null,
			evidence_ids: null,
			evidence_descriptions: ev.length ? ev : null,
			remark: processRemark || null
		});
		processing = false;

		if (res.success) {
			toastType = 'success';
			toastMsg = '办理成功';
			toastDet = res.message;
			processAction = ''; correctionReason = ''; rejectOpinion = '';
			evidenceDescs = ['']; processRemark = '';
			await load();
		} else {
			toastType = 'error';
			toastMsg = '办理失败';
			toastDet = res.message + (res.error_type ? `（${EXCEPTION_TYPE_MAP[res.error_type] || res.error_type}）` : '');
		}
	}

	function onBack() {
		switch (user.role) {
			case 'registrant': goto('/registration'); break;
			case 'auditor': goto('/audit'); break;
			case 'reviewer': goto('/review'); break;
			default: goto('/');
		}
	}

	export function formatBudget(n: number): string {
		if (n === null || n === undefined || isNaN(n)) return '-';
		return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
	}
	export function formatTime(iso: string): string {
		if (!iso) return '-';
		try {
			const d = new Date(iso);
			const pad = (x: number) => String(x).padStart(2, '0');
			return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
		} catch { return iso; }
	}
	function getNoteType(t: string): string {
		switch (t) {
			case 'create': return '创建';
			case 'import': return '导入';
			case 'batch_import': return '批量导入';
			case 'process': return '办理';
			case 'batch_process': return '批量处理';
			case 'system': return '系统';
			default: return t || '备注';
		}
	}
</script>

<svelte:head><title>计划单详情 · 媒介计划单管理系统</title></svelte:head>

<Toast type={toastType} message={toastMsg} detail={toastDet} onClose={() => { toastMsg = ''; }} />

<div class="detail-page">
	<div class="top-bar">
		<button class="back" on:click={onBack}>← 返回列表</button>
		{#if plan}
			<div class="plan-head">
				<div>
					<span class="plan-no">{plan.plan_no}</span>
					<span class="status-tag" style="background:{statusColor}22; color:{statusColor}; border:1px solid {statusColor}44;">
						{planStatus} · v{plan.version}
					</span>
				</div>
				<div class="plan-sub">
					{plan.client_name} / {plan.brand_name} · {plan.campaign_name}
				</div>
			</div>
		{/if}
		<div class="user-indicator">
			当前：<b>{user.name}</b>（{ROLE_MAP[user.role]}）
			{#if plan}
				{#if isCurrentHandler}
					<span class="mine-badge">✓ 我是当前处理人</span>
				{:else}
					<span class="not-mine-badge">当前处理人：{plan.current_handler}</span>
				{/if}
			{/if}
		</div>
	</div>

	{#if loading}
		<div class="loading">加载中...</div>
	{:else if !plan}
		<div class="empty">计划单不存在或加载失败</div>
	{:else}
		<div class="tabs">
			<button class:act={activeTab === 'info'} on:click={() => activeTab = 'info'}>📋 计划单信息</button>
			<button class:act={activeTab === 'process'} on:click={() => activeTab = 'process'}>
				⚙️ 办理操作
				{#if availableActions.length > 0 && isCurrentHandler}
					<span class="tab-badge">{availableActions.length}</span>
				{/if}
			</button>
			<button class:act={activeTab === 'evidence'} on:click={() => activeTab = 'evidence'}>
				📎 证据附件 ({attachments.length})
			</button>
			<button class:act={activeTab === 'trail'} on:click={() => activeTab = 'trail'}>
				🕑 处理轨迹 ({processing_records.length})
			</button>
			<button class:act={activeTab === 'audit'} on:click={() => activeTab = 'audit'}>
				📝 审计备注 ({audit_notes.length})
			</button>
			<button class:act={activeTab === 'exception'} on:click={() => activeTab = 'exception'}>
				⚠️ 异常记录
				{#if exceptions.filter(e => !e.resolved).length > 0}
					<span class="tab-badge err">{exceptions.filter(e => !e.resolved).length}</span>
				{/if}
			</button>
		</div>

		<div class="tab-content">
			{#if activeTab === 'info'}
				<div class="info-grid">
					<div class="info-section">
						<h3>基础信息</h3>
						<div class="kv-grid">
							<div class="kv"><span>计划单编号</span><b>{plan.plan_no}</b></div>
							<div class="kv"><span>状态</span><b style="color:{statusColor}">{planStatus}</b></div>
							<div class="kv"><span>当前版本</span><b>v{plan.version}</b></div>
							<div class="kv"><span>客户名称</span><b>{plan.client_name}</b></div>
							<div class="kv"><span>品牌</span><b>{plan.brand_name || '-'}</b></div>
							<div class="kv"><span>活动名称</span><b>{plan.campaign_name}</b></div>
							<div class="kv"><span>投放渠道</span><b>{plan.media_channels || '-'}</b></div>
							<div class="kv"><span>预算</span><b>{formatBudget(plan.budget)}</b></div>
							<div class="kv"><span>计划投放日期</span><b>{plan.plan_date}</b></div>
							<div class="kv"><span>处理时限</span>
								<b class:overdue={plan.time_limit && new Date(plan.time_limit) < new Date()}>
									{plan.time_limit ? formatTime(plan.time_limit) : '-'}
								</b>
							</div>
							<div class="kv full"><span>备注</span><b>{plan.remark || '-'}</b></div>
						</div>
					</div>

					<div class="info-section">
						<h3>岗位流转</h3>
						<div class="flow">
							<div class="flow-node class:done">
								<div class="node-ic reg">登</div>
								<div>
									<div class="node-label">登记员</div>
									<div class="node-val">{plan.registrant_name}（{plan.registrant_id}）</div>
								</div>
							</div>
							<div class="flow-arrow {plan.auditor_name ? 'on' : ''}">→</div>
							<div class="flow-node {plan.auditor_name ? 'done' : ''} {plan.current_handler_role === 'auditor' ? 'cur' : ''}">
								<div class="node-ic aud">核</div>
								<div>
									<div class="node-label">审核主管</div>
									<div class="node-val">{plan.auditor_name || '待分配'}</div>
								</div>
							</div>
							<div class="flow-arrow {plan.reviewer_name ? 'on' : ''}">→</div>
							<div class="flow-node {plan.reviewer_name ? 'done' : ''} {plan.current_handler_role === 'reviewer' ? 'cur' : ''}">
								<div class="node-ic rev">归</div>
								<div>
									<div class="node-label">复核负责人</div>
									<div class="node-val">{plan.reviewer_name || '待进入'}</div>
								</div>
							</div>
							<div class="flow-arrow {plan.status === 'completed' ? 'on' : ''}">→</div>
							<div class="flow-node {plan.status === 'completed' ? 'done' : ''}">
								<div class="node-ic ok">✓</div>
								<div>
									<div class="node-label">办结归档</div>
									<div class="node-val">{plan.status === 'completed' ? '已完成' : '待流转'}</div>
								</div>
							</div>
						</div>
					</div>

					{#if plan.correction_reason || plan.reject_opinion}
						<div class="info-section">
							<h3>最近补正/退回信息</h3>
							{#if plan.correction_reason}
								<div class="note-box warn">
									<div class="note-title">补正说明</div>
									<div class="note-body">{plan.correction_reason}</div>
								</div>
							{/if}
							{#if plan.reject_opinion}
								<div class="note-box err">
									<div class="note-title">退回意见</div>
									<div class="note-body">{plan.reject_opinion}</div>
								</div>
							{/if}
						</div>
					{/if}

					<div class="info-section">
						<h3>时间戳</h3>
						<div class="kv-grid">
							<div class="kv"><span>创建时间</span><b>{formatTime(plan.created_at)}</b></div>
							<div class="kv"><span>最后更新</span><b>{formatTime(plan.updated_at)}</b></div>
							<div class="kv"><span>当前处理人</span><b>{plan.current_handler}（{ROLE_MAP[plan.current_handler_role] || plan.current_handler_role}）</b></div>
							<div class="kv"><span>是否必填证据</span><b>{plan.evidence_required ? '是' : '否'}</b></div>
						</div>
					</div>
				</div>
			{/if}

			{#if activeTab === 'process'}
				<div class="process-panel">
					{#if !isCurrentHandler}
						<div class="handler-hint">
							当前处理人是 <b>{plan.current_handler}</b>（{ROLE_MAP[plan.current_handler_role] || plan.current_handler_role}），
							您可以在右上角切换岗位和值班人员以模拟不同角色处理。
						</div>
					{:else if handlerBlockReason}
						<div class="handler-hint block">
							🚫 <b>环节阻断：</b>{handlerBlockReason}
						</div>
					{:else if availableActions.length === 0}
						<div class="handler-hint info">
							当前状态下暂无可用操作。请确认岗位、处理人、状态的一致性。
						</div>
					{/if}

					<div class="action-row">
						{#each availableActions as a}
							<button
								class="act-btn {a.variant}"
								class:selected={processAction === a.key}
								on:click={() => { processAction = processAction === a.key ? '' : a.key; }}
								disabled={processing}
							>
								{a.label}
							</button>
						{/each}
					</div>

					{#if processAction}
						<div class="process-form">
							<div class="pf-title">操作：<b>{availableActions.find((x) => x.key === processAction)?.label}</b></div>

							{#if needsCorrect}
								<div class="pf-field">
									<label>补正说明 <span class="req">*</span></label>
									<textarea bind:value={correctionReason} rows="3" placeholder="说明补齐了哪些材料、修正了哪些内容..."></textarea>
								</div>
							{/if}

							{#if needsReject}
								<div class="pf-field">
									<label>退回意见 <span class="req">*</span></label>
									<textarea bind:value={rejectOpinion} rows="3" placeholder="请详细说明退回原因、需要补充或修改的内容..."></textarea>
								</div>
							{/if}

							<div class="pf-field">
								<label>
									证据材料说明 {#if plan.evidence_required}<span class="req">*</span>{/if}
									（请逐条填写，提交后作为证据附件留痕）
								</label>
								{#each evidenceDescs as ev, i}
									<div class="evidence-row">
										<textarea
											bind:value={evidenceDescs[i]}
											rows="2"
											placeholder={`证据 ${i + 1}：如「创意主视觉确认截图」「预算审批邮件」等`}
										></textarea>
										{#if evidenceDescs.length > 1}
											<button class="rm-btn" type="button" on:click={() => removeEvidence(i)}>移除</button>
										{/if}
									</div>
								{/each}
								<button class="add-btn" type="button" on:click={addEvidence}>+ 添加一条证据</button>
							</div>

							<div class="pf-field">
								<label>备注（可选）</label>
								<textarea bind:value={processRemark} rows="2" placeholder="其他说明..."></textarea>
							</div>

							<div class="pf-footer">
								<div class="version-hint">
									提交版本：<b>v{plan.version}</b>（若有冲突，请刷新后重试）
								</div>
								<button class="btn-default" on:click={() => { processAction = ''; }} disabled={processing}>取消</button>
								<button class="btn-primary" on:click={doProcess} disabled={processing}>
									{processing ? '处理中...' : '✓ 确认办理'}
								</button>
							</div>
						</div>
					{/if}
				</div>
			{/if}

			{#if activeTab === 'evidence'}
				<div class="evidence-panel">
					{#if attachments.length === 0}
						<div class="empty">暂无证据附件</div>
					{:else}
						<table>
							<thead>
								<tr>
									<th>文件名</th>
									<th>类型</th>
									<th>证据说明</th>
									<th>上传人</th>
									<th>上传时间</th>
								</tr>
							</thead>
							<tbody>
								{#each attachments as a (a.id)}
									<tr>
										<td>📄 {a.file_name}</td>
										<td>{a.file_type}</td>
										<td>{a.evidence_description || '-'}</td>
										<td>{a.uploaded_by}</td>
										<td>{formatTime(a.uploaded_at)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			{/if}

			{#if activeTab === 'trail'}
				<div class="trail-panel">
					{#if processing_records.length === 0}
						<div class="empty">暂无处理记录</div>
					{:else}
						<div class="timeline">
							{#each processing_records as r, idx (r.id)}
								<div class="tl-item">
									<div class="tl-dot {idx === 0 ? 'cur' : ''}"></div>
									<div class="tl-content">
										<div class="tl-head">
											<span class="act-badge">{r.action_display}</span>
											<span class="version">v{r.version}</span>
											<span class="st-from">{STATUS_MAP[r.from_status] || r.from_status}</span>
											→
											<span class="st-to" style="color:{STATUS_COLORS[r.to_status] || '#333'}">
												{STATUS_MAP[r.to_status] || r.to_status}
											</span>
										</div>
										<div class="tl-meta">
											<b>{r.operator_name}</b>（{ROLE_MAP[r.operator_role] || r.operator_role}） · {formatTime(r.processed_at)}
										</div>
										{#if r.correction_reason}
											<div class="tl-note warn"><b>补正：</b>{r.correction_reason}</div>
										{/if}
										{#if r.reject_opinion}
											<div class="tl-note err"><b>退回：</b>{r.reject_opinion}</div>
										{/if}
										{#if r.remark}
											<div class="tl-note"><b>备注：</b>{r.remark}</div>
										{/if}
									</div>
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{/if}

			{#if activeTab === 'exception'}
				<div class="ex-panel">
					{#if exceptions.length === 0}
						<div class="empty">暂无异常记录</div>
					{:else}
						<table>
							<thead>
								<tr>
									<th>异常类型</th>
									<th>详细描述</th>
									<th>触发人</th>
									<th>状态</th>
									<th>时间</th>
								</tr>
							</thead>
							<tbody>
								{#each exceptions as e (e.id)}
									<tr>
										<td>
											<span class="ex-tag">{e.exception_type_display}</span>
										</td>
										<td style="max-width:420px">{e.description}</td>
										<td>{e.operator_name}</td>
										<td>
											{#if e.resolved}<span class="resolved">已处理</span>{:else}<span class="unresolved">未处理</span>{/if}
										</td>
										<td>{formatTime(e.created_at)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			{/if}

			{#if activeTab === 'audit'}
				<div class="audit-panel">
					{#if audit_notes.length === 0}
						<div class="empty">暂无审计备注</div>
					{:else}
						<div class="audit-timeline">
							{#each audit_notes as n (n.id)}
								<div class="audit-item">
									<div class="audit-head">
										<span class="audit-type-tag">{getNoteType(n.note_type)}</span>
										<span class="audit-operator">{n.operator_name}（{ROLE_MAP[n.operator_role] || n.operator_role}）</span>
										<span class="audit-time">{formatTime(n.created_at)}</span>
									</div>
									<div class="audit-content">{n.content}</div>
									{#if n.exception_type}
										<div class="audit-extype">关联异常：<b>{EXCEPTION_TYPE_MAP[n.exception_type] || n.exception_type}</b></div>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.detail-page { background: #fff; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); overflow: hidden; }
	.top-bar {
		display: flex; justify-content: space-between; align-items: center;
		padding: 16px 28px; border-bottom: 1px solid #f1f5f9;
		flex-wrap: wrap; gap: 14px;
	}
	.back { background: none; border: none; color: #6b7280; padding: 6px 12px; border-radius: 6px; font-size: 13px; }
	.back:hover { background: #f3f4f6; color: #1f2937; }
	.plan-head { flex: 1; text-align: center; }
	.plan-no { font-family: 'SFMono-Regular', Menlo, monospace; font-weight: 700; font-size: 20px; color: #1e40af; margin-right: 12px; }
	.status-tag {
		display: inline-block; padding: 4px 12px; border-radius: 14px;
		font-size: 13px; font-weight: 600;
	}
	.plan-sub { margin-top: 6px; color: #6b7280; font-size: 13px; }
	.user-indicator { font-size: 13px; color: #475569; text-align: right; }
	.mine-badge {
		display: inline-block; margin-left: 8px;
		background: #dcfce7; color: #166534; border: 1px solid #86efac;
		padding: 2px 10px; border-radius: 12px; font-size: 12px; font-weight: 500;
	}
	.not-mine-badge {
		display: inline-block; margin-left: 8px;
		background: #fef3c7; color: #92400e; border: 1px solid #fcd34d;
		padding: 2px 10px; border-radius: 12px; font-size: 12px;
	}
	.loading, .empty { padding: 60px 20px; text-align: center; color: #94a3b8; }

	.tabs {
		display: flex; gap: 4px; padding: 0 20px;
		border-bottom: 2px solid #f1f5f9; background: #fafbfc;
	}
	.tabs button {
		background: none; border: none; padding: 14px 20px; font-size: 14px;
		color: #64748b; border-bottom: 2px solid transparent;
		margin-bottom: -2px; position: relative; font-weight: 500;
	}
	.tabs button:hover { color: #2563eb; }
	.tabs button.act { color: #2563eb; border-bottom-color: #2563eb; }
	.tab-badge {
		display: inline-block; min-width: 18px; height: 18px; padding: 0 5px;
		background: #2563eb; color: #fff; border-radius: 9px;
		font-size: 11px; line-height: 18px; margin-left: 4px;
	}
	.tab-badge.err { background: #ef4444; }

	.tab-content { padding: 28px; }

	.info-grid { display: grid; gap: 24px; }
	.info-section {
		border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden;
	}
	.info-section h3 {
		background: #f8fafc; padding: 12px 20px; font-size: 15px;
		color: #1e3a8a; border-bottom: 1px solid #e5e7eb;
	}
	.kv-grid {
		display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: 1px; background: #e5e7eb; padding: 1px;
	}
	.kv { display: flex; flex-direction: column; padding: 12px 16px; background: #fff; gap: 4px; }
	.kv.full { grid-column: 1 / -1; }
	.kv span { font-size: 12px; color: #64748b; }
	.kv b { font-size: 14px; color: #1f2937; font-weight: 600; word-break: break-all; }
	.kv b.overdue { color: #dc2626; }

	.flow {
		display: flex; gap: 0; padding: 24px 20px; align-items: center;
		overflow-x: auto; justify-content: space-between;
	}
	.flow-node {
		display: flex; gap: 12px; align-items: center; flex-shrink: 0;
		padding: 12px 16px; border-radius: 10px; background: #f1f5f9;
		border: 2px solid #e2e8f0; transition: all 0.2s;
	}
	.flow-node.done { background: #ecfdf5; border-color: #6ee7b7; }
	.flow-node.cur { background: #eff6ff; border-color: #93c5fd; box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15); }
	.node-ic {
		width: 40px; height: 40px; border-radius: 10px;
		display: flex; align-items: center; justify-content: center;
		font-weight: 700; color: #fff; font-size: 18px;
	}
	.node-ic.reg { background: #3b82f6; }
	.node-ic.aud { background: #8b5cf6; }
	.node-ic.rev { background: #10b981; }
	.node-ic.ok { background: #059669; }
	.node-label { font-size: 12px; color: #64748b; }
	.node-val { font-weight: 600; color: #1e293b; font-size: 14px; }
	.flow-arrow {
		flex-shrink: 0; color: #cbd5e1; font-weight: 700; padding: 0 8px; font-size: 18px;
	}
	.flow-arrow.on { color: #22c55e; }

	.note-box {
		margin: 16px 20px; padding: 12px 16px; border-radius: 8px; border-left: 4px solid;
	}
	.note-box.warn { background: #fffbeb; border-color: #f59e0b; }
	.note-box.err { background: #fef2f2; border-color: #ef4444; }
	.note-title { font-size: 12px; font-weight: 600; color: #6b7280; margin-bottom: 4px; }
	.note-body { font-size: 14px; color: #1f2937; line-height: 1.6; }

	.handler-hint {
		background: #fef9c3; border: 1px solid #fde047;
		padding: 14px 18px; border-radius: 8px; margin-bottom: 20px; color: #713f12;
	}
	.handler-hint.info { background: #eff6ff; border-color: #93c5fd; color: #1e3a8a; }
	.handler-hint.block { background: #fef2f2; border-color: #fca5a5; color: #991b1b; }

	.action-row {
		display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 20px;
	}
	.act-btn {
		padding: 12px 22px; border-radius: 8px; font-size: 14px;
		font-weight: 600; border: 2px solid; transition: all 0.15s;
	}
	.act-btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
	.act-btn.primary:hover { background: #1d4ed8; }
	.act-btn.primary.selected { box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.2); }
	.act-btn.success { background: #10b981; border-color: #10b981; color: #fff; }
	.act-btn.success:hover { background: #059669; }
	.act-btn.success.selected { box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.2); }
	.act-btn.danger { background: #fff; border-color: #ef4444; color: #ef4444; }
	.act-btn.danger:hover { background: #fef2f2; }
	.act-btn.danger.selected { background: #ef4444; color: #fff; }

	.process-form {
		background: #f8fafc; border: 1px solid #e2e8f0;
		border-radius: 10px; padding: 22px;
	}
	.pf-title { font-size: 15px; font-weight: 600; color: #1e3a8a; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px dashed #e2e8f0; }
	.pf-field { margin-bottom: 18px; display: flex; flex-direction: column; gap: 6px; }
	.pf-field label { font-size: 13px; font-weight: 500; color: #374151; }
	.pf-field .req { color: #dc2626; }
	.evidence-row { display: flex; gap: 8px; margin-bottom: 8px; }
	.evidence-row textarea { flex: 1; }
	.rm-btn {
		background: #fee2e2; color: #991b1b; border: 1px solid #fecaca;
		padding: 0 14px; border-radius: 6px; font-size: 12px; height: 36px; align-self: flex-start;
	}
	.add-btn {
		background: #fff; border: 1px dashed #94a3b8; color: #475569;
		padding: 8px 16px; border-radius: 6px; font-size: 13px;
		align-self: flex-start;
	}
	.add-btn:hover { border-color: #2563eb; color: #2563eb; }

	.pf-footer {
		display: flex; justify-content: space-between; align-items: center;
		margin-top: 20px; padding-top: 16px; border-top: 1px dashed #e2e8f0;
		flex-wrap: wrap; gap: 12px;
	}
	.version-hint { font-size: 13px; color: #64748b; }
	.btn-default {
		background: #fff; border: 1px solid #d1d5db; color: #374151;
		padding: 10px 22px; border-radius: 6px; font-size: 14px;
	}
	.btn-default:hover { border-color: #2563eb; color: #2563eb; }
	.btn-primary {
		background: #2563eb; border: 1px solid #2563eb; color: #fff;
		padding: 10px 28px; border-radius: 6px; font-size: 14px; font-weight: 500;
	}
	.btn-primary:hover { background: #1d4ed8; }
	.btn-primary:disabled { opacity: 0.5; }

	.evidence-panel table, .ex-panel table { width: 100%; font-size: 13px; }
	.ex-tag {
		display: inline-block; padding: 3px 10px; border-radius: 10px;
		background: #fef2f2; color: #b91c1c; font-size: 12px; font-weight: 500;
	}
	.resolved { color: #059669; font-weight: 500; }
	.unresolved { color: #dc2626; font-weight: 500; }

	.timeline { position: relative; padding-left: 32px; }
	.timeline::before {
		content: ''; position: absolute; left: 8px; top: 6px; bottom: 6px;
		width: 2px; background: #e2e8f0;
	}
	.tl-item { position: relative; padding: 0 0 22px; }
	.tl-dot {
		position: absolute; left: -32px; top: 4px;
		width: 18px; height: 18px; border-radius: 50%;
		background: #cbd5e1; border: 3px solid #fff;
		box-shadow: 0 0 0 2px #e2e8f0;
	}
	.tl-dot.cur { background: #2563eb; box-shadow: 0 0 0 2px #bfdbfe; }
	.tl-content {
		background: #f8fafc; border: 1px solid #e2e8f0;
		border-radius: 8px; padding: 14px 18px;
	}
	.tl-head { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 6px; }
	.act-badge {
		background: #2563eb; color: #fff; padding: 2px 10px;
		border-radius: 10px; font-size: 12px; font-weight: 500;
	}
	.version {
		background: #e0e7ff; color: #3730a3;
		padding: 2px 10px; border-radius: 10px; font-size: 12px; font-weight: 600;
	}
	.st-from { color: #64748b; }
	.st-to { font-weight: 600; }
	.tl-meta { font-size: 12px; color: #64748b; margin-bottom: 8px; }
	.tl-note {
		margin-top: 8px; padding: 10px 14px;
		background: #fff; border-radius: 6px;
		border-left: 3px solid #e2e8f0; font-size: 13px; color: #374151; line-height: 1.6;
	}
	.tl-note.warn { border-left-color: #f59e0b; background: #fffbeb; }
	.tl-note.err { border-left-color: #ef4444; background: #fef2f2; }

	.audit-panel { padding: 24px 28px; }
	.audit-timeline { display: flex; flex-direction: column; gap: 14px; }
	.audit-item {
		border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px;
		background: linear-gradient(180deg, #f8fafc 0%, #fff 100%);
	}
	.audit-head { display: flex; gap: 10px; align-items: center; margin-bottom: 8px; flex-wrap: wrap; }
	.audit-type-tag {
		background: #eff6ff; color: #1d4ed8; padding: 2px 12px;
		border-radius: 10px; font-size: 12px; font-weight: 600; border: 1px solid #bfdbfe;
	}
	.audit-operator { font-size: 13px; font-weight: 500; color: #1e293b; }
	.audit-time { font-size: 12px; color: #94a3b8; margin-left: auto; }
	.audit-content {
		font-size: 13.5px; color: #374151; line-height: 1.65;
		background: #fff; padding: 10px 14px; border-radius: 6px; border: 1px solid #f1f5f9;
	}
	.audit-extype {
		margin-top: 8px; font-size: 12px; color: #991b1b;
		background: #fef2f2; padding: 5px 12px; border-radius: 6px;
		border: 1px solid #fecaca; display: inline-block;
	}
</style>
