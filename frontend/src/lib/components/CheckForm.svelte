<script lang="ts">
	import type { CheckDetail, Role } from '$lib/types';

	let {
		detail,
		role,
		userId,
		onSubmit,
		onReview,
		onConfirm,
		onReturn
	}: {
		detail: CheckDetail;
		role: Role;
		userId: string;
		onSubmit: (data: { checkConclusion: string; supplementaryMaterials: string }) => void;
		onReview: (data: { opinion: string; passed: boolean }) => void;
		onConfirm: (data: { opinion: string; passed: boolean }) => void;
		onReturn: (reason: string) => void;
	} = $props();

	let checkConclusion = $state(detail.registrationForm?.checkConclusion || '');
	let supplementaryMaterials = $state(detail.registrationForm?.supplementaryMaterials || '');
	let reviewOpinion = $state(detail.reviewForm?.reviewOpinion || '');
	let confirmOpinion = $state(detail.confirmForm?.confirmOpinion || '');
	let returnReason = $state('');
	let submitting = $state(false);

	const isHandler = $derived(detail.currentHandlerId === userId);

	const canEditRegistration = $derived(
		isHandler && role === 'advisor' && detail.status === 'pending_correction' && detail.currentHandlerRole === 'advisor'
	);
	const canEditReview = $derived(
		isHandler && role === 'compliance' && detail.status === 'under_review' && detail.currentHandlerRole === 'compliance'
	);
	const canEditConfirm = $derived(
		isHandler && role === 'manager' && detail.status === 'under_review' && detail.currentHandlerRole === 'manager' && detail.reviewForm?.passed === true
	);
	const canReturn = $derived(
		(isHandler && role === 'compliance' && detail.currentHandlerRole === 'compliance' && detail.status === 'under_review') ||
		(isHandler && role === 'manager' && detail.currentHandlerRole === 'manager' && detail.status === 'under_review')
	);

	async function handleSubmit() {
		if (!checkConclusion.trim()) return;
		submitting = true;
		try { await onSubmit({ checkConclusion, supplementaryMaterials }); } finally { submitting = false; }
	}

	async function handleReview(passed: boolean) {
		submitting = true;
		try { await onReview({ opinion: reviewOpinion, passed }); } finally { submitting = false; }
	}

	async function handleConfirm(passed: boolean) {
		submitting = true;
		try { await onConfirm({ opinion: confirmOpinion, passed }); } finally { submitting = false; }
	}

	async function handleReturn() {
		if (!returnReason.trim()) return;
		submitting = true;
		try { await onReturn(returnReason); } finally { submitting = false; }
	}
</script>

