<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores';
	import { api } from '$lib/api';

	let form = {
		applicant_name: '',
		applicant_id_card: '',
		applicant_phone: '',
		applicant_address: '',
		business_type: '',
		description: ''
	};

	let loading = false;
	let error = '';
	let successMessage = '';

	let businessTypeOptions = [];

	async function loadConstants() {
		try {
			const data = await api.getConstants();
			businessTypeOptions = data.business_types;
		} catch (e) {
			console.error('加载常量失败:', e);
		}
	}

	async function handleSubmit(e) {
		e.preventDefault();
		error = '';

		if (!form.applicant_name || !form.applicant_id_card || !form.applicant_phone ||
			!form.applicant_address || !form.business_type || !form.description) {
			error = '请填写所有必填项';
			return;
		}

		if (form.applicant_id_card.length !== 18) {
			error = '身份证号必须为18位';
			return;
		}

		loading = true;
		try {
			const result = await api.createForm(form);
			successMessage = '办理单创建成功！正在跳转到详情页...';
			setTimeout(() => {
				goto(`/appointment-forms/${result.id}`);
			}, 1500);
		} catch (e) {
			error = e.message || '创建失败';
		} finally {
			loading = false;
		}
	}

	$: currentUser = $auth.user;
	$: canCreate = currentUser?.role === 'dispatcher' || currentUser?.role === 'registrar';
	$: formValid = form.applicant_name && form.applicant_id_card &&
		form.applicant_phone && form.applicant_address &&
		form.business_type && form.description;

	onMount(() => {
		if (!$auth.isAuthenticated) {
			goto('/');
			return;
		}
		if (!canCreate) {
			goto('/dashboard');
			return;
		}
		loadConstants();
	});
</script>

<div class="create-page">
	<div class="page-header">
		<div>
			<button class="back-btn" on:click={() => goto('/dashboard')}>← 返回列表</button>
			<h1 style="margin-top: 16px;">新建户籍办理单</h1>
			<p class="subtitle">请填写申请人信息和申请事由</p>
		</div>
	</div>

	{#if successMessage}
		<div class="success-box">{successMessage}</div>
	{/if}

	{#if error}
		<div class="error-box">{error}</div>
	{/if}

	<div class="form-card">
		<form on:submit={handleSubmit}>
			<div class="form-section">
				<h2>申请人基本信息</h2>
				<div class="form-grid">
					<div class="form-group">
						<label>姓名 *</label>
						<input
							type="text"
							bind:value={form.applicant_name}
							placeholder="请输入申请人姓名"
							disabled={loading || !!successMessage}
						/>
					</div>
					<div class="form-group">
						<label>身份证号 *</label>
						<input
							type="text"
							bind:value={form.applicant_id_card}
							placeholder="请输入18位身份证号"
							maxlength="18"
							disabled={loading || !!successMessage}
						/>
					</div>
					<div class="form-group">
						<label>联系电话 *</label>
						<input
							type="tel"
							bind:value={form.applicant_phone}
							placeholder="请输入联系电话"
							disabled={loading || !!successMessage}
						/>
					</div>
					<div class="form-group">
						<label>业务类型 *</label>
						<select
							bind:value={form.business_type}
							disabled={loading || !!successMessage}
						>
							<option value="">请选择业务类型</option>
							{#each businessTypeOptions as opt}
								<option value={opt.value}>{opt.label}</option>
							{/each}
						</select>
					</div>
					<div class="form-group full-width">
						<label>住址 *</label>
						<input
							type="text"
							bind:value={form.applicant_address}
							placeholder="请输入申请人详细住址"
							disabled={loading || !!successMessage}
						/>
					</div>
					<div class="form-group full-width">
						<label>申请事由 *</label>
						<textarea
							bind:value={form.description}
							placeholder="请详细说明申请事由..."
							rows="5"
							disabled={loading || !!successMessage}
						></textarea>
					</div>
				</div>
			</div>

			<div class="form-actions">
				<button
					type="button"
					class="secondary-btn"
					on:click={() => goto('/dashboard')}
					disabled={loading}
				>
					取消
				</button>
				<button
					type="submit"
					class="primary-btn"
					disabled={!formValid || loading || !!successMessage}
				>
					{loading ? '提交中...' : '创建办理单'}
				</button>
			</div>
		</form>
	</div>
</div>

<style>
	.create-page {
		max-width: 800px;
		margin: 0 auto;
	}

	.page-header {
		margin-bottom: 24px;
	}

	.back-btn {
		background: none;
		border: none;
		color: #6b7280;
		cursor: pointer;
		font-size: 14px;
		padding: 8px 12px;
		border-radius: 6px;
		transition: all 0.2s;
	}

	.back-btn:hover {
		background: #f3f4f6;
		color: #374151;
	}

	h1 {
		font-size: 24px;
		color: #1f2937;
		margin: 16px 0 4px 0;
	}

	.subtitle {
		color: #6b7280;
		font-size: 14px;
		margin: 0;
	}

	.success-box {
		background: #f0fdf4;
		border: 1px solid #bbf7d0;
		color: #166534;
		padding: 12px 16px;
		border-radius: 8px;
		margin-bottom: 16px;
	}

	.error-box {
		background: #fef2f2;
		border: 1px solid #fecaca;
		color: #dc2626;
		padding: 12px 16px;
		border-radius: 8px;
		margin-bottom: 16px;
	}

	.form-card {
		background: white;
		border-radius: 8px;
		padding: 32px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
	}

	.form-section h2 {
		font-size: 16px;
		color: #1f2937;
		margin: 0 0 20px 0;
		padding-bottom: 12px;
		border-bottom: 2px solid #f3f4f6;
	}

	.form-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 20px;
	}

	.form-group {
		display: flex;
		flex-direction: column;
	}

	.form-group.full-width {
		grid-column: 1 / -1;
	}

	.form-group label {
		font-size: 14px;
		font-weight: 500;
		color: #374151;
		margin-bottom: 8px;
	}

	.form-group input,
	.form-group select,
	.form-group textarea {
		padding: 10px 14px;
		border: 1px solid #d1d5db;
		border-radius: 6px;
		font-size: 14px;
		transition: all 0.2s;
	}

	.form-group input:focus,
	.form-group select:focus,
	.form-group textarea:focus {
		outline: none;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	.form-group input:disabled,
	.form-group select:disabled,
	.form-group textarea:disabled {
		background: #f3f4f6;
		cursor: not-allowed;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 12px;
		margin-top: 24px;
		padding-top: 24px;
		border-top: 1px solid #f3f4f6;
	}

	.primary-btn {
		background: linear-gradient(135deg, #1e3a5f 0%, #2d5a87 100%);
		color: white;
		border: none;
		padding: 12px 28px;
		border-radius: 6px;
		font-size: 15px;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.2s;
	}

	.primary-btn:hover:not(:disabled) {
		transform: translateY(-1px);
		box-shadow: 0 4px 12px rgba(30, 58, 95, 0.3);
	}

	.primary-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.secondary-btn {
		background: white;
		color: #374151;
		border: 1px solid #d1d5db;
		padding: 12px 24px;
		border-radius: 6px;
		font-size: 15px;
		cursor: pointer;
		transition: all 0.2s;
	}

	.secondary-btn:hover:not(:disabled) {
		background: #f9fafb;
	}

	@media (max-width: 640px) {
		.form-grid {
			grid-template-columns: 1fr;
		}

		.form-card {
			padding: 20px;
		}
	}
</style>
