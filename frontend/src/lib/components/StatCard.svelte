<script lang="ts">
	import type { CheckStatus } from '$lib/types';
	import { STATUS_LABELS } from '$lib/types';

	let {
		label,
		count,
		status,
		onClick
	}: {
		label: string;
		count: number;
		status: CheckStatus;
		onClick?: () => void;
	} = $props();

	const bgMap: Record<CheckStatus, string> = {
		pending_correction: 'border-l-status-pending',
		under_review: 'border-l-status-review',
		completed: 'border-l-status-completed'
	};

	const iconBgMap: Record<CheckStatus, string> = {
		pending_correction: 'bg-status-pending/10 text-status-pending',
		under_review: 'bg-status-review/10 text-status-review',
		completed: 'bg-status-completed/10 text-status-completed'
	};
</script>

<button
	onclick={onClick}
	class="card border-l-4 {bgMap[status]} hover:shadow-md transition-shadow text-left w-full"
>
	<div class="flex items-center justify-between">
		<div>
			<p class="text-sm text-surface-muted">{label}</p>
			<p class="text-3xl font-bold text-surface-text mt-1">{count}</p>
		</div>
		<div class="w-12 h-12 rounded-full {iconBgMap[status]} flex items-center justify-center text-xl font-bold">
			{count}
		</div>
	</div>
</button>
