<script lang="ts">
	import { currentUser, currentRole, currentUsername } from '$lib/stores';
	import type { BillStats, RentBillListItem, RentBill, Role, BillStatus, DueStatus, Attachment, ProcessingRecord, AuditNote } from '$lib/types';
	import { apiLogin, fetchBills, fetchBill, fetchStats, createBill, processBill, batchProcess, overduePush, addAuditNote, addAttachment } from '$lib/api';
	import { onMount } from 'svelte';

	let loginUsername = $state('zhangwei');
	let loginPassword = $state('demo123');
	let loginError = $state('');
	let bills = $state<RentBillListItem[]>([]);
	let stats = $state<BillStats | null>(null);
	let loading = $state(false);
	let filterStatus = $state<string>('');
	let filterDue = $state<string>('');
	let filterQueue = $state<string>('');
	let filterKeyword = $state('');
	let selectedBillId = $state<number | null>(null);
	let showDetail = $state(false);
	let showNewBill = $state(false);
	let showBatch = $state(false);
	let errorMsg = $state('');
	let successMsg = $state('');

	let newBill = $state({
		tenant_name: '', room_no: '', bill_type: 'rent' as const,
		amount: 0, period_start: '', period_end: '', due_date: '',
		evidence_contract: false, evidence_payment: false, evidence_receipt: false, evidence_identity: false
	});

	let batchActions = $state<Array<{ bill_id: number; bill_no: string; version: number }>>([]);
	let batchTargetStatus = $state<BillStatus>('processing');
	let batchResults = $state<any>(null);
	let batchLoading = $state(false);

	let auditNote = $state('');
	let processRemark = $state('');
	let processAnomaly = $state('');

	let detailBill = $state<RentBill | null>(null);
	let detailLoading = $state(false);

	let showAttachmentForm = $state(false);
	let newAttachment = $state({ filename: '', file_type: 'pdf', evidence_type: '' as '' | 'contract' | 'payment' | 'receipt' | 'identity' });

	let newAuditNote = $state('');

	onMount(() => {
		const saved = localStorage.getItem('rent_user');
		if (saved) {
			try {
				const user = JSON.parse(saved);
				$currentUser = user;
				$currentUsername = user.username;
				$currentRole = user.role;
			} catch {}
		}
	});

	$effect(() => {
		if ($currentUser) loadBills();
	});

	async function handleLogin() {
		loginError = '';
		try {
			const user = await apiLogin({ username: loginUsername, password: loginPassword });
			$currentUser = user;
			$currentUsername = user.username;
			$currentRole = user.role;
			localStorage.setItem('rent_user', JSON.stringify(user));
		} catch (e: any) {
			loginError = e.message;
		}
	}

	async function loadBills() {
		loading = true;
		try {
			const params: Record<string, string> = {};
			if (filterStatus) params.status = filterStatus;
			if (filterDue) params.due_status = filterDue;
			if (filterQueue) params.role_queue = filterQueue;
			if (filterKeyword) params.keyword = filterKeyword;
			bills = await fetchBills(Object.keys(params).length ? params : undefined);
			stats = await fetchStats();
		} catch (e: any) {
			errorMsg = e.message;
		}
		loading = false;
	}

	function updateBillInList(updated: RentBill) {
		const idx = bills.findIndex(b => b.id === updated.id);
		if (idx >= 0) {
			bills[idx] = {
				id: updated.id,
				bill_no: updated.bill_no,
				tenant_name: updated.tenant_name,
				room_no: updated.room_no,
				bill_type: updated.bill_type,
				amount: updated.amount,
				period_start: updated.period_start,
				period_end: updated.period_end,
				due_date: updated.due_date,
				status: updated.status,
				due_status: updated.due_status,
				current_handler: updated.current_handler,
				current_handler_role: updated.current_handler_role,
				version: updated.version,
				anomaly_reason: updated.anomaly_reason,
				created_at: updated.created_at,
				updated_at: updated.updated_at,
			};
		}
	}

	async function loadDetail() {
		if (selectedBillId === null) return;
		detailLoading = true;
		try {
			detailBill = await fetchBill(selectedBillId);
			updateBillInList(detailBill);
		} catch (e: any) {
			errorMsg = e.message;
		}
		detailLoading = false;
	}

	$effect(() => {
		if (showDetail && selectedBillId !== null) {
			loadDetail();
		}
	});

	async function handleCreateBill() {
		try {
			const created = await createBill(newBill);
			showNewBill = false;
			newBill = { tenant_name: '', room_no: '', bill_type: 'rent', amount: 0, period_start: '', period_end: '', due_date: '', evidence_contract: false, evidence_payment: false, evidence_receipt: false, evidence_identity: false };
			successMsg = '账单创建成功，已记录处理记录和审计备注';
			setTimeout(() => successMsg = '', 3000);
			await loadBills();
		} catch (e: any) {
			errorMsg = e.message;
			setTimeout(() => errorMsg = '', 5000);
		}
	}

	async function handleProcess(billId: number, toStatus: BillStatus, action: string) {
		try {
			const bill = detailBill || bills.find(b => b.id === billId);
			if (!bill) return;
			const updated = await processBill(billId, {
				bill_id: billId, action, to_status: toStatus, version: bill.version,
				remark: processRemark || null, anomaly_reason: processAnomaly || null
			});
			processRemark = '';
			processAnomaly = '';
			detailBill = updated;
			updateBillInList(updated);
			successMsg = '处理成功，处理记录和审计备注已回写';
			setTimeout(() => successMsg = '', 3000);
			await loadBills();
		} catch (e: any) {
			errorMsg = e.message;
			setTimeout(() => errorMsg = '', 5000);
		}
	}

	async function handleBatchProcess() {
		batchLoading = true;
		batchResults = null;
		try {
			const actions = batchActions.map(b => ({
				bill_id: b.bill_id, action: 'batch_process', to_status: batchTargetStatus, version: b.version
			}));
			batchResults = await batchProcess({ actions });
			showBatch = false;
			await loadBills();
			if (detailBill && batchResults.results) {
				const updated = batchResults.results.find((r: any) => r.bill_id === detailBill!.id && r.success);
				if (updated) {
					loadDetail();
				}
			}
		} catch (e: any) {
			errorMsg = e.message;
		}
		batchLoading = false;
	}

	async function handleOverduePush(billId: number) {
		try {
			const updated = await overduePush(billId);
			if (detailBill && detailBill.id === billId) {
				detailBill = updated;
			}
			updateBillInList(updated);
			successMsg = '逾期推进成功，已记录处理记录和审计备注';
			setTimeout(() => successMsg = '', 3000);
			await loadBills();
		} catch (e: any) {
			errorMsg = e.message;
			setTimeout(() => errorMsg = '', 5000);
		}
	}

	async function handleAddAuditNote() {
		if (selectedBillId === null || !newAuditNote.trim()) return;
		try {
			const updated = await addAuditNote(selectedBillId, { content: newAuditNote.trim() });
			detailBill = updated;
			updateBillInList(updated);
			newAuditNote = '';
			successMsg = '审计备注已提交';
			setTimeout(() => successMsg = '', 3000);
		} catch (e: any) {
			errorMsg = e.message;
			setTimeout(() => errorMsg = '', 5000);
		}
	}

	async function handleAddAttachment() {
		if (selectedBillId === null || !newAttachment.filename.trim() || !newAttachment.evidence_type) return;
		try {
			const updated = await addAttachment(selectedBillId, {
				filename: newAttachment.filename.trim(),
				file_type: newAttachment.file_type,
				evidence_type: newAttachment.evidence_type,
			});
			detailBill = updated;
			updateBillInList(updated);
			newAttachment = { filename: '', file_type: 'pdf', evidence_type: '' };
			showAttachmentForm = false;
			successMsg = '附件已上传，证据链已更新';
			setTimeout(() => successMsg = '', 3000);
		} catch (e: any) {
			errorMsg = e.message;
			setTimeout(() => errorMsg = '', 5000);
		}
	}

	function simulateFileUpload() {
		const names = ['租赁合同.pdf', '缴费凭证.jpg', '收据.png', '身份证复印件.pdf', '银行流水.pdf'];
		const types = ['contract', 'payment', 'receipt', 'identity', 'payment'];
		const idx = Math.floor(Math.random() * names.length);
		newAttachment.filename = names[idx];
		newAttachment.evidence_type = types[idx] as any;
		newAttachment.file_type = names[idx].split('.').pop() || 'pdf';
	}

	function statusLabel(s: BillStatus) {
		const map: Record<string, string> = { pending_correction: '待补正', processing: '处理中', under_review: '复核中', completed: '办结', rejected: '已退回' };
		return map[s] || s;
	}

	function dueLabel(d: DueStatus) {
		const map: Record<string, string> = { normal: '正常', approaching: '临期', overdue: '逾期' };
		return map[d] || d;
	}

	function roleLabel(r: Role | string | null) {
		if (!r) return '-';
		const map: Record<string, string> = { rental_specialist: '租务专员', maintenance_coordinator: '维修协调员', store_manager: '门店经理' };
		return map[r] || r;
	}

	function actionLabel(a: string) {
		const map: Record<string, string> = { create: '创建登记', submit: '提交处理', verify: '核验通过', approve: '复核归档', return: '退回补正', reject: '退回', resubmit: '重新补正', batch_process: '批量处理', overdue_push: '逾期推进' };
		return map[a] || a;
	}

	function evidenceTypeLabel(e: string | null) {
		const map: Record<string, string> = { contract: '租赁合同', payment: '缴费凭证', receipt: '收据', identity: '身份证明' };
		return e ? (map[e] || e) : '其他';
	}

	function billTypeLabel(t: string) {
		const map: Record<string, string> = { rent: '租金', utility: '水电', penalty: '滞纳金', other: '其他' };
		return map[t] || t;
	}

	function statusClass(s: BillStatus) {
		const map: Record<string, string> = { pending_correction: 'status-pending', processing: 'status-processing', under_review: 'status-review', completed: 'status-done', rejected: 'status-rejected' };
		return map[s] || '';
	}

	function dueClass(d: DueStatus) {
		const map: Record<string, string> = { normal: 'due-normal', approaching: 'due-approaching', overdue: 'due-overdue' };
		return map[d] || '';
	}

	function getAvailableActions(bill: RentBillListItem | RentBill): Array<{ label: string; toStatus: BillStatus; action: string; class: string }> {
		const role = $currentUser?.role;
		const actions: Array<{ label: string; toStatus: BillStatus; action: string; class: string }> = [];
		if (role === 'rental_specialist') {
			if (bill.status === 'pending_correction') {
				actions.push({ label: '提交处理', toStatus: 'processing', action: 'submit', class: 'btn-primary' });
				actions.push({ label: '退回', toStatus: 'rejected', action: 'reject', class: 'btn-danger' });
			}
			if (bill.status === 'rejected') {
				actions.push({ label: '重新补正', toStatus: 'pending_correction', action: 'resubmit', class: 'btn-warning' });
			}
		}
		if (role === 'maintenance_coordinator') {
			if (bill.status === 'processing') {
				actions.push({ label: '核验通过', toStatus: 'under_review', action: 'verify', class: 'btn-primary' });
				actions.push({ label: '退回补正', toStatus: 'pending_correction', action: 'return', class: 'btn-warning' });
			}
		}
		if (role === 'store_manager') {
			if (bill.status === 'under_review') {
				actions.push({ label: '复核归档', toStatus: 'completed', action: 'approve', class: 'btn-success' });
				actions.push({ label: '退回补正', toStatus: 'pending_correction', action: 'return', class: 'btn-warning' });
				actions.push({ label: '退回', toStatus: 'rejected', action: 'reject', class: 'btn-danger' });
			}
		}
		return actions;
	}

	function toggleBatchItem(bill: RentBillListItem) {
		const idx = batchActions.findIndex(b => b.bill_id === bill.id);
		if (idx >= 0) batchActions.splice(idx, 1);
		else batchActions.push({ bill_id: bill.id, bill_no: bill.bill_no, version: bill.version });
	}

	function isBatchSelected(id: number) {
		return batchActions.some(b => b.bill_id === id);
	}

	let filteredBills = $derived(
		bills.filter(b => {
			return true;
		})
	);

	function formatTime(t: string) {
		try {
			const d = new Date(t);
			return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
		} catch {
			return t;
		}
	}

	function formatDate(t: string | null) {
		if (!t) return '-';
		try {
			const d = new Date(t);
			return d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
		} catch {
			return t;
		}
	}

	function isNodeTimeout(deadline: string | null): boolean {
		if (!deadline) return false;
		return new Date(deadline) < new Date();
	}

	function getNodeDaysLeft(deadline: string | null): number | null {
		if (!deadline) return null;
		const diff = new Date(deadline).getTime() - new Date().getTime();
		return Math.ceil(diff / (1000 * 60 * 60 * 24));
	}

	function handlerDisplay(handler: string | null, role: any): string {
		if (!handler) return '-';
		const nameMap: Record<string, string> = { zhangwei: '张伟', liuna: '刘娜', wangqiang: '王强' };
		const name = nameMap[handler] || handler;
		return `${name}（${roleLabel(role)}）`;
	}
