<script lang="ts">
	import { api } from '$lib/api';
	import { batchStore, currentRole, authStore } from '$lib/stores';
	import BatchResultView from '$lib/components/BatchResult.svelte';
	import type { Check, BatchResult as BatchResultType, CheckStatus } from '$lib/types';
	import { STATUS_LABELS } from '$lib/types';
	import { onMount } from 'svelte';
	import { Play, RefreshCw, ListChecks } from '@lucide/svelte';

	type BatchOpType = 'submit' | 'review' | 'confirm';

	let opType = $state<BatchOpType>('submit');
	let checkIds = $state('');
	let opinion = $state('');
	let passed = $state(true);
	let loading = $state(false);
	let checks = $state<Check[]>([]);
	let selectedFromList = $state<Set<string>>(new Set());
	let mode = $state<'manual' | 'select'>('select');

	onMount(fetchAvailableChecks);

	$effect(() => {
		$currentRole;
		selectedFromList = new Set();
		batchStore.reset();
		fetchAvailableChecks();
	});

	$effect(() => {
		opType;
		selectedFromList = new Set();
		batchStore.reset();
		fetchAvailableChecks();
	});

	const eligibleChecks = $derived(() => {
		const userId = $authStore.user?.id;
		if (!userId) return [];
		let list = checks.filter(c => c.currentHandlerId === userId && c.currentHandlerRole === $currentRole);
		if (opType === 'submit') list = list.filter(c => c.status === 'pending_correction');
		if (opType === 'review') list = list.filter(c => c.status === 'under_review');
		if (opType === 'confirm') list = list.filter(c => c.status === 'under_review' && c.reviewPassed === 1);
		return list;
	});

	async function fetchAvailableChecks() {
		try {
			let status: CheckStatus | undefined;
			if (opType === 'submit') status = 'pending_correction';
			else if (opType === 'review' || opType === 'confirm') status = 'under_review';
			const res = await api.checks.list({ status, role: $currentRole ?? undefined, page: 1, size: 100 });
			checks = res.data;
		} catch {
			// ignore
		}
	}

	function getSelectedChecks(): Check[] {
		const list = eligibleChecks();
		if (mode === 'select') {
			return list.filter(c => selectedFromList.has(c.id));
		}
		const ids = checkIds
			.split(/[\n,;，；]/)
			.map(s => s.trim())
			.filter(Boolean);
		return list.filter(c => ids.includes(c.id));
	}

	async function execute() {
		const selected = getSelectedChecks();
		if (selected.length === 0) {
			alert('请选择或输入核查单号');
			return;
		}

		loading = true;
		batchStore.setLoading(true);
		try {
			let result: BatchResultType;
			if (opType === 'submit') {
				result = await api.batch.submit(selected.map(c => ({
					checkId: c.id,
					version: c.version,
					checkConclusion: c.checkConclusion || '批量提交',
					supplementaryMaterials: c.supplementaryMaterials || ''
				})));
			} else if (opType === 'review') {
				result = await api.batch.review(selected.map(c => ({
					checkId: c.id,
					version: c.version,
					reviewOpinion: opinion,
					passed: passed
				})));
			} else {
				result = await api.batch.confirm(selected.map(c => ({
					checkId: c.id,
					version: c.version,
					confirmOpinion: opinion,
					passed: passed
				})));
			}
			batchStore.setResult(result);
			await fetchAvailableChecks();
		} catch (e: unknown) {
			batchStore.setError(e instanceof Error ? e.message : '操作失败');
		} finally {
			loading = false;
		}
	}

	async function retryFailed(failedIds: string[]) {
		const failedChecks = checks.filter(c => failedIds.includes(c.id));
		if (failedChecks.length === 0) return;

		loading = true;
		batchStore.setLoading(true);
		try {
			let result: BatchResultType;
			if (opType === 'submit') {
				result = await api.batch.submit(failedChecks.map(c => ({
					checkId: c.id,
					version: c.version,
					checkConclusion: c.checkConclusion || '批量提交',
					supplementaryMaterials: c.supplementaryMaterials || ''
				})));
			} else if (opType === 'review') {
				result = await api.batch.review(failedChecks.map(c => ({
					checkId: c.id,
					version: c.version,
					reviewOpinion: opinion,
					passed: passed
				})));
			} else {
				result = await api.batch.confirm(failedChecks.map(c => ({
					checkId: c.id,
					version: c.version,
					confirmOpinion: opinion,
					passed: passed
				})));
			}
			batchStore.setResult(result);
			await fetchAvailableChecks();
		} catch (e: unknown) {
			batchStore.setError(e instanceof Error ? e.message : '重试失败');
		} finally {
			loading = false;
		}
	}

	function toggleSelect(id: string) {
		const next = new Set(selectedFromList);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		selectedFromList = next;
	}

	const opLabels: Record<BatchOpType, string> = {
		submit: '批量提交',
		review: '批量复核',
		confirm: '批量确认'
	};
</script>

