<script lang="ts">
	import { api } from '$lib/api';
	import LedgerImport from '$lib/components/LedgerImport.svelte';
	import type { LedgerBatch, LedgerBatchDetail, LedgerMapping } from '$lib/types';
	import { onMount } from 'svelte';
	import { ArrowLeft, Database, AlertTriangle, FileDiff } from '@lucide/svelte';

	let batches = $state<LedgerBatch[]>([]);
	let selectedBatch = $state<LedgerBatch | null>(null);
	let selectedMappings = $state<LedgerMapping[]>([]);
	let loading = $state(true);
	let backfilling = $state(false);

	onMount(fetchBatches);

	async function fetchBatches() {
		loading = true;
		try {
			batches = await api.ledger.batches();
		} catch {
			// ignore
		} finally {
			loading = false;
		}
	}

	async function viewBatchDetail(batchId: string) {
		try {
			const [batch, mappings] = await Promise.all([
				api.ledger.batchDetail(batchId),
				api.ledger.batchMappings(batchId)
			]);
			selectedBatch = batch;
			selectedMappings = mappings;
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '加载详情失败');
		}
	}

	async function handleBackfill() {
		if (!selectedBatch) return;
		if (!confirm(`确认回填批次 ${selectedBatch.batchNo}？将检测冲突和差异。`)) return;
		backfilling = true;
		try {
			const result = await api.ledger.backfill(selectedBatch.batchNo, []);
			alert(`回填完成：总计 ${result.total}，成功 ${result.success}，失败 ${result.failed}`);
			await fetchBatches();
			await viewBatchDetail(selectedBatch.id);
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '回填失败');
		} finally {
			backfilling = false;
		}
	}

	function formatDate(d: string): string {
		return d ? new Date(d).toLocaleString('zh-CN') : '-';
	}
</script>

<div class="max-w-6xl mx-auto">
	<div class="mb-6">
		<h2 class="text-xl font-bold text-primary">离线台账管理</h2>
		<p class="text-sm text-surface-muted mt-1">导入离线台账数据、对比差异、处理冲突</p>
	</div>

	<LedgerImport onImported={fetchBatches} />

	<div class="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
		<div class="card">
			<h3 class="text-base font-semibold text-primary mb-4">导入批次列表</h3>
			{#if loading}
				<div class="text-center text-surface-muted py-8">加载中...</div>
			{:else if batches.length === 0}
				<div class="text-center text-surface-muted py-8">暂无导入批次</div>
			{:else}
				<div class="space-y-2">
					{#each batches as batch (batch.id)}
						<button
							onclick={() => viewBatchDetail(batch.id)}
							class="w-full text-left p-3 rounded-btn border border-surface-border hover:border-primary/30 hover:bg-surface-bg/50 transition-colors {selectedBatch?.id === batch.id ? 'border-primary/40 bg-primary/5' : ''}"
						>
							<div class="flex items-center justify-between">
								<div class="flex items-center gap-2">
									<Database size={14} class="text-primary" />
									<span class="text-sm font-medium text-primary">{batch.batchNo}</span>
								</div>
								<span class="text-xs text-surface-muted">{formatDate(batch.importedAt)}</span>
							</div>
							<div class="flex items-center gap-4 mt-2 text-xs text-surface-muted">
								<span>来源: {batch.source}</span>
								<span>记录: {batch.recordCount}</span>
								{#if batch.conflictCount > 0}
									<span class="text-accent">冲突: {batch.conflictCount}</span>
								{/if}
								{#if batch.differenceCount > 0}
									<span class="text-status-pending">差异: {batch.differenceCount}</span>
								{/if}
							</div>
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<div>
			{#if selectedBatch}
				<div class="card">
					<div class="flex items-center justify-between mb-4">
						<h3 class="text-base font-semibold text-primary">批次详情</h3>
						<button
							onclick={handleBackfill}
							disabled={backfilling}
							class="btn-primary text-xs px-3 py-1.5"
						>
							{backfilling ? '回填中...' : '执行回填'}
						</button>
					</div>

					<div class="grid grid-cols-3 gap-3 text-sm mb-5">
						<div>
							<span class="text-surface-muted">批次号</span>
							<p class="font-medium text-primary mt-0.5">{selectedBatch.batchNo}</p>
						</div>
						<div>
							<span class="text-surface-muted">记录数</span>
							<p class="font-medium text-surface-text mt-0.5">{selectedBatch.recordCount}</p>
						</div>
						<div>
							<span class="text-surface-muted">来源</span>
							<p class="font-medium text-surface-text mt-0.5">{selectedBatch.source}</p>
						</div>
					</div>

					{#if selectedMappings.length > 0}
						<div class="mb-5">
							<div class="flex items-center gap-2 mb-3">
								<FileDiff size={16} class="text-status-pending" />
								<h4 class="text-sm font-semibold text-surface-text">台账映射 ({selectedMappings.length})</h4>
							</div>
							<div class="space-y-2 max-h-48 overflow-y-auto">
								{#each selectedMappings as mapping (mapping.id)}
									<div class="bg-surface-bg border border-surface-border rounded-btn px-3 py-2 text-xs">
										<div class="flex items-center gap-2">
											<span class="font-medium text-primary">{mapping.checkId}</span>
										</div>
										<p class="text-surface-muted mt-0.5">
											离线数据: <span class="text-surface-text">{mapping.offlineData}</span>
										</p>
										{#if mapping.differenceNote}
											<p class="text-accent mt-0.5">差异: {mapping.differenceNote}</p>
										{/if}
									</div>
								{/each}
							</div>
						</div>
					{/if}

					{#if selectedBatch.conflictCount > 0}
						<div>
							<div class="flex items-center gap-2 mb-3">
								<AlertTriangle size={16} class="text-accent" />
								<h4 class="text-sm font-semibold text-accent">存在冲突 ({selectedBatch.conflictCount})</h4>
							</div>
							<p class="text-xs text-surface-muted">请检查台账映射中的重复记录或数据冲突</p>
						</div>
					{/if}

					{#if selectedMappings.length === 0 && selectedBatch.conflictCount === 0}
						<div class="text-center text-surface-muted text-sm py-6">无台账映射数据</div>
					{/if}
				</div>
			{:else}
				<div class="card text-center py-12">
					<Database size={32} class="text-surface-border mx-auto mb-3" />
					<p class="text-surface-muted text-sm">选择左侧批次查看详情</p>
				</div>
			{/if}
		</div>
	</div>
</div>
