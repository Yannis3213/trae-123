<script>
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { auth } from '$lib/stores/auth.js';
	import { roleLabels } from '$lib/api/client.js';
	import { page } from '$app/stores';

	let currentPath = '';

	$: currentPath = $page.url.pathname;

	function isActive(path) {
		if (path === '/') {
			return currentPath === '/';
		}
		return currentPath.startsWith(path);
	}

	function handleLogout() {
		auth.logout();
		goto('/login');
	}

	onMount(() => {
		if (!$auth.isAuthenticated && currentPath !== '/login') {
			goto('/login');
		}
	});
</script>

{#if $auth.isAuthenticated && currentPath !== '/login'}
	<div class="layout">
		<aside class="sidebar">
			<div class="logo">
				<h2>体育场馆</h2>
				<p>赛事报名单系统</p>
			</div>
			
			<nav class="nav">
				<a href="/" class="nav-item {isActive('/') && !isActive('/registrations') ? 'active' : ''}">
					<span class="icon">📊</span>
					<span>工作台</span>
				</a>
				<a href="/registrations" class="nav-item {isActive('/registrations') ? 'active' : ''}">
					<span class="icon">📋</span>
					<span>报名单管理</span>
				</a>
			</nav>
			
			<div class="user-info">
				<div class="user-avatar">
					{$auth.user?.name?.charAt(0) || '?'}
				</div>
				<div class="user-detail">
					<div class="user-name">{$auth.user?.name || '用户'}</div>
					<div class="user-role">{roleLabels[$auth.user?.role] || ''}</div>
				</div>
				<button class="logout-btn" on:click={handleLogout}>退出</button>
			</div>
		</aside>
		
		<main class="main">
			<slot />
		</main>
	</div>
{:else}
	<slot />
{/if}

<style>
	.layout {
		display: flex;
		min-height: 100vh;
		background: #f5f7fa;
	}
	
	.sidebar {
		width: 240px;
		background: linear-gradient(180deg, #1e3a5f 0%, #2c5282 100%);
		color: white;
		display: flex;
		flex-direction: column;
		padding: 20px 0;
		flex-shrink: 0;
	}
	
	.logo {
		padding: 0 20px 20px;
		border-bottom: 1px solid rgba(255,255,255,0.1);
	}
	
	.logo h2 {
		margin: 0;
		font-size: 18px;
		font-weight: 600;
	}
	
	.logo p {
		margin: 4px 0 0;
		font-size: 12px;
		opacity: 0.7;
	}
	
	.nav {
		flex: 1;
		padding: 16px 0;
	}
	
	.nav-item {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 20px;
		color: rgba(255,255,255,0.7);
		text-decoration: none;
		transition: all 0.2s;
		cursor: pointer;
	}
	
	.nav-item:hover {
		background: rgba(255,255,255,0.1);
		color: white;
	}
	
	.nav-item.active {
		background: rgba(255,255,255,0.15);
		color: white;
		border-left: 3px solid #60a5fa;
	}
	
	.icon {
		font-size: 18px;
	}
	
	.user-info {
		padding: 16px 20px;
		border-top: 1px solid rgba(255,255,255,0.1);
		display: flex;
		align-items: center;
		gap: 12px;
	}
	
	.user-avatar {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: #60a5fa;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 600;
	}
	
	.user-detail {
		flex: 1;
		min-width: 0;
	}
	
	.user-name {
		font-size: 14px;
		font-weight: 500;
	}
	
	.user-role {
		font-size: 12px;
		opacity: 0.7;
		margin-top: 2px;
	}
	
	.logout-btn {
		background: none;
		border: 1px solid rgba(255,255,255,0.3);
		color: white;
		padding: 4px 10px;
		border-radius: 4px;
		cursor: pointer;
		font-size: 12px;
	}
	
	.logout-btn:hover {
		background: rgba(255,255,255,0.1);
	}
	
	.main {
		flex: 1;
		overflow-x: hidden;
	}
	
	:global(body) {
		margin: 0;
		font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
	}
	
	:global(*) {
		box-sizing: border-box;
	}
</style>