</script>

{#if !$currentUser}
<div class="login-page">
	<div class="login-card">
		<h2>🏠 长租公寓 · 租金账单系统</h2>
		<p class="login-subtitle">月底集中处理租金账单 · 证据链闭环</p>
		<form onsubmit={(e) => { e.preventDefault(); handleLogin(); }}>
			<div class="form-group">
				<label>用户名</label>
				<select bind:value={loginUsername}>
					<option value="zhangwei">张伟（租务专员）</option>
					<option value="liuna">刘娜（维修协调员）</option>
					<option value="wangqiang">王强（门店经理）</option>
				</select>
			</div>
			<div class="form-group">
				<label>密码</label>
				<input type="password" bind:value={loginPassword} placeholder="demo123" />
			</div>
			{#if loginError}<p class="error-text">{loginError}</p>{/if}
			<button class="btn btn-primary login-btn" type="submit">登 录</button>
		</form>
		<p class="login-hint">演示账号：zhangwei / liuna / wangqiang，密码均为 demo123</p>
	</div>
</div>
{:else}
<div class="dashboard">
	{#if errorMsg}<div class="toast toast-error">❌ {errorMsg}</div>{/if}
	{#if successMsg}<div class="toast toast-success">✅ {successMsg}</div>{/if}

	{#if stats}
	<div class="stats-grid">
		<div class="stat-card stat-total">
			<div class="stat-value">{stats.total}</div>
			<div class="stat-label">总账单</div>
		</div>
		<div class="stat-card stat-pending">
			<div class="stat-value">{stats.pending_correction}</div>
			<div class="stat-label">待补正</div>
		</div>
		<div class="stat-card stat-processing">
			<div class="stat-value">{stats.processing}</div>
			<div class="stat-label">处理中</div>
		</div>
		<div class="stat-card stat-review">
			<div class="stat-value">{stats.under_review}</div>
			<div class="stat-label">复核中</div>
		</div>
		<div class="stat-card stat-done">
			<div class="stat-value">{stats.completed}</div>
			<div class="stat-label">已办结</div>
		</div>
		<div class="stat-card stat-rejected">
			<div class="stat-value">{stats.rejected}</div>
			<div class="stat-label">已退回</div>
		</div>
		<div class="stat-card due-normal">
			<div class="stat-value">{stats.normal}</div>
			<div class="stat-label">到期正常</div>
		</div>
		<div class="stat-card due-approaching">
			<div class="stat-value">{stats.approaching}</div>
			<div class="stat-label">临期预警</div>
		</div>
		<div class="stat-card due-overdue-stat">
			<div class="stat-value">{stats.overdue}</div>
			<div class="stat-label">已逾期</div>
		</div>
	</div>
	{/if}

	<div class="modules-grid">
		<div class="module-card" class:module-active={$currentUser.role === 'rental_specialist'}>
			<div class="module-icon">📝</div>
			<div class="module-title">租金账单登记</div>
			<div class="module-desc">租务专员 · 初始队列</div>
			<div class="module-stats">待补正 {stats?.pending_correction ?? 0} · 已退回 {stats?.rejected ?? 0}</div>
			<button class="btn btn-sm btn-primary" onclick={() => { filterQueue = 'rental_specialist'; filterStatus = ''; filterDue = ''; loadBills(); }}>进入队列</button>
			{#if $currentUser.role === 'rental_specialist'}
			<button class="btn btn-sm btn-success" onclick={() => showNewBill = true}>新增登记</button>
			{/if}
		</div>
		<div class="module-card" class:module-active={$currentUser.role === 'maintenance_coordinator'}>
			<div class="module-icon">🔍</div>
			<div class="module-title">过程核验</div>
			<div class="module-desc">维修协调员 · 处理中段</div>
			<div class="module-stats">处理中 {stats?.processing ?? 0}</div>
			<button class="btn btn-sm btn-primary" onclick={() => { filterQueue = 'maintenance_coordinator'; filterStatus = ''; filterDue = ''; loadBills(); }}>进入队列</button>
		</div>
		<div class="module-card" class:module-active={$currentUser.role === 'store_manager'}>
			<div class="module-icon">✅</div>
			<div class="module-title">复核归档</div>
			<div class="module-desc">门店经理 · 最终意见</div>
			<div class="module-stats">复核中 {stats?.under_review ?? 0}</div>
			<button class="btn btn-sm btn-primary" onclick={() => { filterQueue = 'store_manager'; filterStatus = ''; filterDue = ''; loadBills(); }}>进入队列</button>
		</div>
	</div>

	<div class="bill-section">
		<div class="section-header">
			<h2>租金账单列表</h2>
			<div class="filter-bar">
				<select bind:value={filterStatus} onchange={loadBills}>
					<option value="">全部状态</option>
					<option value="pending_correction">待补正</option>
					<option value="processing">处理中</option>
					<option value="under_review">复核中</option>
					<option value="completed">已办结</option>
					<option value="rejected">已退回</option>
				</select>
				<select bind:value={filterDue} onchange={loadBills}>
					<option value="">全部到期</option>
					<option value="normal">正常</option>
					<option value="approaching">临期</option>
					<option value="overdue">逾期</option>
				</select>
				<select bind:value={filterQueue} onchange={loadBills}>
					<option value="">全部队列</option>
					<option value="rental_specialist">租务专员队列</option>
					<option value="maintenance_coordinator">维修协调员队列</option>
					<option value="store_manager">门店经理队列</option>
				</select>
				<input type="text" placeholder="搜索租户/房号/单号" bind:value={filterKeyword} oninput={() => loadBills()} />
				<button class="btn btn-sm btn-warning" onclick={() => { showBatch = true; batchActions = []; batchResults = null; }}>批量处理</button>
				<button class="btn btn-sm btn-outline" onclick={loadBills}>🔄 刷新</button>
			</div>
		</div>

		{#if loading}
		<div class="loading">加载中...</div>
		{:else if filteredBills.length === 0}
		<div class="empty">暂无账单数据</div>
		{:else}
		<div class="table-wrapper">
			<table class="bill-table">
				<thead>
					<tr>
						{#if showBatch}<th>选择</th>{/if}
						<th>单号</th>
						<th>租户</th>
						<th>房号</th>
						<th>类型</th>
						<th>金额</th>
						<th>账期</th>
						<th>到期日</th>
						<th>状态</th>
						<th>到期</th>
						<th>当前责任人</th>
						<th>节点期限</th>
						<th>异常/超时原因</th>
						<th>操作</th>
					</tr>
				</thead>
				<tbody>
					{#each filteredBills as bill (bill.id)}
					<tr>
						{#if showBatch}
						<td><input type="checkbox" checked={isBatchSelected(bill.id)} onchange={() => toggleBatchItem(bill)} /></td>
						{/if}
						<td class="bill-no" onclick={() => { selectedBillId = bill.id; showDetail = true; }}>{bill.bill_no}</td>
						<td>{bill.tenant_name}</td>
						<td>{bill.room_no}</td>
						<td>{billTypeLabel(bill.bill_type)}</td>
						<td class="amount">¥{bill.amount.toFixed(2)}</td>
						<td class="period">{bill.period_start} ~ {bill.period_end}</td>
						<td>{bill.due_date}</td>
						<td><span class="status-tag {statusClass(bill.status)}">{statusLabel(bill.status)}</span></td>
						<td><span class="due-tag {dueClass(bill.due_status)}">{dueLabel(bill.due_status)}</span></td>
						<td>{handlerDisplay(bill.current_handler, bill.current_handler_role)}</td>
						<td>
							{#if bill.node_deadline}
								{#if isNodeTimeout(bill.node_deadline)}
								<span class="due-tag due-overdue">已超时 {Math.abs(getNodeDaysLeft(bill.node_deadline)!)} 天</span>
								{:else if getNodeDaysLeft(bill.node_deadline)! <= 1}
								<span class="due-tag due-approaching">{formatDate(bill.node_deadline)}（临期）</span>
								{:else}
								<span class="due-tag due-normal">{formatDate(bill.node_deadline)}</span>
								{/if}
							{:else}
							-
							{/if}
						</td>
						<td class="anomaly">
							{#if bill.timeout_responsible}
								<span class="text-danger">节点超时，责任人：{handlerDisplay(bill.timeout_responsible, null)}</span><br/>
							{/if}
							{bill.anomaly_reason || '-'}
						</td>
						<td class="actions">
							<button class="btn btn-sm btn-outline" onclick={() => { selectedBillId = bill.id; showDetail = true; }}>详情</button>
							{#if bill.due_status === 'overdue' && $currentUser?.role !== 'rental_specialist'}
							<button class="btn btn-sm btn-danger" onclick={() => handleOverduePush(bill.id)}>逾期推进</button>
							{/if}
						</td>
					</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{/if}
	</div>

	{#if showBatch && batchActions.length > 0}
	<div class="modal-overlay" onclick={() => showBatch = false}>
		<div class="modal" onclick={(e) => e.stopPropagation()}>
			<h3>批量处理 ({batchActions.length} 条)</h3>
			<div class="form-group">
				<label>目标状态</label>
				<select bind:value={batchTargetStatus}>
					{#if $currentUser?.role === 'rental_specialist'}
					<option value="processing">提交处理</option>
					<option value="rejected">退回</option>
					{/if}
					{#if $currentUser?.role === 'maintenance_coordinator'}
					<option value="under_review">核验通过</option>
					<option value="pending_correction">退回补正</option>
					{/if}
					{#if $currentUser?.role === 'store_manager'}
					<option value="completed">复核归档</option>
					<option value="pending_correction">退回补正</option>
					<option value="rejected">退回</option>
					{/if}
				</select>
			</div>
			<button class="btn btn-primary" onclick={handleBatchProcess} disabled={batchLoading}>
				{batchLoading ? '处理中...' : '确认批量处理'}
			</button>
			<button class="btn btn-outline" onclick={() => showBatch = false}>取消</button>
		</div>
	</div>
	{/if}

	{#if batchResults}
	<div class="modal-overlay" onclick={() => batchResults = null}>
		<div class="modal modal-lg" onclick={(e) => e.stopPropagation()}>
			<h3>批量处理结果</h3>
			<p>总计 {batchResults.total} 条，成功 {batchResults.success_count} 条，失败 {batchResults.fail_count} 条（已逐条记录审计备注）</p>
			<table class="bill-table">
				<thead><tr><th>单号</th><th>结果</th><th>原因/新状态</th></tr></thead>
				<tbody>
					{#each batchResults.results as r}
					<tr>
						<td>{r.bill_no}</td>
						<td>{r.success ? '✅ 成功' : '❌ 失败'}</td>
						<td>{r.success ? statusLabel(r.new_status) + ' (v' + r.new_version + ')' : r.reason}</td>
					</tr>
					{/each}
				</tbody>
			</table>
			<button class="btn btn-outline" onclick={() => batchResults = null}>关闭</button>
		</div>
	</div>
	{/if}

	{#if showNewBill}
	<div class="modal-overlay" onclick={() => showNewBill = false}>
		<div class="modal" onclick={(e) => e.stopPropagation()}>
			<h3>新增租金账单登记</h3>
			<div class="form-group"><label>租户姓名</label><input type="text" bind:value={newBill.tenant_name} /></div>
			<div class="form-group"><label>房间号</label><input type="text" bind:value={newBill.room_no} /></div>
			<div class="form-group"><label>账单类型</label>
				<select bind:value={newBill.bill_type}>
					<option value="rent">租金</option><option value="utility">水电</option>
					<option value="penalty">滞纳金</option><option value="other">其他</option>
				</select>
			</div>
			<div class="form-group"><label>金额</label><input type="number" bind:value={newBill.amount} /></div>
			<div class="form-group"><label>账期开始</label><input type="date" bind:value={newBill.period_start} /></div>
			<div class="form-group"><label>账期结束</label><input type="date" bind:value={newBill.period_end} /></div>
			<div class="form-group"><label>到期日</label><input type="date" bind:value={newBill.due_date} /></div>
			<div class="evidence-checks">
				<label><input type="checkbox" bind:checked={newBill.evidence_contract} /> 租赁合同</label>
				<label><input type="checkbox" bind:checked={newBill.evidence_payment} /> 缴费凭证</label>
				<label><input type="checkbox" bind:checked={newBill.evidence_receipt} /> 收据</label>
				<label><input type="checkbox" bind:checked={newBill.evidence_identity} /> 身份证明</label>
			</div>
			<button class="btn btn-success" onclick={handleCreateBill}>确认登记</button>
			<button class="btn btn-outline" onclick={() => showNewBill = false}>取消</button>
		</div>
	</div>
	{/if}

	{#if showDetail && selectedBillId !== null}
	<div class="modal-overlay" onclick={() => { showDetail = false; selectedBillId = null; detailBill = null; }}>
		<div class="modal modal-xl" onclick={(e) => e.stopPropagation()}>
			{#if detailLoading}
			<div class="loading">加载详情中...</div>
			{:else if detailBill}
			<div class="detail-header">
				<h3>账单详情 - {detailBill.bill_no} <span class="version-badge">v{detailBill.version}</span></h3>
				<button class="btn btn-sm btn-outline" onclick={loadDetail}>🔄 刷新</button>
			</div>

			<div class="detail-grid">
				<div class="detail-item"><span class="detail-label">租户</span><span>{detailBill.tenant_name}</span></div>
				<div class="detail-item"><span class="detail-label">房号</span><span>{detailBill.room_no}</span></div>
				<div class="detail-item"><span class="detail-label">类型</span><span>{billTypeLabel(detailBill.bill_type)}</span></div>
				<div class="detail-item"><span class="detail-label">金额</span><span class="amount">¥{detailBill.amount.toFixed(2)}</span></div>
				<div class="detail-item"><span class="detail-label">账期</span><span>{detailBill.period_start} ~ {detailBill.period_end}</span></div>
				<div class="detail-item"><span class="detail-label">到期日</span><span>{detailBill.due_date}</span></div>
				<div class="detail-item"><span class="detail-label">状态</span><span class="status-tag {statusClass(detailBill.status)}">{statusLabel(detailBill.status)}</span></div>
				<div class="detail-item"><span class="detail-label">到期状态</span><span class="due-tag {dueClass(detailBill.due_status)}">{dueLabel(detailBill.due_status)}</span></div>
				<div class="detail-item"><span class="detail-label">当前责任人</span><span>{handlerDisplay(detailBill.current_handler, detailBill.current_handler_role)}</span></div>
				<div class="detail-item"><span class="detail-label">进入状态时间</span><span>{formatTime(detailBill.entered_status_at)}</span></div>
				<div class="detail-item">
					<span class="detail-label">节点期限</span>
					<span>
						{#if detailBill.node_deadline}
							{#if isNodeTimeout(detailBill.node_deadline)}
							<span class="due-tag due-overdue">已超时 {Math.abs(getNodeDaysLeft(detailBill.node_deadline)!)} 天</span>
							{:else}
							<span class="due-tag due-approaching">{formatDate(detailBill.node_deadline)}（还剩 {getNodeDaysLeft(detailBill.node_deadline)} 天）</span>
							{/if}
						{:else}
						-
						{/if}
					</span>
				</div>
				<div class="detail-item"><span class="detail-label">更新时间</span><span>{formatTime(detailBill.updated_at)}</span></div>
			</div>

			{#if detailBill.timeout_responsible}
			<div class="timeout-box">
				<strong>⏰ 节点超时责任人：</strong>{handlerDisplay(detailBill.timeout_responsible, null)}
			</div>
			{/if}

			{#if detailBill.anomaly_reason}
			<div class="anomaly-box">
				<strong>⚠ 异常/超时原因：</strong>{detailBill.anomaly_reason}
			</div>
			{/if}

			<div class="evidence-box">
				<strong>📎 证据链状态</strong>
				<div class="evidence-items">
					<span class:evidence-ok={detailBill.evidence_contract} class:evidence-missing={!detailBill.evidence_contract}>
						{detailBill.evidence_contract ? '✅' : '❌'} 租赁合同
					</span>
					<span class:evidence-ok={detailBill.evidence_payment} class:evidence-missing={!detailBill.evidence_payment}>
						{detailBill.evidence_payment ? '✅' : '❌'} 缴费凭证
					</span>
					<span class:evidence-ok={detailBill.evidence_receipt} class:evidence-missing={!detailBill.evidence_receipt}>
						{detailBill.evidence_receipt ? '✅' : '❌'} 收据
					</span>
					<span class:evidence-ok={detailBill.evidence_identity} class:evidence-missing={!detailBill.evidence_identity}>
						{detailBill.evidence_identity ? '✅' : '❌'} 身份证明
					</span>
				</div>
			</div>

			<div class="tabs">
				<button class="tab-btn tab-active">📄 附件 ({detailBill.attachments?.length || 0})</button>
				<button class="tab-btn">📋 处理记录 ({detailBill.processing_records?.length || 0})</button>
				<button class="tab-btn">📝 审计备注 ({detailBill.audit_notes?.length || 0})</button>
			</div>

			<div class="tab-content">
				<div class="section-block">
					<div class="section-title-bar">
						<h4>附件列表</h4>
						<button class="btn btn-sm btn-primary" onclick={() => { showAttachmentForm = !showAttachmentForm; }}>
							{showAttachmentForm ? '取消' : '+ 上传附件'}
						</button>
					</div>

					{#if showAttachmentForm}
					<div class="form-inline">
						<button class="btn btn-sm btn-outline" onclick={simulateFileUpload}>📁 模拟选择文件</button>
						<input type="text" placeholder="文件名" bind:value={newAttachment.filename} />
						<select bind:value={newAttachment.evidence_type}>
							<option value="">选择证据类型</option>
							<option value="contract">租赁合同</option>
							<option value="payment">缴费凭证</option>
							<option value="receipt">收据</option>
							<option value="identity">身份证明</option>
						</select>
						<select bind:value={newAttachment.file_type}>
							<option value="pdf">PDF</option>
							<option value="jpg">JPG</option>
							<option value="png">PNG</option>
						</select>
						<button class="btn btn-sm btn-success" onclick={handleAddAttachment}>确认上传</button>
					</div>
					{/if}

					{#if !detailBill.attachments || detailBill.attachments.length === 0}
					<div class="empty-small">暂无附件</div>
					{:else}
					<div class="attachment-list">
						{#each detailBill.attachments as att}
						<div class="attachment-item">
							<span class="att-icon">
								{att.file_type === 'pdf' ? '📕' : att.file_type === 'jpg' || att.file_type === 'png' ? '🖼️' : '📄'}
							</span>
							<div class="att-info">
								<div class="att-name">{att.filename}</div>
								<div class="att-meta">
									<span class="evidence-tag">{evidenceTypeLabel(att.evidence_type)}</span>
									上传人：{att.uploaded_by} · {formatTime(att.uploaded_at)}
								</div>
							</div>
						</div>
						{/each}
					</div>
					{/if}
				</div>

				<div class="section-block">
					<h4>处理记录（证据链轨迹）</h4>
					{#if !detailBill.processing_records || detailBill.processing_records.length === 0}
					<div class="empty-small">暂无处理记录</div>
					{:else}
					<div class="timeline">
						{#each detailBill.processing_records as record}
						<div class="timeline-item {isNodeTimeout(record.node_deadline) ? 'timeline-timeout' : ''}">
							<div class="timeline-dot"></div>
							<div class="timeline-content">
								<div class="timeline-header">
									<span class="action-tag">{actionLabel(record.action)}</span>
									<span class="timeline-time">{formatTime(record.created_at)}</span>
								</div>
								<div class="timeline-body">
									<span class="handler-tag">{roleLabel(record.handler_role)} {record.handler_name}</span>
									{#if record.from_status || record.to_status}
									<span class="status-flow">
										{record.from_status ? statusLabel(record.from_status) : '创建'} → {record.to_status ? statusLabel(record.to_status) : '无'}
									</span>
									{/if}
									<span class="version-tag">v{record.version_at_action}</span>
								</div>
								{#if record.node_deadline}
								<div class="timeline-deadline">
									📅 节点期限：{formatDate(record.node_deadline)}
									{#if isNodeTimeout(record.node_deadline)}
									 <span class="timeout-text">（已超时 {Math.abs(getNodeDaysLeft(record.node_deadline)!)} 天）</span>
									{/if}
								</div>
								{/if}
								{#if record.remark}
								<div class="timeline-remark">备注：{record.remark}</div>
								{/if}
								{#if record.anomaly_reason}
								<div class="timeline-anomaly">⚠ 异常/超时原因：{record.anomaly_reason}</div>
								{/if}
							</div>
						</div>
						{/each}
					</div>
					{/if}
				</div>

				<div class="section-block">
					<div class="section-title-bar">
						<h4>审计备注</h4>
					</div>
					<div class="form-inline">
						<input type="text" placeholder="添加审计备注..." bind:value={newAuditNote} />
						<button class="btn btn-sm btn-primary" onclick={handleAddAuditNote} disabled={!newAuditNote.trim()}>提交备注</button>
					</div>
					{#if !detailBill.audit_notes || detailBill.audit_notes.length === 0}
					<div class="empty-small">暂无审计备注</div>
					{:else}
					<div class="audit-list">
						{#each detailBill.audit_notes as note}
						<div class="audit-item">
							<div class="audit-header">
								<span class="audit-author">{roleLabel(note.author_role)} {note.author_name}</span>
								<span class="audit-time">{formatTime(note.created_at)}</span>
							</div>
							<div class="audit-content">{note.content}</div>
						</div>
						{/each}
					</div>
					{/if}
				</div>
			</div>

			<div class="process-section">
				<h4>办理操作</h4>
				<div class="form-group">
					<label>办理备注</label>
					<input type="text" bind:value={processRemark} placeholder="可选填写办理备注" />
				</div>
				<div class="form-group">
					<label>异常原因（退回/补正时填写）</label>
					<input type="text" bind:value={processAnomaly} placeholder="可选填写异常原因" />
				</div>
				<div class="action-buttons">
					{#each getAvailableActions(detailBill) as act}
					<button class="btn {act.class}" onclick={() => handleProcess(detailBill.id, act.toStatus, act.action)}>{act.label}</button>
					{/each}
					{#if getAvailableActions(detailBill).length === 0}
					<span class="no-action">当前角色无可用操作</span>
					{/if}
					{#if detailBill.due_status === 'overdue' && $currentUser?.role !== 'rental_specialist'}
					<button class="btn btn-danger" onclick={() => handleOverduePush(detailBill.id)}>逾期强制推进</button>
					{/if}
				</div>
			</div>
			{:else}
			<p>加载中...</p>
			{/if}
			<button class="btn btn-outline" onclick={() => { showDetail = false; selectedBillId = null; detailBill = null; }}>关闭</button>
		</div>
	</div>
	{/if}
</div>
{/if}

<style>
	.login-page { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%); }
	.login-card { background: white; padding: 40px; border-radius: 12px; box-shadow: 0 20px 60px rgba(0,0,0,0.3); width: 400px; }
	.login-card h2 { text-align: center; margin-bottom: 8px; font-size: 22px; }
	.login-subtitle { text-align: center; color: #64748b; margin-bottom: 24px; font-size: 14px; }
	.login-btn { width: 100%; justify-content: center; margin-top: 16px; }
	.login-hint { text-align: center; margin-top: 16px; font-size: 12px; color: #94a3b8; }
	.error-text { color: #d32f2f; font-size: 13px; margin-top: 8px; }

	.form-group { margin-bottom: 12px; }
	.form-group label { display: block; font-size: 13px; color: #64748b; margin-bottom: 4px; font-weight: 500; }
	.form-group input, .form-group select { width: 100%; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px; }
	.form-group input:focus, .form-group select:focus { outline: none; border-color: #1976d2; box-shadow: 0 0 0 3px rgba(25,118,210,0.1); }

	.stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 12px; margin-bottom: 20px; }
	.stat-card { padding: 16px; border-radius: 8px; text-align: center; background: white; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
	.stat-value { font-size: 28px; font-weight: 700; }
	.stat-label { font-size: 12px; color: #64748b; margin-top: 4px; }
	.stat-total { border-left: 4px solid #1976d2; }
	.stat-total .stat-value { color: #1976d2; }
	.stat-pending { border-left: 4px solid #ed6c02; }
	.stat-pending .stat-value { color: #ed6c02; }
	.stat-processing { border-left: 4px solid #9c27b0; }
	.stat-processing .stat-value { color: #9c27b0; }
	.stat-review { border-left: 4px solid #0288d1; }
	.stat-review .stat-value { color: #0288d1; }
	.stat-done { border-left: 4px solid #2e7d32; }
	.stat-done .stat-value { color: #2e7d32; }
	.stat-rejected { border-left: 4px solid #d32f2f; }
	.stat-rejected .stat-value { color: #d32f2f; }
	.due-normal { border-left: 4px solid #2e7d32; }
	.due-normal .stat-value { color: #2e7d32; }
	.due-approaching { border-left: 4px solid #ed6c02; }
	.due-approaching .stat-value { color: #ed6c02; }
	.due-overdue-stat { border-left: 4px solid #d32f2f; }
	.due-overdue-stat .stat-value { color: #d32f2f; }

	.modules-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 20px; }
	.module-card { background: white; padding: 20px; border-radius: 10px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); border: 2px solid transparent; transition: all 0.2s; }
	.module-active { border-color: #1976d2; background: #f0f7ff; }
	.module-icon { font-size: 32px; margin-bottom: 8px; }
	.module-title { font-size: 16px; font-weight: 600; margin-bottom: 4px; }
	.module-desc { font-size: 13px; color: #64748b; margin-bottom: 8px; }
	.module-stats { font-size: 13px; color: #1976d2; margin-bottom: 12px; }
	.module-card .btn { margin-right: 8px; }

	.bill-section { background: white; border-radius: 10px; padding: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
	.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 12px; }
	.section-header h2 { font-size: 18px; }
	.filter-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
	.filter-bar input, .filter-bar select { padding: 6px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px; }
	.filter-bar input { width: 180px; }

	.table-wrapper { overflow-x: auto; }
	.bill-table { width: 100%; border-collapse: collapse; font-size: 13px; }
	.bill-table th { background: #f8fafc; padding: 10px 12px; text-align: left; font-weight: 600; color: #475569; border-bottom: 2px solid #e2e8f0; white-space: nowrap; }
	.bill-table td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; }
	.bill-table tr:hover { background: #f8fafc; }
	.bill-no { color: #1976d2; cursor: pointer; font-weight: 500; text-decoration: underline; }
	.amount { font-weight: 600; color: #1a1a2e; }
	.period { font-size: 12px; color: #64748b; }
	.anomaly { max-width: 200px; overflow: hidden; text-overflow: ellipsis; font-size: 12px; color: #d32f2f; }
	.actions { display: flex; gap: 4px; }

	.status-tag { padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight: 500; }
	.status-pending { background: #fff3e0; color: #e65100; }
	.status-processing { background: #f3e5f5; color: #7b1fa2; }
	.status-review { background: #e1f5fe; color: #0277bd; }
	.status-done { background: #e8f5e9; color: #2e7d32; }
	.status-rejected { background: #ffebee; color: #c62828; }

	.due-tag { padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight: 500; }
	.due-normal { background: #e8f5e9; color: #2e7d32; }
	.due-approaching { background: #fff3e0; color: #e65100; }
	.due-overdue { background: #ffebee; color: #c62828; }

	.modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; }
	.modal { background: white; padding: 24px; border-radius: 12px; width: 480px; max-height: 90vh; overflow-y: auto; box-shadow: 0 20px 60px rgba(0,0,0,0.3); }
	.modal-lg { width: 720px; }
	.modal-xl { width: 900px; }
	.modal h3 { margin-bottom: 16px; }

	.detail-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
	.version-badge { background: #e3f2fd; color: #1565c0; padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight: 500; }

	.detail-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 16px; }
	.detail-item { display: flex; flex-direction: column; gap: 2px; }
	.detail-label { font-size: 12px; color: #94a3b8; }
	.anomaly-box { background: #fff3e0; padding: 12px; border-radius: 6px; margin-bottom: 12px; font-size: 13px; border-left: 4px solid #ed6c02; }
	.timeout-box { background: #ffebee; padding: 12px; border-radius: 6px; margin-bottom: 12px; font-size: 13px; border-left: 4px solid #d32f2f; color: #c62828; }
	.text-danger { color: #d32f2f; }
	.evidence-box { background: #f8fafc; padding: 12px; border-radius: 6px; margin-bottom: 16px; }
	.evidence-box strong { display: block; margin-bottom: 8px; font-size: 14px; }
	.evidence-items { display: flex; gap: 16px; flex-wrap: wrap; font-size: 13px; }
	.evidence-ok { color: #2e7d32; }
	.evidence-missing { color: #d32f2f; }

	.tabs { display: flex; gap: 4px; margin-bottom: 16px; border-bottom: 2px solid #e2e8f0; }
	.tab-btn { padding: 10px 16px; background: none; border: none; cursor: pointer; font-size: 14px; color: #64748b; border-bottom: 2px solid transparent; margin-bottom: -2px; font-weight: 500; }
	.tab-active { color: #1976d2; border-bottom-color: #1976d2; }

	.tab-content { margin-bottom: 16px; }
	.section-block { margin-bottom: 20px; padding-bottom: 20px; border-bottom: 1px solid #f1f5f9; }
	.section-block:last-child { border-bottom: none; }
	.section-title-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
	.section-block h4 { margin-bottom: 12px; font-size: 15px; }

	.form-inline { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; align-items: center; }
	.form-inline input, .form-inline select { padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px; }
	.form-inline input { flex: 1; min-width: 120px; }

	.empty-small { padding: 20px; text-align: center; color: #94a3b8; font-size: 13px; background: #f8fafc; border-radius: 6px; }

	.attachment-list { display: flex; flex-direction: column; gap: 8px; }
	.attachment-item { display: flex; align-items: center; gap: 12px; padding: 10px; background: #f8fafc; border-radius: 6px; }
	.att-icon { font-size: 24px; }
	.att-info { flex: 1; }
	.att-name { font-weight: 500; font-size: 14px; }
	.att-meta { font-size: 12px; color: #64748b; margin-top: 2px; }
	.evidence-tag { display: inline-block; background: #e3f2fd; color: #1565c0; padding: 1px 6px; border-radius: 4px; margin-right: 8px; font-size: 11px; }

	.timeline { position: relative; padding-left: 24px; }
	.timeline-item { position: relative; padding-bottom: 16px; }
	.timeline-item:last-child { padding-bottom: 0; }
	.timeline-item.timeline-timeout .timeline-dot { background: #d32f2f; box-shadow: 0 0 0 2px #d32f2f; }
	.timeline-item.timeline-timeout .timeline-content { background: #ffebee; border-left: 3px solid #d32f2f; }
	.timeline-dot { position: absolute; left: -24px; top: 4px; width: 12px; height: 12px; background: #1976d2; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 0 2px #1976d2; }
	.timeline-content { background: #f8fafc; padding: 10px 12px; border-radius: 6px; }
	.timeline-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
	.action-tag { background: #1976d2; color: white; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 500; }
	.timeline-time { font-size: 12px; color: #94a3b8; }
	.timeline-body { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-size: 13px; }
	.handler-tag { background: #e8f5e9; color: #2e7d32; padding: 1px 6px; border-radius: 4px; font-size: 12px; }
	.status-flow { color: #64748b; }
	.version-tag { background: #f3e5f5; color: #7b1fa2; padding: 1px 6px; border-radius: 4px; font-size: 11px; }
	.timeline-deadline { margin-top: 6px; font-size: 12px; color: #1565c0; padding-top: 6px; border-top: 1px dashed #e2e8f0; }
	.timeline-deadline .timeout-text { color: #d32f2f; font-weight: 500; }
	.timeline-remark { margin-top: 6px; font-size: 13px; color: #475569; padding-top: 6px; border-top: 1px solid #e2e8f0; }
	.timeline-anomaly { margin-top: 6px; font-size: 13px; color: #d32f2f; padding: 6px 8px; background: #ffebee; border-radius: 4px; }

	.audit-list { display: flex; flex-direction: column; gap: 8px; }
	.audit-item { background: #f8fafc; padding: 10px 12px; border-radius: 6px; border-left: 3px solid #1976d2; }
	.audit-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
	.audit-author { font-weight: 500; font-size: 13px; color: #1976d2; }
	.audit-time { font-size: 12px; color: #94a3b8; }
	.audit-content { font-size: 13px; color: #475569; line-height: 1.5; }

	.process-section { border-top: 2px solid #e2e8f0; padding-top: 16px; margin-bottom: 16px; }
	.process-section h4 { margin-bottom: 12px; }
	.action-buttons { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
	.no-action { color: #94a3b8; font-size: 13px; }
	.evidence-checks { display: flex; gap: 16px; margin: 12px 0; flex-wrap: wrap; font-size: 13px; }

	.toast { padding: 12px 20px; border-radius: 8px; margin-bottom: 16px; font-size: 14px; }
	.toast-error { background: #ffebee; color: #c62828; border: 1px solid #ffcdd2; }
	.toast-success { background: #e8f5e9; color: #2e7d32; border: 1px solid #c8e6c9; }
	.loading, .empty { text-align: center; padding: 40px; color: #94a3b8; }

	@media (max-width: 768px) {
		.modules-grid { grid-template-columns: 1fr; }
		.stats-grid { grid-template-columns: repeat(3, 1fr); }
		.detail-grid { grid-template-columns: 1fr 1fr; }
		.modal { width: 95%; }
		.modal-lg, .modal-xl { width: 95%; }
	}
</style>
