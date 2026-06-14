<script lang="ts">
	import type { Attachment, Role, CheckStatus } from '$lib/types';
	import { ATTACHMENT_CATEGORY_LABELS } from '$lib/types';
	import { api } from '$lib/api';
	import { Upload, Trash2, FileText } from '@lucide/svelte';

	let {
		attachments,
		checkId,
		role,
		userId,
		status,
		currentHandlerId,
		currentHandlerRole,
		onChange
	}: {
		attachments: Attachment[];
		checkId: string;
		role: Role;
		userId: string;
		status: CheckStatus;
		currentHandlerId: string;
		currentHandlerRole: Role;
		onChange: () => void;
	} = $props();

	let uploading = $state(false);
	let selectedCategory = $state<Attachment['category']>('registration_evidence');

	const isHandler = $derived(currentHandlerId === userId);

	const availableCategories = $derived(() => {
		const cats: Array<{ value: Attachment['category']; label: string }> = [];
		if (isHandler && status === 'pending_correction' && role === 'advisor' && currentHandlerRole === 'advisor') {
			cats.push({ value: 'abnormal_material', label: ATTACHMENT_CATEGORY_LABELS.abnormal_material });
			cats.push({ value: 'registration_evidence', label: ATTACHMENT_CATEGORY_LABELS.registration_evidence });
		} else if (isHandler && status === 'under_review' && role === 'compliance' && currentHandlerRole === 'compliance') {
			cats.push({ value: 'review_evidence', label: ATTACHMENT_CATEGORY_LABELS.review_evidence });
		} else if (isHandler && status === 'under_review' && role === 'manager' && currentHandlerRole === 'manager') {
			cats.push({ value: 'confirm_evidence', label: ATTACHMENT_CATEGORY_LABELS.confirm_evidence });
		}
		return cats;
	});

	const canUpload = $derived(availableCategories().length > 0);
	const canDelete = $derived(isHandler && status === 'pending_correction' && role === 'advisor' && currentHandlerRole === 'advisor');

	$effect(() => {
		if (availableCategories().length > 0) {
			selectedCategory = availableCategories()[0].value;
		}
	});

	function formatSize(bytes: number): string {
		if (bytes < 1024) return bytes + ' B';
		if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
		return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
	}

	async function handleUpload(e: Event) {
		const input = e.target as HTMLInputElement;
		if (!input.files?.length) return;
		uploading = true;
		try {
			for (const file of Array.from(input.files)) {
				await api.attachments.create({
					checkId,
					fileName: file.name,
					fileType: file.type || 'application/octet-stream',
					fileSize: file.size,
					filePath: `/uploads/${checkId}/${file.name}`,
					category: selectedCategory
				});
			}
			onChange();
		} catch (err: unknown) {
			alert(err instanceof Error ? err.message : '上传失败');
		} finally {
			uploading = false;
			input.value = '';
		}
	}

	async function handleDelete(id: string) {
		if (!confirm('确定删除此附件？')) return;
		try {
			await api.attachments.delete(id);
			onChange();
		} catch (err: unknown) {
			alert(err instanceof Error ? err.message : '删除失败');
		}
	}
</script>

<div class="space-y-3">
	<div class="flex items-center justify-between">
		<h4 class="text-sm font-medium text-surface-text">附件列表</h4>
		{#if canUpload}
			<div class="flex items-center gap-2">
				<select
					bind:value={selectedCategory}
					class="text-xs border border-surface-border rounded-btn px-2 py-1 bg-white"
				>
					{#each availableCategories() as cat (cat.value)}
						<option value={cat.value}>{cat.label}</option>
					{/each}
				</select>
				<label class="btn-primary inline-flex items-center gap-1.5 cursor-pointer text-xs px-3 py-1.5">
					<Upload size={14} />
					上传
					<input type="file" multiple class="hidden" onchange={handleUpload} disabled={uploading} />
				</label>
			</div>
		{/if}
	</div>

	{#if attachments.length === 0}
		<div class="text-center text-surface-muted text-sm py-4">暂无附件</div>
	{:else}
		<div class="space-y-2">
			{#each attachments as att (att.id)}
				<div class="flex items-center gap-3 px-3 py-2 bg-surface-bg rounded-btn text-sm">
					<FileText size={16} class="text-primary shrink-0" />
					<div class="flex-1 min-w-0">
						<p class="truncate text-surface-text">{att.fileName}</p>
						<p class="text-xs text-surface-muted">
							{ATTACHMENT_CATEGORY_LABELS[att.category]} · {formatSize(att.fileSize)} · {att.uploadedBy}
						</p>
					</div>
					{#if canDelete}
						<button
							onclick={() => handleDelete(att.id)}
							class="text-surface-muted hover:text-red-500 transition-colors"
						>
							<Trash2 size={14} />
						</button>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
