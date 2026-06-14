<script lang="ts">
	import { currentUser, currentRole, currentUsername } from '$lib/stores';
	import type { LoginResponse } from '$lib/types';

	let { children } = $props();

	function handleLogout() {
		$currentUser = null;
		$currentUsername = '';
		$currentRole = 'rental_specialist';
		localStorage.removeItem('rent_user');
	}

	function switchRole() {
		const roles = ['rental_specialist', 'maintenance_coordinator', 'store_manager'] as const;
		const idx = roles.indexOf($currentUser!.role);
		const next = roles[(idx + 1) % roles.length];
		$currentUser = { ...$currentUser!, role: next };
		$currentRole = next;
		localStorage.setItem('rent_user', JSON.stringify($currentUser));
	}
</script>

<svelte:head>
	<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🏠</text></svg>" />
</svelte:head>

{#if $currentUser}
<div class="app-layout">
	<header class="app-header">
		<div class="header-left">
			<h1 class="app-title">🏠 长租公寓 · 租金账单系统</h1>
		</div>
		<div class="header-right">
			<span class="user-info">{$currentUser.display_name}</span>
			<span class="role-badge role-{$currentUser.role}">
				{#if $currentUser.role === 'rental_specialist'}租务专员
				{:else if $currentUser.role === 'maintenance_coordinator'}维修协调员
				{:else}门店经理{/if}
			</span>
			<button class="btn btn-sm btn-secondary" onclick={switchRole}>切换角色</button>
			<button class="btn btn-sm btn-danger" onclick={handleLogout}>退出</button>
		</div>
	</header>
	<main class="app-main">
		{@render children()}
	</main>
</div>
{:else}
{@render children()}
{/if}

<style>
	:global(*) { margin: 0; padding: 0; box-sizing: border-box; }
	:global(body) { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f0f2f5; color: #1a1a2e; }
	:global(.app-layout) { display: flex; flex-direction: column; min-height: 100vh; }
	.app-header {
		display: flex; align-items: center; justify-content: space-between;
		padding: 0 24px; height: 56px; background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
		color: white; box-shadow: 0 2px 8px rgba(0,0,0,0.15);
	}
	.app-title { font-size: 18px; font-weight: 600; letter-spacing: 0.5px; }
	.header-right { display: flex; align-items: center; gap: 12px; }
	.user-info { font-size: 14px; opacity: 0.9; }
	.role-badge {
		font-size: 12px; padding: 2px 10px; border-radius: 12px; font-weight: 500;
	}
	.role-rental_specialist { background: #e3f2fd; color: #1565c0; }
	.role-maintenance_coordinator { background: #fff3e0; color: #e65100; }
	.role-store_manager { background: #e8f5e9; color: #2e7d32; }
	.app-main { flex: 1; padding: 20px; max-width: 1400px; margin: 0 auto; width: 100%; }
	:global(.btn) {
		display: inline-flex; align-items: center; gap: 6px;
		padding: 8px 16px; border: none; border-radius: 6px;
		font-size: 14px; cursor: pointer; transition: all 0.2s; font-weight: 500;
	}
	:global(.btn:disabled) { opacity: 0.5; cursor: not-allowed; }
	:global(.btn-sm) { padding: 4px 12px; font-size: 12px; }
	:global(.btn-primary) { background: #1976d2; color: white; }
	:global(.btn-primary:hover:not(:disabled)) { background: #1565c0; }
	:global(.btn-success) { background: #2e7d32; color: white; }
	:global(.btn-success:hover:not(:disabled)) { background: #1b5e20; }
	:global(.btn-warning) { background: #ed6c02; color: white; }
	:global(.btn-warning:hover:not(:disabled)) { background: #e65100; }
	:global(.btn-danger) { background: #d32f2f; color: white; }
	:global(.btn-danger:hover:not(:disabled)) { background: #b71c1c; }
	:global(.btn-secondary) { background: #64748b; color: white; }
	:global(.btn-secondary:hover:not(:disabled)) { background: #475569; }
	:global(.btn-outline) { background: white; border: 1px solid #d1d5db; color: #374151; }
	:global(.btn-outline:hover:not(:disabled)) { background: #f9fafb; }
</style>