<div class="space-y-6">
	<section class="card">
		<h3 class="text-base font-semibold text-primary mb-4">核查登记</h3>
		<div class="space-y-4">
			<div>
				<label for="f-checkConclusion" class="block text-sm font-medium text-surface-text mb-1">
					核查结论 <span class="text-red-500">*</span>
				</label>
				<textarea
					id="f-checkConclusion"
					bind:value={checkConclusion}
					disabled={!canEditRegistration}
					rows={3}
					class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:bg-gray-50 disabled:text-surface-muted"
					placeholder="请填写核查结论..."
				></textarea>
			</div>
			<div>
				<label for="f-supplementary" class="block text-sm font-medium text-surface-text mb-1">补充材料说明</label>
				<textarea
					id="f-supplementary"
					bind:value={supplementaryMaterials}
					disabled={!canEditRegistration}
					rows={2}
					class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:bg-gray-50 disabled:text-surface-muted"
					placeholder="补充材料说明..."
				></textarea>
			</div>
			{#if canEditRegistration}
				<div class="flex justify-end">
					<button onclick={handleSubmit} disabled={submitting || !checkConclusion.trim()} class="btn-primary">
						{submitting ? '提交中...' : '提交核查'}
					</button>
				</div>
			{/if}
			{#if detail.registrationForm?.submittedAt}
				<div class="text-xs text-surface-muted mt-2">
					提交人：{detail.registrationForm.submittedBy} | 提交时间：{detail.registrationForm.submittedAt}
				</div>
			{/if}
		</div>
	</section>

	{#if detail.status !== 'pending_correction' || role !== 'advisor'}
		<section class="card">
			<h3 class="text-base font-semibold text-primary mb-4">处置复核</h3>
			<div class="space-y-4">
				<div>
					<label for="f-reviewOpinion" class="block text-sm font-medium text-surface-text mb-1">复核意见</label>
					<textarea
						id="f-reviewOpinion"
						bind:value={reviewOpinion}
						disabled={!canEditReview}
						rows={3}
						class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:bg-gray-50 disabled:text-surface-muted"
						placeholder="请填写复核意见..."
					></textarea>
				</div>
				{#if canEditReview}
					<div class="flex justify-end gap-3">
						<button onclick={() => handleReturn()} disabled={submitting} class="btn-secondary">
							退回补正
						</button>
						<button onclick={() => handleReview(false)} disabled={submitting} class="btn-danger">
							复核不通过
						</button>
						<button onclick={() => handleReview(true)} disabled={submitting} class="btn-primary">
							复核通过
						</button>
					</div>
				{/if}
				{#if detail.reviewForm?.reviewedAt}
					<div class="text-xs text-surface-muted mt-2">
						复核人：{detail.reviewForm.reviewedBy} | 复核时间：{detail.reviewForm.reviewedAt} | 结果：{detail.reviewForm.passed ? '通过' : '不通过'}
					</div>
				{/if}
			</div>
		</section>
	{/if}

	{#if detail.reviewForm?.passed && (detail.status === 'under_review' || detail.status === 'completed')}
		<section class="card">
			<h3 class="text-base font-semibold text-primary mb-4">处置确认</h3>
			<div class="space-y-4">
				<div>
					<label for="f-confirmOpinion" class="block text-sm font-medium text-surface-text mb-1">确认意见</label>
					<textarea
						id="f-confirmOpinion"
						bind:value={confirmOpinion}
						disabled={!canEditConfirm}
						rows={3}
						class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:bg-gray-50 disabled:text-surface-muted"
						placeholder="请填写确认意见..."
					></textarea>
				</div>
				{#if canEditConfirm}
					<div class="flex justify-end gap-3">
						<button onclick={() => handleReturn()} disabled={submitting} class="btn-secondary">
							退回补正
						</button>
						<button onclick={() => handleConfirm(false)} disabled={submitting} class="btn-danger">
							确认不通过
						</button>
						<button onclick={() => handleConfirm(true)} disabled={submitting} class="btn-primary">
							确认通过
						</button>
					</div>
				{/if}
				{#if detail.confirmForm?.confirmedAt}
					<div class="text-xs text-surface-muted mt-2">
						确认人：{detail.confirmForm.confirmedBy} | 确认时间：{detail.confirmForm.confirmedAt} | 结果：{detail.confirmForm.passed ? '通过' : '不通过'}
					</div>
				{/if}
			</div>
		</section>
	{/if}

	{#if canReturn && !canEditReview && !canEditConfirm}
		<section class="card border-accent/30">
			<h3 class="text-base font-semibold text-accent mb-4">退回补正</h3>
			<div class="space-y-4">
				<div>
					<label for="f-returnReason" class="block text-sm font-medium text-surface-text mb-1">
						退回原因 <span class="text-red-500">*</span>
					</label>
					<textarea
						id="f-returnReason"
						bind:value={returnReason}
						rows={2}
						class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent"
						placeholder="请填写退回原因..."
					></textarea>
				</div>
				<div class="flex justify-end">
					<button onclick={handleReturn} disabled={submitting || !returnReason.trim()} class="btn-secondary border-accent text-accent hover:bg-accent/10">
						退回补正
					</button>
				</div>
			</div>
		</section>
	{/if}
</div>
