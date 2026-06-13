<script lang="ts">
	import '../app.css';
	import { authStore, isAuthenticated } from '$lib/stores';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import RoleSwitcher from '$lib/components/RoleSwitcher.svelte';
	import { onMount } from 'svelte';
	import { LogOut, Shield } from '@lucide/svelte';

	let { children } = $props();

	onMount(() => {
		authStore.init();
	});

	let username = $state('');
	let password = $state('');
	let loginError = $state('');
	let logging = $state(false);

	async function handleLogin() {
		loginError = '';
		logging = true;
		try {
			await authStore.login(username, password);
		} catch (e: unknown) {
			loginError = e instanceof Error ? e.message : '登录失败';
		} finally {
			logging = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') handleLogin();
	}
</script>

{#if $authStore.loading}
	<div class="min-h-screen flex items-center justify-center bg-surface-bg">
		<div class="text-surface-muted text-sm">加载中...</div>
	</div>
{:else if !$isAuthenticated}
	<div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary to-primary-700">
		<div class="w-full max-w-md">
			<div class="bg-white rounded-btn shadow-xl p-8">
				<div class="text-center mb-8">
					<div class="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/10 mb-4">
						<Shield size={28} class="text-primary" />
					</div>
					<h1 class="text-xl font-bold text-primary">交易核查单系统</h1>
					<p class="text-sm text-surface-muted mt-1">证券营业部工作台</p>
				</div>

				<form onsubmit={(e) => { e.preventDefault(); handleLogin(); }} class="space-y-4">
					<div>
						<label for="login-username" class="block text-sm font-medium text-surface-text mb-1">用户名</label>
						<input
							id="login-username"
							type="text"
							bind:value={username}
							onkeydown={handleKeydown}
							class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
							placeholder="请输入用户名"
							autocomplete="username"
						/>
					</div>
					<div>
						<label for="login-password" class="block text-sm font-medium text-surface-text mb-1">密码</label>
						<input
							id="login-password"
							type="password"
							bind:value={password}
							onkeydown={handleKeydown}
							class="w-full border border-surface-border rounded-btn px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
							placeholder="请输入密码"
							autocomplete="current-password"
						/>
					</div>

					{#if loginError}
						<div class="text-red-600 text-sm bg-red-50 rounded-btn px-3 py-2">{loginError}</div>
					{/if}

					<button
						type="submit"
						disabled={logging || !username || !password}
						class="btn-primary w-full py-2.5"
					>
						{logging ? '登录中...' : '登 录'}
					</button>
				</form>

				<div class="mt-6 text-xs text-surface-muted">
					<p class="font-medium mb-1">演示账号：</p>
					<p>理财顾问: advisor1 / demo123</p>
					<p>合规专员: compliance1 / demo123</p>
					<p>营业部经理: manager1 / demo123</p>
				</div>
			</div>
		</div>
	</div>
{:else}
	<div class="flex min-h-screen">
		<Sidebar />
		<div class="flex-1 flex flex-col min-w-0">
			<header class="h-14 bg-white border-b border-surface-border flex items-center justify-between px-6 shrink-0">
				<div class="text-sm text-surface-muted">
					当前角色：<span class="font-medium text-primary">{$authStore.user?.role === 'advisor' ? '理财顾问' : $authStore.user?.role === 'compliance' ? '合规专员' : '营业部经理'}</span>
				</div>
				<div class="flex items-center gap-4">
					<RoleSwitcher />
					<button
						onclick={() => authStore.logout()}
						class="text-sm text-surface-muted hover:text-red-500 flex items-center gap-1 transition-colors"
					>
						<LogOut size={14} />
						退出
					</button>
				</div>
			</header>
			<main class="flex-1 p-6 overflow-auto">
				{@render children()}
			</main>
		</div>
	</div>
{/if}
