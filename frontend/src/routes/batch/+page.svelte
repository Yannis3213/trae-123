<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import api from '$lib/api';
	import Toast from '$lib/components/Toast.svelte';
	import { currentUser } from '$lib/store';
	import type { MediaPlan } from '$lib/types';
	import { STATUS_MAP, STATUS_COLORS, ROLE_MAP, EXCEPTION_TYPE_MAP } from '$lib/types';

	$: user = $currentUser;
	$: urlIds = $page.url.searchParams.get('ids');
	$: batchIdParam = $page.url.searchParams.get('batch');

	let activeTab = 'import';

	let toastType: 'success' | 'error' | 'info' | 'warning' = 'info';
	let toastMsg = '';
	let toastDet = '';

	/* 批量导入 */
	let importSource = 'excel_offline';
	let importOverwrite = false;
	let importing = false;
	let importItems: Array<{
		plan_no: string; client_name: string; brand_name: string;
		campaign_name: string; media_channels: string; budget: number;
		plan_date: string; time_limit: string; remark: string;
		_rowError?: string;
	}> = [emptyImportItem()];
	let importResult: {
		batch?: any; results?: any[];
	} | null = null;

	function emptyImportItem() {
		return {
			plan_no: '', client_name: '', brand_name: '',
			campaign_name: '', media_channels: '', budget: 0,
			plan_date: new Date().toISOString().slice(0, 10),
			time_limit: '', remark: ''
		};
	}
	function addImportRow() { importItems = [...importItems, emptyImportItem()]; }
	function removeImportRow(i: number) { importItems = importItems.filter((_, j) => j !== i); }
	function fillSample() {
		const today = new Date();
		const pad = (n: number) => String(n).padStart(2, '0');
		const base = `MP${today.getFullYear()}${pad(today.getMonth() + 1)}`;
		importItems = [
			{ plan_no: `${base}B001`, client_name: '阿里巴巴', brand_name: '淘宝', campaign_name: '双11预热', media_channels: '抖音+快手+小红书', budget: 1500000, plan_date: `${today.getFullYear()}-10-20`, time_limit: '', remark: '批量样例1' },
			{ plan_no: `${base}B002`, client_name: '京东', brand_name: '京东超市', campaign_name: '年货节推广', media_channels: '电梯广告+朋友圈', budget: 600000, plan_date: `${today.getFullYear()}-11-15`, time_limit: '', remark: '批量样例2' },
			{ plan_no: `${base}B003`, client_name: '拼多多', brand_name: '百亿补贴', campaign_name: '周年庆', media_channels: '抖音+微博', budget: 2200000, plan_date: `${today.getFullYear()}-09-30`, time_limit: '', remark: '批量样例3' },
			{ plan_no: 'MP202601001', client_name: '重复测试', brand_name: '-', campaign_name: '故意重复已存在', media_channels: '-', budget: 1, plan_date: `${today.getFullYear()}-06-01`, time_limit: '', remark: '故意重复，应被拦截' },
		];
	}

	async function doImport() {
		if (user.role !== 'registrant') {
			toastType = 'error'; toastMsg = '权限不足'; toastDet = '只有媒介计划登记员可以批量导入'; return;
		}
		const valid = importItems.filter((it) => it.plan_no.trim() || it.client_name.trim());
		if (valid.length === 0) {
			toastType = 'warning'; toastMsg = '请至少填写一条计划单'; return;
		}
		for (const it of valid) {
			if (!it.plan_no.trim()) { it._rowError = '计划单编号不能为空'; continue; }
			if (!it.client_name.trim()) { it._rowError = '客户名称不能为空'; continue; }
			if (!it.campaign_name.trim()) { it._rowError = '活动名称不能为空'; continue; }
			it._rowError = undefined;
		}
		if (valid.some((it) => it._rowError)) {
			toastType = 'warning'; toastMsg = '请修正红框标识的字段后再提交'; return;
		}

		importing = true;
		importResult = null;
		const res = await api.batchImport({
			source: importSource,
			allow_overwrite: importOverwrite,
			items: valid.map((it) => ({
				plan_no: it.plan_no.trim(),
				client_name: it.client_name.trim(),
				brand_name: it.brand_name.trim(),
				campaign_name: it.campaign_name.trim(),
				media_channels: it.media_channels.trim(),
				budget: Number(it.budget) || 0,
				plan_date: it.plan_date,
				time_limit: it.time_limit || null,
				remark: it.remark || null
			})),
			operator_id: user.id,
			operator_name: user.name,
			operator_role: user.role
		});
		importing = false;

		if (res.success && res.data) {
			importResult = res.data as any;
			toastType = 'success';
			toastMsg = '批量导入完成';
			toastDet = `批次号：${importResult.batch.batch_no}，成功${importResult.batch.success_count}，失败${importResult.batch.fail_count}`;
		} else {
			toastType = 'error'; toastMsg = '批量导入失败'; toastDet = res.message;
		}
	}

	/* 批量处理 */
	let processAction = '';
	let processCorrection = '';
	let processReject = '';
	let processEvidences: string[] = [''];
	let processRemark = '';
	let processing = false;
	let processItems: Array<{ plan: MediaPlan | null; checked: boolean }> = [];
	let processResult: any = null;
	let preloadLoading = false;

	const processActionsByRole: Record<string, Array<{ key: string; label: string }>> = {
		registrant: [
			{ key: 'submit', label: '提交核验' },
			{ key: 'correct', label: '补正后重新提交' }
		],
		auditor: [
			{ key: 'audit', label: '核验通过' },
			{ key: 'reject_to_correct', label: '退回补正' }
		],
		reviewer: [
			{ key: 'review', label: '复核归档' },
			{ key: 'reject_to_audit', label: '退回核验' }
		]
	};

	$: myProcessActions = processActionsByRole[user.role] || [];

	function getPlanProcessBlockReason(p: MediaPlan | null): string | null {
		if (!p) return null;
		if (p.current_handler !== user.id || p.current_handler_role !== user.role) {
			return `非分配给我：当前处理人=${p.current_handler}（${ROLE_MAP[p.current_handler_role] || p.current_handler_role}）`;
		}
		if (user.role === 'auditor' && p.reviewer_id) {
			return '已流转至复核负责人环节，审核主管无权操作';
		}
		if (user.role === 'reviewer' && !p.auditor_id) {
			return '未经过审核主管核验，不得直接复核归档';
		}
		return null;
	}

	onMount(async () => {
		if (urlIds) {
			activeTab = 'process';
			await preloadFromIds(urlIds);
		}
		if (batchIdParam) {
			activeTab = 'result';
			loadBatch(batchIdParam);
		}
	});

	async function preloadFromIds(ids: string) {
		preloadLoading = true;
		const idList = ids.split(',').filter((x) => x.trim());
		const loaded: Array<{ plan: MediaPlan | null; checked: boolean }> = [];
		for (const id of idList) {
			const res = await api.getMediaPlan(id);
			if (res.success && res.data) {
				loaded.push({ plan: (res.data as any).plan as MediaPlan, checked: true });
			}
		}
		processItems = loaded;
		preloadLoading = false;
	}

	function addProcessRow() {
		processItems = [...processItems, { plan: null, checked: true }];
	}
	function removeProcessRow(i: number) { processItems = processItems.filter((_, j) => j !== i); }
	function toggleAll(checked: boolean) {
		processItems = processItems.map((it) => ({
			...it,
			checked: checked ? (getPlanProcessBlockReason(it.plan) === null) : false
		}));
	}
	function addEvidenceP() { processEvidences = [...processEvidences, '']; }
	function removeEvidenceP(i: number) { processEvidences = processEvidences.filter((_, j) => j !== i); }

	async function fetchPlanById(i: number, id: string) {
		if (!id.trim()) return;
		const res = await api.getMediaPlan(id.trim());
		if (res.success && res.data) {
			const items = [...processItems];
			items[i] = { plan: (res.data as any).plan as MediaPlan, checked: items[i].checked };
			processItems = items;
		} else {
			toastType = 'warning'; toastMsg = '未找到该计划单'; toastDet = res.message;
		}
	}
	async function fetchPlanByNo(i: number, no: string) {
		if (!no.trim()) return;
		const res = await api.listMediaPlans({ keyword: no.trim(), page_size: 5 });
		if (res.success && res.data) {
			const list = (res.data as any).items || [];
			const found = list.find((x: MediaPlan) => x.plan_no === no.trim());
			if (found) {
				const items = [...processItems];
				items[i] = { plan: found as MediaPlan, checked: items[i].checked };
				processItems = items;
			} else {
				toastType = 'warning'; toastMsg = `未找到计划单编号 ${no}`;
			}
		}
	}

	async function doProcess() {
		const targets = processItems.filter((it) => it.checked && it.plan);
		if (targets.length === 0) {
			toastType = 'warning'; toastMsg = '请至少勾选一个有效的计划单'; return;
		}
		if (!processAction) {
			toastType = 'warning'; toastMsg = '请选择处理操作'; return;
		}
		const needsReject = processAction.startsWith('reject');
		const needsCorrect = processAction === 'correct';
		if (needsReject && !processReject.trim()) {
			toastType = 'warning'; toastMsg = '请填写退回意见'; return;
		}
		if (needsCorrect && !processCorrection.trim()) {
			toastType = 'warning'; toastMsg = '请填写补正说明'; return;
		}
		const evs = processEvidences.filter((e) => e.trim());

		processing = true;
		processResult = null;
		const res = await api.batchProcess({
			items: targets.map((t) => ({
				plan_id: t.plan!.id,
				action: processAction,
				correction_reason: processCorrection.trim() || null,
				reject_opinion: processReject.trim() || null,
				evidence_ids: null,
				evidence_descriptions: evs.length ? evs : null,
				remark: processRemark.trim() || null,
				version: t.plan!.version
			})),
			operator_id: user.id,
			operator_name: user.name,
			operator_role: user.role
		});
		processing = false;

		if (res.success && res.data) {
			processResult = res.data;
			toastType = 'success';
			toastMsg = '批量处理完成';
			toastDet = `批次：${processResult.batch_no}，成功${processResult.success_count}，失败${processResult.fail_count}`;
		} else {
			toastType = 'error'; toastMsg = '批量处理失败'; toastDet = res.message;
		}
	}

	/* 批次结果查询 */
	let queryBatchNo = '';
	let batchLoading = false;
	let batchDetail: any = null;

	async function loadBatch(id?: string) {
		const no = id || queryBatchNo;
		if (!no.trim()) { toastType = 'warning'; toastMsg = '请输入批次号或ID'; return; }
		batchLoading = true;
		const res = await api.getBatchResult(no.trim());
		batchLoading = false;
		if (res.success && res.data) {
			batchDetail = res.data;
		} else {
			toastType = 'error'; toastMsg = '未找到该批次'; toastDet = res.message;
		}
	}

	/* helpers */
	export function formatBudget(n: number) {
		if (n === null || n === undefined || isNaN(n)) return '-';
		return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
	}
	export function formatTime(iso: string) {
		if (!iso) return '-';
		try {
			const d = new Date(iso);
			const pad = (x: number) => String(x).padStart(2, '0');
			return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
		} catch { return iso; }
	}
