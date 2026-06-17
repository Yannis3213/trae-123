<script>
	import { goto } from '$app/navigation';
	import { auth } from '$lib/stores/auth.js';
	import { onMount } from 'svelte';
	
	let username = '';
	let password = '';
	let loading = false;
	let error = '';
	
	onMount(() => {
		if ($auth.isAuthenticated) {
			goto('/');
		}
	});
	
	async function handleLogin() {
		if (!username || !password) {
			error = '请输入用户名和密码';
			return;
		}
		
		loading = true;
		error = '';
		
		try {
			await auth.login(username, password);
			goto('/');
		} catch (e) {
			error = e.message || '登录失败';
		} finally {
			loading = false;
		}
	}
	
	function handleKeydown(e) {
		if (e.key === 'Enter') {
			handleLogin();
		}
	}
</script>

<div class="login-page">
	<div class="login-card">
		<div class="login-header">
			<div class="logo-icon">🏟️</div>
			<h1>体育场馆</h1>
			<p>月底集中处理赛事报名单系统</p>
		</div>
		
		<form class="login-form" on:submit|preventDefault={handleLogin}>
			{#if error}
				<div class="error-message">{error}</div>
			{/if}
			
			<div class="form-group">
				<label>用户名</label>
				<input 
					type="text" 
					bind:value={username} 
					placeholder="请输入用户名"
					on:keydown={handleKeydown}
					disabled={loading}
				/>
			</div>
			
			<div class="form-group">
				<label>密码</label>
				<input 
					type="password" 
					bind:value={password} 
					placeholder="请输入密码"
					on:keydown={handleKeydown}
					disabled={loading}
				/>
			</div>
			
			<button type="submit" class="login-btn" disabled={loading}>
				{loading ? '登录中...' : '登 录'}
			</button>
		</form>
		
		<div class="demo-accounts">
			<h4>演示账号</h4>
			<div class="account-list">
				<div class="account-item">
					<span class="account-role">登记员</span>
					<span class="account-info">clerk / 123456</span>
				</div>
				<div class="account-item">
					<span class="account-role">审核主管</span>
					<span class="account-info">supervisor / 123456</span>
				</div>
				<div class="account-item">
					<span class="account-role">复核负责人</span>
					<span class="account-info">reviewer / 123456</span>
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	.login-page {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
		padding: 20px;
	}
	
	.login-card {
		background: white;
		border-radius: 16px;
		padding: 40px;
		width: 100%;
		max-width: 420px;
		box-shadow: 0 20px 60px rgba(0,0,0,0.3);
	}
	
	.login-header {
		text-align: center;
		margin-bottom: 32px;
	}
	
	.logo-icon {
		font-size: 48px;
		margin-bottom: 8px;
	}
	
	.login-header h1 {
		margin: 0;
		font-size: 24px;
		color: #1a202c;
		font-weight: 600;
	}
	
	.login-header p {
		margin: 8px 0 0;
		color: #718096;
		font-size: 14px;
	}
	
	.login-form {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	
	.error-message {
		background: #fff5f5;
		color: #c53030;
		padding: 12px;
		border-radius: 8px;
		font-size: 14px;
		border: 1px solid #fed7d7;
	}
	
	.form-group {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	
	.form-group label {
		font-size: 14px;
		color: #4a5568;
		font-weight: 500;
	}
	
	.form-group input {
		padding: 12px 16px;
		border: 1px solid #e2e8f0;
		border-radius: 8px;
		font-size: 14px;
		transition: all 0.2s;
	}
	
	.form-group input:focus {
		outline: none;
		border-color: #667eea;
		box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
	}
	
	.form-group input:disabled {
		background: #f7fafc;
		cursor: not-allowed;
	}
	
	.login-btn {
		padding: 14px;
		background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
		color: white;
		border: none;
		border-radius: 8px;
		font-size: 16px;
		font-weight: 500;
		cursor: pointer;
		transition: transform 0.2s, box-shadow 0.2s;
	}
	
	.login-btn:hover:not(:disabled) {
		transform: translateY(-1px);
		box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
	}
	
	.login-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
	
	.demo-accounts {
		margin-top: 28px;
		padding-top: 20px;
		border-top: 1px solid #e2e8f0;
	}
	
	.demo-accounts h4 {
		margin: 0 0 12px;
		font-size: 14px;
		color: #4a5568;
		font-weight: 500;
	}
	
	.account-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	
	.account-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 8px 12px;
		background: #f7fafc;
		border-radius: 6px;
		font-size: 13px;
	}
	
	.account-role {
		color: #4a5568;
		font-weight: 500;
	}
	
	.account-info {
		color: #718096;
		font-family: monospace;
	}
	
	:global(body) {
		margin: 0;
		font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
	}
</style>
