<script lang="ts">
	import { authStore, currentRole } from '$lib/stores';
	import { ROLE_LABELS, type Role } from '$lib/types';
	import { ChevronDown, User } from '@lucide/svelte';

	let open = $state(false);

	const roles: Role[] = ['advisor', 'compliance', 'manager'];

	async function switchRole(role: Role) {
		await authStore.setRole(role);
		open = false;
	}

	function handleClickOutside(e: MouseEvent) {
		const target = e.target as HTMLElement;
		if (!target.closest('.role-switcher')) {
			open = false;
		}
	}
</script>

<svelte:window onclick={handleClickOutside} />

<div class="flex items-center gap-4">
	<div class="relative role-switcher">
		<button
			onclick={() => (open = !open)}
			class="flex items-center gap-2 px-3 py-1.5 rounded-btn border border-surface-border bg-white text-sm hover:bg-surface-bg transition-colors"
		>
			<span class="inline-block w-2 h-2 rounded-full {($currentRole === 'advisor'
				? 'bg-status-pending'
				: $currentRole === 'compliance'
					? 'bg-status-review'
					: 'bg-accent')}"></span>
			<span>{$currentRole ? ROLE_LABELS[$currentRole] : '选择角色'}</span>
			<ChevronDown size={14} class="text-surface-muted" />
		</button>

		{#if open}
			<div class="absolute right-0 top-full mt-1 w-44 bg-white rounded-btn shadow-lg border border-surface-border z-50 py-1">
				{#each roles as role}
					<button
						onclick={() => switchRole(role)}
						class="w-full text-left px-4 py-2 text-sm hover:bg-surface-bg transition-colors {role ===
						$currentRole
							? 'text-primary font-medium bg-primary-50'
							: 'text-surface-text'}"
					>
						{ROLE_LABELS[role]}
					</button>
				{/each}
			</div>
		{/if}
	</div>

	<div class="flex items-center gap-2 text-sm text-surface-muted">
		<User size={16} />
		<span>{$authStore.user?.name || '未登录'}</span>
	</div>
</div>
