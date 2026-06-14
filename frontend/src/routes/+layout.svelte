<script lang="ts">
	import { page } from '$app/stores';
	import { currentRole, currentUser, switchRole, switchUser } from '$lib/store';
	import { ROLE_MAP, USERS } from '$lib/types';
	import { goto } from '$app/navigation';

	$: $currentRole;
	$: $currentUser;
	$: path = $page.url.pathname;

	const navItems = [
		{ key: 'registrant', label: '媒介计划单登记', path: '/registration', role: 'registrant' },
		{ key: 'auditor', label: '过程核验', path: '/audit', role: 'auditor' },
		{ key: 'reviewer', label: '复核归档', path: '/review', role: 'reviewer' },
	];

	const visibleNav = navItems.filter((n) => n.role === $currentRole);

	function onRoleChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		const role = target.value;
		switchRole(role);
		const nav = navItems.find((n) => n.role === role);
		if (nav) goto(nav.path);
	}

	function onUserChange(e: Event) {
		const target = e.target as HTMLSelectElement;
		const [role, id] = target.value.split(':');
		const users = USERS[role] || [];
		const u = users.find((x) => x.id === id);
		if (u) switchUser({ id: u.id, name: u.name, role: u.role });
	}

	function formatBudget(n: number): string {
		if (!n && n !== 0) return '-';
		return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
	}

	export { formatBudget };
</script>

<header class="header">
	<div class="header-inner">
		<div class="brand" on:click={() => goto('/')}>
			<span class="logo">MP</span>
			<span class="title">广告代理公司 · 媒介计划单管理系统</span>
		</div>
		<div class="user-area">
			<label class="field">
				<span>岗位：</span>
				<select value={$currentRole} on:change={onRoleChange}>
					{#each Object.entries(ROLE_MAP) as [key, label]}
						<option value={key}>{label}</option>
					{/each}
				</select>
			</label>
			<label class="field">
				<span>值班人员：</span>
				<select value="{$currentUser.role}:{$currentUser.id}" on:change={onUserChange}>
					{#each Object.entries(USERS) as [rkey, list]}
						<optgroup label={ROLE_MAP[rkey]}>
							{#each list as u}
								<option value="{u.role}:{u.id}">{u.name}（{u.id}）</option>
							{/each}
						</optgroup>
					{/each}
				</select>
			</label>
		</div>
	</div>
	<nav class="nav">
		<div class="nav-inner">
			{#each visibleNav as item}
				<a
					class="nav-item"
					class:active={path === item.path || path.startsWith(item.path + '/')}
					href={item.path}
				>
					{item.label}
				</a>
			{/each}
			<a class="nav-item" class:active={path.startsWith('/batch')} href="/batch">批量中心</a>
		</div>
	</nav>
</header>

<main class="main">
	<slot />
</main>

<style>
	.header {
		background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%);
		color: #fff;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
	}
	.header-inner {
		max-width: 1400px;
		margin: 0 auto;
		padding: 12px 24px;
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 12px;
		cursor: pointer;
	}
	.logo {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		background: rgba(255, 255, 255, 0.2);
		border-radius: 8px;
		font-weight: 700;
		font-size: 14px;
		letter-spacing: 0.5px;
	}
	.title {
		font-size: 18px;
		font-weight: 600;
	}
	.user-area {
		display: flex;
		gap: 16px;
		align-items: center;
		flex-wrap: wrap;
	}
	.field {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: #e0e7ff;
	}
	.field select {
		background: #fff;
		color: #1f2937;
		min-width: 160px;
	}
	.nav {
		background: #fff;
		border-bottom: 1px solid #e5e7eb;
	}
	.nav-inner {
		max-width: 1400px;
		margin: 0 auto;
		padding: 0 24px;
		display: flex;
		gap: 4px;
	}
	.nav-item {
		padding: 12px 20px;
		color: #4b5563;
		font-weight: 500;
		border-bottom: 2px solid transparent;
		transition: all 0.15s;
	}
	.nav-item:hover {
		color: #2563eb;
		text-decoration: none;
		background: #eff6ff;
	}
	.nav-item.active {
		color: #2563eb;
		border-bottom-color: #2563eb;
	}
	.main {
		max-width: 1400px;
		margin: 0 auto;
		padding: 24px;
		min-height: calc(100vh - 160px);
	}
</style>
