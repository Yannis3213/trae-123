<script lang="ts">
	import type { CheckStatus } from '$lib/types';
	import { STATUS_LABELS } from '$lib/types';

	let { status }: { status: CheckStatus } = $props();

	const colorMap: Record<CheckStatus, string> = {
		pending_correction: 'bg-status-pending/15 text-orange-700 border-status-pending/30',
		under_review: 'bg-status-review/15 text-blue-700 border-status-review/30',
		completed: 'bg-status-completed/15 text-green-700 border-status-completed/30'
	};
</script>

<span
	class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border {colorMap[status]}"
>
	{STATUS_LABELS[status]}
</span>
