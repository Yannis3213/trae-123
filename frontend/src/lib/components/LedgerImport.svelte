<script lang="ts">
	import { api } from '$lib/api';
	import { Upload, Plus, Trash2 } from '@lucide/svelte';

	let { onImported }: { onImported: () => void } = $props();

	let uploading = $state(false);
	let error = $state('');
	let batchNo = $state('');
	let source = $state('');
	let records = $state<Array<{ checkId: string; offlineData: string; differenceNote: string }>>([
		{ checkId: '', offlineData: '', differenceNote: '' }
	]);

	function addRecord() {
		records = [...records, { checkId: '', offlineData: '', differenceNote: '' }];
	}

	function removeRecord(index: number) {
		records = records.filter((_, i) => i !== index);
	}

	async function handleImport() {
		if (!batchNo.trim() || !source.trim()) {
			error = '请填写批次号和数据来源';
			return;
		}
		const validRecords = records.filter(r => r.checkId.trim() && r.offlineData.trim());
		if (validRecords.length === 0) {
			error = '请至少添加一条有效记录';
			return;
		}

		uploading = true;
		error = '';
		try {
			const result = await api.ledger.import({
				batchNo,
				source,
				records: validRecords.map(r => ({
					checkId: r.checkId,
					offlineData: r.offlineData,
					differenceNote: r.differenceNote || undefined
				}))
			});
			alert(`导入成功！批次号: ${result.batch.batchNo}，冲突 ${result.conflicts.length} 条，差异 ${result.differences.length} 条`);
			batchNo = '';
			source = '';
			records = [{ checkId: '', offlineData: '', differenceNote: '' }];
			onImported();
		} catch (err: unknown) {
			error = err instanceof Error ? err.message : '导入失败';
		} finally {
			uploading = false;
		}
	}
</script>

<div class="card">
	<h3 class="text-base font-semibold text-primary mb-4">导入台账数据</h3>
	<div class="space-y-3">
		<div class="grid grid-cols-2 gap-3">
			<div>
				<label class="block text-sm font-medium text-surface-text mb-1">批次号 <span class="text-red-500">*</span></label>
				<input
					type="text"
					bind:value={batchNo}
					class="w-full border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
					placeholder="例如: BATCH-2026-001"
				/>
			</div>
			<div>
				<label class="block text-sm font-medium text-surface-text mb-1">数据来源 <span class="text-red-500">*</span></label>
				<input
					type="text"
					bind:value={source}
					class="w-full border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
					placeholder="例如: 线下Excel台账"
				/>
			</div>
		</div>

		<div>
			<div class="flex items-center justify-between mb-2">
				<label class="text-sm font-medium text-surface-text">台账记录</label>
				<button onclick={addRecord} class="text-xs text-primary hover:underline inline-flex items-center gap-1">
					<Plus size={12} /> 添加记录
				</button>
			</div>
			<div class="space-y-2">
				{#each records as record, i (i)}
					<div class="flex items-center gap-2">
						<input
							type="text"
							bind:value={record.checkId}
							class="flex-1 border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
							placeholder="核查单ID"
						/>
						<input
							type="text"
							bind:value={record.offlineData}
							class="flex-1 border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
							placeholder="离线数据"
						/>
						<input
							type="text"
							bind:value={record.differenceNote}
							class="flex-1 border border-surface-border rounded-btn px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
							placeholder="差异说明(可选)"
						/>
						{#if records.length > 1}
							<button onclick={() => removeRecord(i)} class="text-red-400 hover:text-red-600 p-1">
								<Trash2 size={14} />
							</button>
						{/if}
					</div>
				{/each}
			</div>
		</div>

		<div class="flex items-center gap-3">
			<button
				onclick={handleImport}
				disabled={uploading}
				class="btn-primary inline-flex items-center gap-2"
				class:opacity-50={uploading}
			>
				<Upload size={16} />
				{uploading ? '导入中...' : '导入台账数据'}
			</button>
		</div>
	</div>

	{#if error}
		<p class="text-red-600 text-sm mt-2">{error}</p>
	{/if}
</div>
