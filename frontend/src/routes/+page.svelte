<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores';
	import { api } from '$lib/api';

	let username = '';
	let password = '';
	let error = '';
	let loading = false;
	let demoAccounts = [
		{ username: 'dispatcher', role: '接警员', desc: '创建、补正' },
		{ username: 'registrar', role: '户籍办理登记员', desc: '补正、登记' },
		{ username: 'officer', role: '民警', desc: '处理办理' },
		{ username: 'reviewer', role: '户籍办理审核主管', desc: '审核办理' },
		{ username: 'supervisor', role: '派出所复核负责人', desc: '复核归档' }
	];

	async function handleLogin() {
		error = '';
		loading = true;

		try {
			const response = await api.login(username, password);
			if (response.success) {
				auth.login(response.user, username);
				goto('/dashboard');
			} else {
				error = response.message || '登录失败';
			}
		} catch (e) {
			error = e.message || '登录失败，请检查网络连接';
		} finally {
			loading = false;
		}
	}

	function selectAccount(account) {
		username = account.username;
		password = 'police123';
	}

	$: formValid = username.trim() && password.trim();

	onMount(() => {
		if ($auth.isAuthenticated) {
			goto('/dashboard');
		}
	});
</script>

<div class="login-wrapper">
	<div class="login-card">
		<div class="login-header">
			<div class="logo">🏛️</div>
			<h1>派出所-月底集中处理</h1>
			<h2>户籍办理单系统</h2>
			<p class="subtitle">责任链管理 · 月底集中处理 · 全程可追溯</p>
		</div>

		<form class="login-form" on:submit|preventDefault={handleLogin}>
			{#if error}
				<div class="error-box">{error}</div>
			{/if}

			<div class="form-group">
				<label>用户名</label>
				<input
					type="text"
					bind:value={username}
					placeholder="请输入用户名"
					disabled={loading}
				/>
			</div>

			<div class="form-group">
				<label>密码</label>
				<input
					type="password"
					bind:value={password}
					placeholder="请输入密码"
					disabled={loading}
				/>
			</div>

			<button
				type="submit"
				class="login-btn"
				disabled={!formValid || loading}
			>
				{loading ? '登录中...' : '登 录'}
			</button>
		</form>

		<div class="demo-accounts">
			<h3>演示账号（密码均为 police123）</h3>
			<div class="account-grid">
				{#each demoAccounts as account}
					<button
						class="account-item"
						on:click={() => selectAccount(account)}
						disabled={loading}
					>
						<span class="account-username">{account.username}</span>
						<span class="account-role">{account.role}</span>
						<span class="account-desc">{account.desc}</span>
					</button>
				{/each}
			</div>
		</div>
	</div>
</div>

<style>
	.login-wrapper {
		width: 100%;
		max-width: 520px;
		padding: 20px;
	}

	.login-card {
		background: white;
		border-radius: 16px;
		padding: 40px;
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.15);
	}

	.login-header {
		text-align: center;
		margin-bottom: 32px;
	}

	.logo {
		font-size: 56px;
		margin-bottom: 16px;
	}

	h1 {
		font-size: 24px;
		color: #1e3a5f;
		margin: 0 0 8px 0;
	}

	h2 {
		font-size: 20px;
		color: #2d5a87;
		margin: 0 0 12px 0;
		font-weight: 500;
	}

	.subtitle {
		color: #666;
		font-size: 14px;
		margin: 0;
	}

	.login-form {
		margin-bottom: 32px;
	}

	.error-box {
		background: #fef2f2;
		border: 1px solid #fecaca;
		color: #dc2626;
		padding: 12px 16px;
		border-radius: 8px;
		margin-bottom: 16px;
		font-size: 14px;
	}

	.form-group {
		margin-bottom: 20px;
	}

	label {
		display: block;
		font-size: 14px;
		font-weight: 500;
		color: #374151;
		margin-bottom: 8px;
	}

	input {
		width: 100%;
		padding: 12px 16px;
		border: 1px solid #d1d5db;
		border-radius: 8px;
		font-size: 14px;
		transition: all 0.2s;
	}

	input:focus {
		outline: none;
		border-color: #3b82f6;
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
	}

	input:disabled {
		background: #f3f4f6;
		cursor: not-allowed;
	}

	.login-btn {
		width: 100%;
		padding: 14px;
		background: linear-gradient(135deg, #1e3a5f 0%, #2d5a87 100%);
		color: white;
		border: none;
		border-radius: 8px;
		font-size: 16px;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.login-btn:hover:not(:disabled) {
		transform: translateY(-1px);
		box-shadow: 0 4px 12px rgba(30, 58, 95, 0.3);
	}

	.login-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.demo-accounts {
		border-top: 1px solid #e5e7eb;
		padding-top: 24px;
	}

	.demo-accounts h3 {
		font-size: 14px;
		color: #6b7280;
		margin: 0 0 16px 0;
		font-weight: 500;
		text-align: center;
	}

	.account-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}

	.account-item {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding: 12px;
		background: #f9fafb;
		border: 1px solid #e5e7eb;
		border-radius: 8px;
		cursor: pointer;
		transition: all 0.2s;
		text-align: left;
	}

	.account-item:hover:not(:disabled) {
		background: #eff6ff;
		border-color: #3b82f6;
	}

	.account-username {
		font-weight: 600;
		color: #1e3a5f;
		font-size: 13px;
	}

	.account-role {
		color: #374151;
		font-size: 12px;
		margin-top: 2px;
	}

	.account-desc {
		color: #6b7280;
		font-size: 11px;
		margin-top: 2px;
	}

	@media (max-width: 640px) {
		.login-card {
			padding: 24px;
		}

		.account-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
