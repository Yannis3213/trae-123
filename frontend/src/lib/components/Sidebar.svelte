<script lang="ts">
	import { page } from '$app/stores';
	import { LayoutDashboard, FileCheck, Layers, BookOpen } from '@lucide/svelte';

	const navItems = [
		{ href: '/', label: '工作台', icon: LayoutDashboard },
		{ href: '/checks', label: '核查单列表', icon: FileCheck },
		{ href: '/batch', label: '批量处理', icon: Layers },
		{ href: '/ledger', label: '离线台账', icon: BookOpen }
	];

	let currentPath = $derived($page.url.pathname);
</script>

<aside class="w-56 bg-primary text-white flex flex-col min-h-screen shrink-0">
	<div class="px-5 py-5 border-b border-white/10">
		<h1 class="text-lg font-bold tracking-wide">交易核查单系统</h1>
		<p class="text-xs text-white/50 mt-1">证券营业部工作台</p>
	</div>

	<nav class="flex-1 py-4">
		{#each navItems as item}
			{@const isActive = currentPath === item.href || (item.href !== '/' && currentPath.startsWith(item.href))}
			<a
				href={item.href}
				class="flex items-center gap-3 px-5 py-3 text-sm transition-colors duration-150 {isActive
					? 'bg-white/15 text-white font-medium'
					: 'text-white/70 hover:bg-white/10 hover:text-white'}"
			>
				<item.icon size={18} />
				<span>{item.label}</span>
			</a>
		{/each}
	</nav>

	<div class="px-5 py-4 border-t border-white/10 text-xs text-white/40">
		v1.0.0
	</div>
</aside>
