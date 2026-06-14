<script lang="ts">
	import { page } from '$app/stores';
	import { api } from '$lib/api';
	import { authStore, currentRole } from '$lib/stores';
	import type { CheckDetail } from '$lib/types';
	import { STATUS_LABELS, ABNORMAL_CATEGORY_LABELS } from '$lib/types';
	import StatusBadge from '$lib/components/StatusBadge.svelte';
	import CheckForm from '$lib/components/CheckForm.svelte';
	import Timeline from '$lib/components/Timeline.svelte';
	import AttachmentList from '$lib/components/AttachmentList.svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { ArrowLeft, AlertTriangle } from '@lucide/svelte';

	let detail = $state<CheckDetail | null>(null);
	let loading = $state(true);
	let error = $state('');
	let actionLoading = $state(false);

	const id = $derived($page.params.id ?? '');

	onMount(() => { if (id) fetchDetail(); });

	$effect(() => {
		$currentRole;
		if (id) fetchDetail();
	});

	async function fetchDetail() {
		if (!id) return;
		loading = true;
		error = '';
		try {
			detail = await api.checks.getDetail(id);
		} catch (e: unknown) {
			error = e instanceof Error ? e.message : '加载失败';
		} finally {
			loading = false;
		}
	}

	async function handleSubmit(data: { checkConclusion: string; supplementaryMaterials: string }) {
		if (!detail) return;
		actionLoading = true;
		try {
			await api.checks.submit(id!, detail.version, data);
			await fetchDetail();
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '提交失败');
		} finally {
			actionLoading = false;
		}
	}

	async function handleReview(data: { opinion: string; passed: boolean }) {
		if (!detail) return;
		actionLoading = true;
		try {
			await api.checks.review(id!, detail.version, data);
			await fetchDetail();
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '操作失败');
		} finally {
			actionLoading = false;
		}
	}

	async function handleConfirm(data: { opinion: string; passed: boolean }) {
		if (!detail) return;
		actionLoading = true;
		try {
			await api.checks.confirm(id!, detail.version, data);
			await fetchDetail();
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '操作失败');
		} finally {
			actionLoading = false;
		}
	}

	async function handleReturn(reason: string) {
		if (!detail) return;
		actionLoading = true;
		try {
			await api.checks.returnCheck(id!, detail.version, { reason });
			await fetchDetail();
		} catch (e: unknown) {
			alert(e instanceof Error ? e.message : '操作失败');
		} finally {
			actionLoading = false;
		}
	}

	function formatAmount(n: number): string {
		return n.toLocaleString('zh-CN', { minimumFractionDigits: 2 });
	}

	function formatTime(t: string): string {
		return t ? new Date(t).toLocaleString('zh-CN') : '-';
	}
</script>

<div class="max-w-5xl mx-auto">
	<div class="flex items-center gap-3 mb-6">
		<button
			onclick={() => goto('/checks')}
			class="inline-flex items-center gap-1 text-sm text-surface-muted hover:text-primary transition-colors"
		>
			<ArrowLeft size={16} />
			返回列表
		</button>
	</div>

	{#if loading}
		<div class="text-center text-surface-muted py-12">加载中...</div>
	{:else if error}
		<div class="card text-center py-12">
			<p class="text-red-600">{error}</p>
			<button onclick={fetchDetail} class="btn-primary mt-4">重试</button>
		</div>
	{:else if detail}
		<div class="space-y-5">
			<div class="card">
				<div class="flex items-center justify-between mb-4">
					<h2 class="text-lg font-bold text-primary">核查单 {detail.id}</h2>
					<StatusBadge status={detail.status} />
				</div>
				<div class="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
					<div>
						<span class="text-surface-muted">异常交易编号</span>
						<p class="font-medium text-surface-text mt-0.5">{detail.abnormalTradeId}</p>
					</div>
					<div>
						<span class="text-surface-muted">客户姓名</span>
						<p class="font-medium text-surface-text mt-0.5">{detail.customerName}</p>
					</div>
					<div>
						<span class="text-surface-muted">客户代码</span>
						<p class="font-medium text-surface-text mt-0.5">{detail.customerCode}</p>
					</div>
					<div>
						<span class="text-surface-muted">异常类型</span>
						<p class="font-medium text-surface-text mt-0.5">{detail.abnormalType}</p>
					</div>
					<div>
						<span class="text-surface-muted">异常金额</span>
						<p class="font-medium text-accent mt-0.5">{formatAmount(detail.abnormalAmount)}</p>
					</div>
					<div>
						<span class="text-surface-muted">交易时间</span>
						<p class="font-medium text-surface-text mt-0.5">{formatTime(detail.tradeTime)}</p>
					</div>
					<div class="col-span-2 md:col-span-3">
						<span class="text-surface-muted">交易详情</span>
						<p class="font-medium text-surface-text mt-0.5">{detail.tradeDetail}</p>
					</div>
					<div>
						<span class="text-surface-muted">当前处理人</span>
						<p class="font-medium text-surface-text mt-0.5">{detail.currentHandlerId}</p>
					</div>
					<div>
						<span class="text-surface-muted">截止日期</span>
						<p class="font-medium text-surface-text mt-0.5">{detail.deadline ? new Date(detail.deadline).toLocaleDateString('zh-CN') : '-'}</p>
					</div>
					<div>
						<span class="text-surface-muted">版本号</span>
						<p class="font-medium text-surface-text mt-0.5">v{detail.version}</p>
					</div>
				</div>
			</div>

			{#if detail.abnormalReasons.length > 0}
				<div class="card border-accent/30">
					<div class="flex items-center gap-2 mb-3">
						<AlertTriangle size={16} class="text-accent" />
						<h3 class="text-base font-semibold text-accent">异常原因</h3>
					</div>
					<div class="space-y-2">
						{#each detail.abnormalReasons as reason (reason.id)}
							<div class="flex items-center gap-2 text-sm">
								<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-accent/10 text-accent border border-accent/20">
									{ABNORMAL_CATEGORY_LABELS[reason.category]}
								</span>
								<span class="text-surface-text">{reason.reason}</span>
							</div>
						{/each}
					</div>
				</div>
			{/if}

			{#if $currentRole && $authStore.user?.id}
				<CheckForm
					{detail}
					role={$currentRole}
					userId={$authStore.user.id}
					onSubmit={handleSubmit}
					onReview={handleReview}
					onConfirm={handleConfirm}
					onReturn={handleReturn}
				/>
			{/if}

			<div class="card">
				<h3 class="text-base font-semibold text-primary mb-4">处理记录</h3>
				<Timeline records={detail.records} />
			</div>

			<div class="card">
				<AttachmentList
					attachments={detail.attachments}
					checkId={detail.id}
					role={$currentRole ?? 'advisor'}
					userId={$authStore.user?.id ?? ''}
					status={detail.status}
					currentHandlerId={detail.currentHandlerId}
					currentHandlerRole={detail.currentHandlerRole}
					onChange={fetchDetail}
				/>
			</div>
		</div>
	{/if}
</div>
