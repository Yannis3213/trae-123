<script lang="ts">
	import { goto } from '$app/navigation';
	import api from '$lib/api';
	import Toast from '$lib/components/Toast.svelte';
	import { currentUser, moduleConfig } from '$lib/store';
	import { ROLE_MAP } from '$lib/types';

	$: user = $currentUser;
	$: cfg = $moduleConfig;

	let form = {
		plan_no: '',
		client_name: '',
		brand_name: '',
		campaign_name: '',
		media_channels: '',
		budget: 0,
		plan_date: new Date().toISOString().slice(0, 10),
		time_limit: '',
		remark: ''
	};

	let submitting = false;
	let toastType: 'success' | 'error' | 'info' | 'warning' = 'info';
	let toastMsg = '';
	let toastDet = '';

	$: canCreate = user.role === 'registrant';

	async function onSubmit(e: Event) {
		e.preventDefault();
		if (!canCreate) {
			toastType = 'error'; toastMsg = '权限不足'; toastDet = '只有媒介计划登记员可以创建计划单'; return;
		}
		if (!form.plan_no.trim()) { toastType = 'error'; toastMsg = '请填写计划单编号'; return; }
		if (!form.client_name.trim()) { toastType = 'error'; toastMsg = '请填写客户名称'; return; }
		if (!form.campaign_name.trim()) { toastType = 'error'; toastMsg = '请填写活动名称'; return; }

		submitting = true;
		const res = await api.createMediaPlan({
			...form,
			time_limit: form.time_limit || null,
			remark: form.remark || null,
			operator_id: user.id,
			operator_name: user.name,
			operator_role: user.role
		});
		submitting = false;

		if (res.success && res.data) {
			toastType = 'success';
			toastMsg = '创建成功';
			toastDet = `计划单 ${(res.data as any).plan_no} 已创建，即将跳转...`;
			setTimeout(() => goto(`/plan/${(res.data as any).id}`), 1200);
		} else {
			toastType = 'error'; toastMsg = '创建失败'; toastDet = res.message;
		}
	}

	function onBack() { goto(cfg.label ? (user.role === 'registrant' ? '/registration' : user.role === 'auditor' ? '/audit' : '/review') : '/'); }
</script>

<svelte:head><title>新建媒介计划单 · 媒介计划单管理系统</title></svelte:head>

<Toast type={toastType} message={toastMsg} detail={toastDet} onClose={() => { toastMsg = ''; }} />

<div class="form-page">
	<div class="form-header">
		<button class="back" on:click={onBack}>← 返回列表</button>
		<h2>新建媒介计划单登记</h2>
		<div class="creator-info">
			创建人：<b>{user.name}</b>（{ROLE_MAP[user.role]}）
		</div>
	</div>

	{#if !canCreate}
		<div class="permission-block">
			⚠ 当前岗位是 <b>{ROLE_MAP[user.role]}</b>，只有<b>媒介计划登记员</b>可以新建计划单。请在右上角切换岗位。
		</div>
	{/if}

	<form on:submit={onSubmit} class="plan-form" class:disabled={!canCreate}>
		<div class="form-grid">
			<div class="field">
				<label>计划单编号 <span class="req">*</span></label>
				<input bind:value={form.plan_no} placeholder="如：MP202601001" required disabled={!canCreate} />
				<small>系统全局唯一，不可重复</small>
			</div>
			<div class="field">
				<label>客户名称 <span class="req">*</span></label>
				<input bind:value={form.client_name} placeholder="如：宝洁中国" required disabled={!canCreate} />
			</div>
			<div class="field">
				<label>品牌名称</label>
				<input bind:value={form.brand_name} placeholder="如：海飞丝" disabled={!canCreate} />
			</div>
			<div class="field">
				<label>活动名称 <span class="req">*</span></label>
				<input bind:value={form.campaign_name} placeholder="如：春季去屑推广" required disabled={!canCreate} />
			</div>
			<div class="field">
				<label>投放渠道</label>
				<input bind:value={form.media_channels} placeholder="如：抖音+小红书+微博" disabled={!canCreate} />
			</div>
			<div class="field">
				<label>预算金额（元）</label>
				<input type="number" min="0" step="0.01" bind:value={form.budget} disabled={!canCreate} />
			</div>
			<div class="field">
				<label>计划投放日期</label>
				<input type="date" bind:value={form.plan_date} disabled={!canCreate} />
			</div>
			<div class="field">
				<label>处理时限（可选）</label>
				<input type="datetime-local" bind:value={form.time_limit} disabled={!canCreate} />
				<small>逾期后将禁止操作</small>
			</div>
			<div class="field full">
				<label>备注说明</label>
				<textarea bind:value={form.remark} placeholder="可选，补充说明等" rows="3" disabled={!canCreate}></textarea>
			</div>
		</div>

		<div class="form-actions">
			<button type="button" class="btn-default" on:click={onBack} disabled={submitting}>取消</button>
			<button type="submit" class="btn-primary" disabled={submitting || !canCreate}>
				{submitting ? '提交中...' : '✓ 创建并保存'}
			</button>
		</div>
	</form>
</div>

<style>
	.form-page { background: #fff; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); overflow: hidden; }
	.form-header {
		display: flex; justify-content: space-between; align-items: center;
		padding: 18px 28px; border-bottom: 1px solid #f1f5f9;
		flex-wrap: wrap; gap: 12px;
	}
	.form-header h2 { font-size: 20px; color: #1e3a8a; }
	.back { background: none; border: none; color: #6b7280; padding: 6px 12px; border-radius: 6px; font-size: 13px; }
	.back:hover { background: #f3f4f6; color: #1f2937; }
	.creator-info { font-size: 13px; color: #6b7280; }
	.permission-block {
		margin: 24px 28px; padding: 16px; background: #fef2f2;
		border: 1px solid #fecaca; border-radius: 8px; color: #991b1b; font-size: 14px;
	}
	.plan-form { padding: 28px; }
	.plan-form.disabled { opacity: 0.5; pointer-events: none; }
	.form-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
		gap: 20px 24px;
	}
	.field { display: flex; flex-direction: column; gap: 6px; }
	.field.full { grid-column: 1 / -1; }
	.field label { font-size: 13px; color: #374151; font-weight: 500; }
	.field .req { color: #dc2626; }
	.field small { font-size: 11px; color: #94a3b8; }
	.form-actions {
		margin-top: 32px; padding-top: 20px;
		border-top: 1px solid #f1f5f9;
		display: flex; gap: 12px; justify-content: flex-end;
	}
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
	.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
