<script>
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { auth, constants } from '$lib/stores';
	import { api } from '$lib/api';
	import { goto } from '$app/navigation';

	let showNav = false;

	$: currentUser = $auth.user;
	$: currentPath = $page.url.pathname;
	$: isLoginPage = currentPath === '/';

	async function loadConstants() {
		try {
			const data = await api.getConstants();
			constants.set(data);
		} catch (e) {
			console.error('加载常量失败:', e);
		}
	}

	async function handleLogout() {
		try {
			await api.logout();
		} catch (e) {
			console.error('登出失败:', e);
		}
		auth.logout();
		goto('/');
	}

	onMount(() => {
		loadConstants();
	});
</script>

{#if !isLoginPage && currentUser}
	<nav class="navbar">
		<div class="nav-container">
			<div class="nav-brand">
				<span class="brand-icon">🏛️</span>
				<span class="brand-text">派出所-月底集中处理户籍办理单系统</span>
			</div>
			<div class="nav-menu">
				<a href="/dashboard" class="nav-link {currentPath.includes('dashboard') ? 'active' : ''}">
					办理单列表
				</a>
				<a href="/queue" class="nav-link {currentPath.includes('queue') ? 'active' : ''}">
					月底队列
				</a>
				{#if currentUser?.role === 'dispatcher' || currentUser?.role === 'registrar'}
					<a href="/create" class="nav-link {currentPath === '/create' ? 'active' : ''}">
						新建办理单
					</a>
				{/if}
			</div>
			<div class="nav-user">
				<div class="user-info">
					<span class="user-role">{currentUser?.role_display}</span>
					<span class="user-name">{currentUser?.first_name}{currentUser?.last_name}</span>
				</div>
				<button class="logout-btn" on:click={handleLogout}>退出</button>
			</div>
		</div>
	</nav>
{/if}

<main class="{isLoginPage ? 'login-main' : 'main-content'}">
	<slot />
</main>

<style>
	.navbar {
		background: linear-gradient(135deg, #1e3a5f 0%, #2d5a87 100%);
		color: white;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
		position: sticky;
		top: 0;
		z-index: 100;
	}

	.nav-container {
		max-width: 1400px;
		margin: 0 auto;
		padding: 0 24px;
		height: 64px;
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.nav-brand {
		display: flex;
		align-items: center;
		gap: 12px;
		font-weight: 600;
		font-size: 18px;
	}

	.brand-icon {
		font-size: 24px;
	}

	.brand-text {
		white-space: nowrap;
	}

	.nav-menu {
		display: flex;
		gap: 8px;
	}

	.nav-link {
		color: rgba(255, 255, 255, 0.85);
		text-decoration: none;
		padding: 8px 16px;
		border-radius: 6px;
		transition: all 0.2s;
		font-size: 14px;
	}

	.nav-link:hover {
		background: rgba(255, 255, 255, 0.1);
		color: white;
	}

	.nav-link.active {
		background: rgba(255, 255, 255, 0.2);
		color: white;
	}

	.nav-user {
		display: flex;
		align-items: center;
		gap: 16px;
	}

	.user-info {
		text-align: right;
	}

	.user-role {
		display: block;
		font-size: 12px;
		color: rgba(255, 255, 255, 0.7);
	}

	.user-name {
		display: block;
		font-size: 14px;
		font-weight: 500;
	}

	.logout-btn {
		background: rgba(255, 255, 255, 0.15);
		color: white;
		border: none;
		padding: 8px 16px;
		border-radius: 6px;
		cursor: pointer;
		font-size: 14px;
		transition: background 0.2s;
	}

	.logout-btn:hover {
		background: rgba(255, 255, 255, 0.25);
	}

	.main-content {
		max-width: 1400px;
		margin: 0 auto;
		padding: 24px;
	}

	.login-main {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
	}
</style>