<div class="max-w-5xl mx-auto">
	<div class="mb-6">
		<h2 class="text-xl font-bold text-primary">批量处理</h2>
		<p class="text-sm text-surface-muted mt-1">批量提交、复核或确认核查单</p>
	</div>

	<div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
		<div class="lg:col-span-2 space-y-5">
			<div class="card">
				<h3 class="text-base font-semibold text-primary mb-4">操作配置</h3>
				<div class="space-y-4">
					<div>
						<label class="block text-sm font-medium text-surface-text mb-2">操作类型</label>
						<div class="flex gap-2">
							{#each Object.entries(opLabels) as [type, label]}
								<button
									onclick={() => (opType = type as BatchOpType)}
									class="px-4 py-2 rounded-btn text-sm font-medium transition-colors {opType === type
										? 'bg-primary text-white'
										: 'bg-surface-bg text-surface-text hover:bg-surface-border'}"
								>
									{label}
								</button>
							{/each}
						</div>
					</div>

					<div>
						<label class="block text-sm font-medium text-surface-text mb-2">选择方式</label>
						<div class="flex gap-2">
							<button
								onclick={() => (mode = 'select')}
								class="px-3 py-1.5 rounded-btn text-sm transition-colors {mode === 'select'
									? 'bg-primary text-white'
									: 'bg-surface-bg text-surface-text'}"
							>
								从列表选择
							</button>
							<button
								onclick={() => (mode = 'manual')}
								class="px-3 py-1.5 rounded-btn text-sm transition-colors {mode === 'manual'
									? 'bg-primary text-white'
									: 'bg-surface-bg text-surface-text'}"
							>
								手动输入
							</button>
						</div>
					</div>

					{#if mode === 'manual'}
						<div>
							<label class="block text-sm font-medium text-surface-text mb-1">核查单号（每行一个，或逗号分隔）</label>
							<textarea
								bind:value={checkIds}
								rows={4}
								class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
								placeholder="CHK-001&#10;CHK-002&#10;CHK-003"
							></textarea>
						</div>
					{:else}
						<div>
							<label class="block text-sm font-medium text-surface-text mb-2">
								可用的核查单
								{#if selectedFromList.size > 0}
									<span class="text-primary">（已选 {selectedFromList.size} 项）</span>
								{/if}
							</label>
							<div class="border border-surface-border rounded-btn max-h-64 overflow-y-auto">
								{#if eligibleChecks().length === 0}
									<div class="py-6 text-center text-surface-muted text-sm">暂无可操作的核查单</div>
								{:else}
									{#each eligibleChecks() as check (check.id)}
										<label
											class="flex items-center gap-3 px-4 py-2.5 border-b border-surface-border last:border-b-0 hover:bg-surface-bg cursor-pointer text-sm"
										>
											<input
												type="checkbox"
												checked={selectedFromList.has(check.id)}
												onchange={() => toggleSelect(check.id)}
												class="rounded border-surface-border"
											/>
											<span class="font-medium text-primary">{check.id}</span>
											<span class="text-surface-muted">{check.customerName}</span>
											<span class="text-surface-muted text-xs">{check.abnormalType}</span>
											<span class="text-surface-muted text-xs ml-auto">v{check.version}</span>
										</label>
									{/each}
								{/if}
							</div>
						</div>
					{/if}

					{#if opType !== 'submit'}
						<div>
							<label class="block text-sm font-medium text-surface-text mb-1">
								{opType === 'review' ? '复核' : '确认'}意见
							</label>
							<textarea
								bind:value={opinion}
								rows={2}
								class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
								placeholder="请输入意见..."
							></textarea>
						</div>
						<div>
							<label class="block text-sm font-medium text-surface-text mb-2">结果</label>
							<div class="flex gap-2">
								<button
									onclick={() => (passed = true)}
									class="px-4 py-1.5 rounded-btn text-sm {passed
										? 'bg-status-completed text-white'
										: 'bg-surface-bg text-surface-text'}"
								>
									通过
								</button>
								<button
									onclick={() => (passed = false)}
									class="px-4 py-1.5 rounded-btn text-sm {!passed
										? 'bg-red-600 text-white'
										: 'bg-surface-bg text-surface-text'}"
								>
									不通过
								</button>
							</div>
						</div>
					{/if}

					<div class="flex justify-end">
						<button
							onclick={execute}
							disabled={loading}
							class="btn-primary inline-flex items-center gap-2"
						>
							<Play size={16} />
							{loading ? '执行中...' : '执行批量操作'}
						</button>
					</div>
				</div>
			</div>

			{#if $batchStore.result}
				<div class="card">
					<h3 class="text-base font-semibold text-primary mb-4">批量结果</h3>
					<BatchResultView result={$batchStore.result} onRetry={retryFailed} />
				</div>
			{/if}

			{#if $batchStore.error}
				<div class="card border-red-300">
					<p class="text-red-600 text-sm">{$batchStore.error}</p>
				</div>
			{/if}
		</div>

		<div>
			<div class="card">
				<h3 class="text-base font-semibold text-primary mb-3">操作说明</h3>
				<div class="space-y-3 text-sm text-surface-muted">
					<div class="flex gap-2">
						<ListChecks size={16} class="text-primary shrink-0 mt-0.5" />
						<p><strong class="text-surface-text">批量提交</strong>：适用于理财顾问，将待补正状态的核查单批量提交至合规专员。</p>
					</div>
					<div class="flex gap-2">
						<ListChecks size={16} class="text-status-review shrink-0 mt-0.5" />
						<p><strong class="text-surface-text">批量复核</strong>：适用于合规专员，批量复核通过或退回核查单。</p>
					</div>
					<div class="flex gap-2">
						<ListChecks size={16} class="text-status-completed shrink-0 mt-0.5" />
						<p><strong class="text-surface-text">批量确认</strong>：适用于营业部经理，批量确认通过或退回核查单。</p>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