</script>

<svelte:head><title>批量中心 · 媒介计划单管理系统</title></svelte:head>

<Toast type={toastType} message={toastMsg} detail={toastDet} onClose={() => { toastMsg = ''; }} />

<div class="batch-page">
	<div class="tabs">
		<button class:act={activeTab === 'import'} on:click={() => activeTab = 'import'}>📥 批量导入（离线台账）</button>
		<button class:act={activeTab === 'process'} on:click={() => activeTab = 'process'}>⚙️ 批量处理</button>
		<button class:act={activeTab === 'result'} on:click={() => activeTab = 'result'}>📋 批次查询</button>
	</div>

	<div class="tab-content">
		{#if activeTab === 'import'}
			<div class="panel">
				<div class="panel-head">
					<h3>批量导入媒介计划单（模拟离线台账导入）</h3>
					<div class="user-tag">当前操作者：<b>{user.name}</b>（{ROLE_MAP[user.role]}）</div>
				</div>

				{#if user.role !== 'registrant'}
					<div class="role-block">
						🚫 <b>权限不足：</b>批量导入离线台账仅「媒介计划登记员」可使用，
						请在顶部导航切换至登记员角色（如张三/赵六）。
					</div>
				{:else}

				<div class="import-config">
					<div class="field">
						<label>数据来源（离线台账）</label>
						<select bind:value={importSource}>
							<option value="excel_offline">Excel 离线台账</option>
							<option value="csv">CSV 文件</option>
							<option value="erp_sync">ERP 同步</option>
							<option value="manual">手工补录</option>
						</select>
					</div>
					<label class="field cb">
						<input type="checkbox" bind:checked={importOverwrite} />
						<span>允许覆盖已存在的计划单（如不勾选，重复编号将被拦截为冲突）</span>
					</label>
					<button class="btn-default" on:click={fillSample}>📝 填充样例（含一条重复冲突测试）</button>
				</div>

				<div class="table-box">
					<table class="mini">
						<thead>
							<tr>
								<th>行号</th>
								<th>编号 *</th>
								<th>客户 *</th>
								<th>品牌</th>
								<th>活动 *</th>
								<th>渠道</th>
								<th>预算</th>
								<th>计划日期</th>
								<th>时限</th>
								<th>备注</th>
								<th></th>
							</tr>
						</thead>
						<tbody>
							{#each importItems as it, i}
								<tr>
									<td>{i + 1}</td>
									<td class:err={it._rowError?.includes('编号')}><input bind:value={it.plan_no} placeholder="MP2026..." /></td>
									<td class:err={it._rowError?.includes('客户')}><input bind:value={it.client_name} /></td>
									<td><input bind:value={it.brand_name} /></td>
									<td class:err={it._rowError?.includes('活动')}><input bind:value={it.campaign_name} /></td>
									<td><input bind:value={it.media_channels} /></td>
									<td><input type="number" min="0" bind:value={it.budget} /></td>
									<td><input type="date" bind:value={it.plan_date} /></td>
									<td><input type="datetime-local" bind:value={it.time_limit} /></td>
									<td><input bind:value={it.remark} /></td>
									<td><button class="x-btn" on:click={() => removeImportRow(i)} disabled={importItems.length === 1}>×</button></td>
								</tr>
								{#if it._rowError}
									<tr><td colspan="11" class="row-error">⚠ 第 {i + 1} 行：{it._rowError}</td></tr>
								{/if}
							{/each}
						</tbody>
					</table>
					<button class="add-row" on:click={addImportRow}>+ 新增一行</button>
				</div>

				<div class="footbar">
					<div class="hint">
						提示：重复编号、线上线下冲突在未开启覆盖时将被拦截并记录异常，<b>允许部分成功</b>。
					</div>
					<button class="btn-primary" on:click={doImport} disabled={importing}>
						{importing ? '导入中...' : '📥 执行批量导入'}
					</button>
				</div>

				{#if importResult}
					<div class="result-block">
						<div class="result-head">
							<h4>✅ 批次结果</h4>
							<div style="display:flex;gap:8px;align-items:center;">
								<button class="link-btn" on:click={() => { queryBatchNo = importResult.batch.batch_no; activeTab = 'result'; loadBatch(importResult.batch.batch_no); }}>
									查看完整批次 →
								</button>
								<button class="mini-btn primary" on:click={() => goto('/registration')}>
									🏠 返回登记列表
								</button>
							</div>
						</div>
						<div class="result-summary">
							<div>批次号：<b>{importResult.batch.batch_no}</b></div>
							<div>来源：{importResult.batch.source}</div>
							<div>总数：{importResult.batch.total_count}</div>
							<div class="ok">成功：{importResult.batch.success_count}</div>
							<div class="fail">失败：{importResult.batch.fail_count}</div>
							<div>时间：{formatTime(importResult.batch.created_at)}</div>
						</div>
						<table class="mini">
							<thead>
								<tr>
									<th>行</th><th>计划单编号</th><th>状态</th><th>是否重复</th>
									<th>冲突/覆盖</th><th>失败原因</th><th>生成ID</th>
								</tr>
							</thead>
							<tbody>
								{#each importResult.results as r}
									<tr class:fail-row={!r.success}>
										<td>{r.row_no}</td>
										<td>{r.plan_no}</td>
										<td>{#if r.success}<span class="ok-badge">成功</span>{:else}<span class="fail-badge">失败</span>{/if}</td>
										<td>{r.is_duplicate ? '是' : '否'}</td>
										<td>{r.is_conflict ? '已拦截' : '-'}</td>
										<td style="color:#b91c1c">{r.error_message || '-'}</td>
										<td style="font-family:monospace;font-size:12px">{r.plan_id || '-'}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}

				{/if}  <!-- 登记员权限判断结束 -->
			</div>
		{/if}

		{#if activeTab === 'process'}
			<div class="panel">
				<div class="panel-head">
					<h3>批量处理媒介计划单</h3>
					<div class="user-tag">当前：<b>{user.name}</b>（{ROLE_MAP[user.role]}） · 同一操作将批量应用</div>
				</div>

				<div class="config-row">
					<div class="field">
						<label>处理操作 *</label>
						<select bind:value={processAction}>
							<option value="">-- 请选择 --</option>
							{#each myProcessActions as a}
								<option value={a.key}>{a.label}</option>
							{/each}
						</select>
					</div>
					<button class="btn-default" on:click={addProcessRow}>+ 新增计划单</button>
					{#if urlIds}
						<button class="btn-default" on:click={() => goto('/batch')}>清除从列表带入的项</button>
					{/if}
				</div>

				<div class="table-box">
					{#if preloadLoading}
						<div class="empty">预加载选中计划单中...</div>
					{:else}
						<table class="mini">
							<thead>
								<tr>
									<th style="width:36px"><input type="checkbox" checked={processItems.every((x) => x.checked)} on:change={(e) => toggleAll((e.target as HTMLInputElement).checked)} /></th>
									<th>行</th>
									<th>计划单（按ID/编号查找）</th>
									<th>状态</th>
									<th>版本</th>
									<th>处理人</th>
								</tr>
							</thead>
							<tbody>
								{#each processItems as it, i}
									{@const blockReason = getPlanProcessBlockReason(it.plan)}
									{@const isBlocked = blockReason !== null}
									<tr class:blocked-row={isBlocked}>
										<td><input type="checkbox" bind:checked={it.checked} disabled={isBlocked} /></td>
										<td>{i + 1}</td>
										<td>
											{#if it.plan}
												<div class="plan-ref">
													<span class="plan-no">{it.plan.plan_no}</span>
													<span class="plan-name">{it.plan.client_name} · {it.plan.campaign_name}</span>
													<button class="link-btn" on:click={() => goto(`/plan/${it.plan!.id}`)}>详情 →</button>
												</div>
												{#if blockReason}
													<div class="row-block-tip">⚠️ {blockReason}</div>
												{/if}
											{:else}
												<div class="fetch-row">
													<input placeholder="粘贴计划单ID并回车" on:keydown={(e) => e.key === 'Enter' && fetchPlanById(i, (e.target as HTMLInputElement).value)} />
													<button class="mini-btn" on:click={(e) => fetchPlanById(i, (e.target!.previousElementSibling as HTMLInputElement).value)}>按ID</button>
													<input placeholder="或按编号查询" on:keydown={(e) => e.key === 'Enter' && fetchPlanByNo(i, (e.target as HTMLInputElement).value)} />
													<button class="mini-btn" on:click={(e) => fetchPlanByNo(i, ((e.target!.previousElementSibling as HTMLInputElement).value))}>按编号</button>
												</div>
											{/if}
										</td>
										<td>
											{#if it.plan}
												<span class="status-tag" style="color:{STATUS_COLORS[it.plan.status]};background:{STATUS_COLORS[it.plan.status]}22;">
													{STATUS_MAP[it.plan.status]}
												</span>
											{:else}-{/if}
										</td>
										<td>{it.plan ? 'v' + it.plan.version : '-'}</td>
										<td>{it.plan ? `${it.plan.current_handler}（${ROLE_MAP[it.plan.current_handler_role] || it.plan.current_handler_role}）` : '-'}</td>
										<td><button class="x-btn" on:click={() => removeProcessRow(i)} disabled={processItems.length === 1}>×</button></td>
									</tr>
								{:else}
									<tr><td colspan="7" class="empty">暂无数据，点击右上"+ 新增计划单"</td></tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>

				<div class="form-grid small">
					{#if processAction === 'correct'}
						<div class="field full">
							<label>补正说明 *</label>
							<textarea bind:value={processCorrection} rows="2" placeholder="对全部选中项的补正说明..."></textarea>
						</div>
					{/if}
					{#if processAction.startsWith('reject')}
						<div class="field full">
							<label>退回意见 *</label>
							<textarea bind:value={processReject} rows="2" placeholder="对全部选中项的退回意见..."></textarea>
						</div>
					{/if}
					<div class="field full">
						<label>证据说明（将作用于每一个项）</label>
						{#each processEvidences as e, i}
							<div class="evidence-row">
								<textarea bind:value={processEvidences[i]} rows="2" placeholder={`证据 ${i + 1}`}></textarea>
								{#if processEvidences.length > 1}<button class="mini-btn" on:click={() => removeEvidenceP(i)}>移除</button>{/if}
							</div>
						{/each}
						<button class="mini-btn" on:click={addEvidenceP}>+ 添加证据</button>
					</div>
					<div class="field full">
						<label>备注（可选）</label>
						<textarea bind:value={processRemark} rows="2"></textarea>
					</div>
				</div>

				<div class="footbar">
					<div class="hint">
						提示：接口会逐条校验当前处理人/角色/状态/版本/必填证据/时限，<b>失败项记录异常但不影响其他项</b>。
					</div>
					<button class="btn-primary" on:click={doProcess} disabled={processing}>
						{processing ? '处理中...' : '⚙️ 执行批量处理'}
					</button>
				</div>

				{#if processResult}
					<div class="result-block">
						<div class="result-head">
							<h4>✅ 批量处理结果</h4>
							<button class="mini-btn primary" on:click={() => {
								switch (user.role) {
									case 'registrant': goto('/registration'); break;
									case 'auditor': goto('/audit'); break;
									case 'reviewer': goto('/review'); break;
									default: goto('/');
								}
							}}>
								🏠 返回我的队列
							</button>
						</div>
						<div class="result-summary">
							<div>批次号：<b>{processResult.batch_no}</b></div>
							<div>总数：{processResult.total_count}</div>
							<div class="ok">成功：{processResult.success_count}</div>
							<div class="fail">失败：{processResult.fail_count}</div>
							<div>时间：{formatTime(processResult.created_at)}</div>
						</div>
						<table class="mini">
							<thead>
								<tr>
									<th>计划单编号</th><th>结果</th><th>新状态</th>
									<th>错误类型</th><th>错误详情</th>
								</tr>
							</thead>
							<tbody>
								{#each processResult.results as r}
									<tr class:fail-row={!r.success}>
										<td><a href="/plan/{r.plan_id}" target="_blank">{r.plan_no}</a></td>
										<td>{#if r.success}<span class="ok-badge">成功</span>{:else}<span class="fail-badge">失败</span>{/if}</td>
										<td>{r.new_status ? STATUS_MAP[r.new_status] : '-'}</td>
										<td>
										{#if r.error_type}
											<span class="err-type-tag">{EXCEPTION_TYPE_MAP[r.error_type] || r.error_type}</span>
										{:else}-{/if}
									</td>
										<td style="color:#b91c1c;max-width:380px">{r.error_message || '-'}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		{/if}

		{#if activeTab === 'result'}
			<div class="panel">
				<div class="panel-head">
					<h3>批次查询（离线台账/批量处理结果/异常）</h3>
				</div>
				<div class="config-row">
					<div class="field">
						<label>批次号 或 批次ID</label>
						<input bind:value={queryBatchNo} placeholder="如 BATCH20260105123456 或 UUID" on:keydown={(e) => e.key === 'Enter' && loadBatch()} />
					</div>
					<button class="btn-primary" on:click={() => loadBatch()} disabled={batchLoading}>
						{batchLoading ? '查询中...' : '🔍 查询批次'}
					</button>
				</div>

				{#if batchDetail}
					<div class="result-block">
						<div class="result-head">
							<h4>批次详情</h4>
						</div>
						<div class="result-summary">
							<div>批次号：<b>{batchDetail.batch.batch_no}</b></div>
							<div>ID：<span style="font-family:monospace">{batchDetail.batch.id}</span></div>
							<div>来源：{batchDetail.batch.source}</div>
							<div>导入人：{batchDetail.batch.import_by_name}（{batchDetail.batch.import_by}）</div>
							<div>总数：{batchDetail.batch.total_count}</div>
							<div class="ok">成功：{batchDetail.batch.success_count}</div>
							<div class="fail">失败：{batchDetail.batch.fail_count}</div>
							<div>创建：{formatTime(batchDetail.batch.created_at)}</div>
						</div>

						<h5 style="margin:18px 0 10px">导入逐条记录</h5>
						<table class="mini">
							<thead>
								<tr>
									<th>行</th><th>编号</th><th>状态</th><th>重复</th><th>冲突</th>
									<th>失败原因</th><th>计划单ID</th>
								</tr>
							</thead>
							<tbody>
								{#each batchDetail.records as r}
									<tr class:fail-row={!r.success}>
										<td>{r.row_no}</td>
										<td>{r.plan_no}</td>
										<td>{#if r.success}<span class="ok-badge">成功</span>{:else}<span class="fail-badge">失败</span>{/if}</td>
										<td>{r.is_duplicate ? '是' : '否'}</td>
										<td>{r.is_conflict ? '已拦截' : '-'}</td>
										<td style="color:#b91c1c">{r.error_message || '-'}</td>
										<td>
											{#if r.plan_id}
												<a href="/plan/{r.plan_id}" class="plan-no">{r.plan_id.slice(0,8)}...</a>
											{:else}-{/if}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>

						{#if batchDetail.exceptions?.length}
							<h5 style="margin:20px 0 10px">本批次异常记录</h5>
							<table class="mini">
								<thead>
									<tr><th>异常类型</th><th>描述</th><th>触发人</th><th>状态</th><th>时间</th></tr>
								</thead>
								<tbody>
									{#each batchDetail.exceptions as e}
										<tr class="fail-row">
											<td><span class="ex-tag">{e.exception_type_display}</span></td>
											<td style="max-width:420px">{e.description}</td>
											<td>{e.operator_name}</td>
											<td>
											{#if e.resolved}已处理{:else}<span class="unresolved">未处理</span>{/if}
										</td>
											<td>{formatTime(e.created_at)}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						{/if}
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.batch-page { background: #fff; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); overflow: hidden; }
	.tabs { display: flex; padding: 0 20px; border-bottom: 2px solid #f1f5f9; background: #fafbfc; }
	.tabs button {
		background: none; border: none; padding: 14px 24px; font-size: 14px;
		color: #64748b; border-bottom: 2px solid transparent;
		margin-bottom: -2px; font-weight: 500;
	}
	.tabs button:hover { color: #2563eb; }
	.tabs button.act { color: #2563eb; border-bottom-color: #2563eb; }
	.tab-content { padding: 28px; }
	.panel { }
	.panel-head {
		display: flex; justify-content: space-between; align-items: center;
		margin-bottom: 18px; flex-wrap: wrap; gap: 12px;
	}
	.panel-head h3 { font-size: 18px; color: #1e3a8a; }
	.user-tag { font-size: 13px; color: #64748b; }
	.import-config {
		display: flex; gap: 16px; align-items: flex-end;
		background: #f8fafc; padding: 14px 18px;
		border-radius: 8px; margin-bottom: 16px; flex-wrap: wrap;
	}
	.field { display: flex; flex-direction: column; gap: 4px; }
	.field label { font-size: 12px; color: #64748b; }
	.field.cb { flex-direction: row; align-items: center; gap: 8px; padding-bottom: 6px; font-size: 13px; color: #374151; }
	.btn-default {
		background: #fff; border: 1px solid #d1d5db; color: #374151;
		padding: 8px 16px; border-radius: 6px; font-size: 13px; height: 38px;
	}
	.btn-default:hover { border-color: #2563eb; color: #2563eb; }
	.btn-primary {
		background: #2563eb; border: 1px solid #2563eb; color: #fff;
		padding: 10px 24px; border-radius: 6px; font-size: 14px; font-weight: 500;
	}
	.btn-primary:hover { background: #1d4ed8; }
	.btn-primary:disabled { opacity: 0.5; }
	.table-box {
		border: 1px solid #e5e7eb; border-radius: 8px; overflow: auto;
		max-height: 520px; margin-bottom: 12px;
	}
	table.mini { font-size: 13px; min-width: 100%; }
	table.mini th { font-size: 12px; padding: 8px 10px; background: #f3f4f6; white-space: nowrap; }
	table.mini td { padding: 6px 8px; }
	table.mini td input { width: 100%; padding: 6px 8px; font-size: 13px; border: 1px solid #e5e7eb; border-radius: 4px; min-width: 120px; }
	table.mini td.err input { border-color: #ef4444; background: #fef2f2; }
	.x-btn {
		background: #fee2e2; color: #b91c1c;
		border: 1px solid #fecaca; width: 28px; height: 28px;
		border-radius: 6px; font-size: 16px; line-height: 1;
	}
	.x-btn:disabled { opacity: 0.3; }
	.row-error {
		background: #fef2f2 !important; color: #b91c1c;
		font-size: 12px; text-align: left !important; padding: 8px 12px !important;
	}
	.add-row {
		display: block; width: 100%; padding: 10px; background: #f8fafc;
		border: none; border-top: 1px solid #e5e7eb;
		color: #2563eb; font-size: 13px; font-weight: 500;
	}
	.add-row:hover { background: #eff6ff; }
	.footbar {
		display: flex; justify-content: space-between; align-items: center;
		margin-top: 18px; gap: 12px; flex-wrap: wrap;
	}
	.hint { font-size: 13px; color: #64748b; flex: 1; }

	.result-block {
		margin-top: 24px; padding: 20px;
		background: #f0fdf4; border: 1px solid #86efac; border-radius: 10px;
	}
	.result-head {
		display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;
	}
	.result-head h4 { font-size: 16px; color: #14532d; }
	.link-btn {
		background: none; border: none; color: #2563eb; font-size: 13px; padding: 0;
	}
	.link-btn:hover { text-decoration: underline; }
	.result-summary {
		display: flex; gap: 20px; flex-wrap: wrap;
		padding: 12px 16px; background: #fff;
		border-radius: 8px; margin-bottom: 16px;
		font-size: 13px; color: #374151;
	}
	.result-summary .ok { color: #059669; font-weight: 600; }
	.result-summary .fail { color: #dc2626; font-weight: 600; }
	.ok-badge { background: #dcfce7; color: #166534; padding: 2px 10px; border-radius: 10px; font-size: 12px; font-weight: 500; }
	.fail-badge { background: #fee2e2; color: #991b1b; padding: 2px 10px; border-radius: 10px; font-size: 12px; font-weight: 500; }
	.fail-row { background: #fff7ed; }
	.ex-tag {
		display: inline-block; padding: 2px 10px; border-radius: 10px;
		background: #fef2f2; color: #b91c1c; font-size: 12px;
	}

	.config-row {
		display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap;
		margin-bottom: 14px;
	}
	.config-row input, .config-row select { min-width: 260px; padding: 8px 12px; }
	.plan-ref {
		display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
		padding: 4px;
	}
	.plan-no {
		font-family: 'SFMono-Regular', monospace;
		font-weight: 600; color: #1e40af;
	}
	.plan-name { color: #374151; }
	.fetch-row { display: flex; gap: 6px; flex-wrap: wrap; }
	.fetch-row input { padding: 6px 8px; font-size: 12px; }
	.mini-btn {
		background: #f1f5f9; border: 1px solid #cbd5e1;
		padding: 6px 10px; border-radius: 4px; font-size: 12px; color: #475569;
		white-space: nowrap;
	}
	.mini-btn:hover { border-color: #2563eb; color: #2563eb; }
	.mini-btn.primary {
		background: #2563eb; border-color: #1d4ed8; color: #fff;
	}
	.mini-btn.primary:hover { background: #1d4ed8; color: #fff; }

	.form-grid.small {
		display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 14px; margin-top: 14px; padding: 16px;
		background: #f8fafc; border-radius: 8px;
	}
	.form-grid .field.full { grid-column: 1 / -1; }
	.form-grid textarea { min-height: 54px; padding: 8px 10px; font-size: 13px; }
	.evidence-row { display: flex; gap: 6px; margin-bottom: 6px; }
	.evidence-row textarea { flex: 1; }
	.empty { padding: 30px; text-align: center; color: #94a3b8; }
	.status-tag {
		display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: 12px; font-weight: 500;
	}
	.unresolved { color: #dc2626; font-weight: 500; }

	.role-block {
		background: #fef2f2; border: 1px solid #fca5a5;
		padding: 18px 22px; border-radius: 10px;
		color: #991b1b; font-size: 14px; line-height: 1.7;
	}
	.blocked-row { background: #fff7ed; opacity: 0.85; }
	.blocked-row input[type=checkbox]:disabled { cursor: not-allowed; opacity: 0.45; }
	.row-block-tip {
		margin-top: 6px; font-size: 12px; color: #92400e;
		background: #fef3c7; padding: 4px 10px;
		border-radius: 6px; border: 1px solid #fde68a;
	}
	.err-type-tag {
		display: inline-block; padding: 2px 10px; border-radius: 10px;
		font-size: 12px; font-weight: 500;
		background: #fee2e2; color: #991b1b; border: 1px solid #fecaca;
	}
</style>
