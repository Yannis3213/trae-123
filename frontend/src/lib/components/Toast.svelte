<script lang="ts">
	export let type: 'success' | 'error' | 'info' | 'warning' = 'info';
	export let message: string = '';
	export let detail: string = '';
	export let onClose: () => void = () => {};

	let visible = $state(!!message);
	$effect(() => {
		visible = !!message;
		if (message) {
			const t = setTimeout(() => {
				visible = false;
				onClose();
			}, 5000);
			return () => clearTimeout(t);
		}
	});

	const icons: Record<string, string> = {
		success: '✓', error: '✕', info: 'ⓘ', warning: '⚠'
	};
	const colors: Record<string, string> = {
		success: 'bg-green-50 border-green-400 text-green-800',
		error: 'bg-red-50 border-red-400 text-red-800',
		info: 'bg-blue-50 border-blue-400 text-blue-800',
		warning: 'bg-amber-50 border-amber-400 text-amber-800'
	};
	const iconColors: Record<string, string> = {
		success: 'text-green-600', error: 'text-red-600', info: 'text-blue-600', warning: 'text-amber-600'
	};
</script>

{#if visible}
	<div class="toast {colors[type]}">
		<span class="icon {iconColors[type]}">{icons[type]}</span>
		<div class="content">
			<div class="msg">{message}</div>
			{#if detail}
				<div class="det">{detail}</div>
			{/if}
		</div>
		<button class="close" on:click={() => { visible = false; onClose(); }}>×</button>
	</div>
{/if}

<style>
	.toast {
		position: fixed;
		top: 24px;
		right: 24px;
		z-index: 9999;
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 14px 18px;
		border-radius: 10px;
		border: 1px solid;
		box-shadow: 0 8px 24px rgba(0,0,0,0.15);
		max-width: 480px;
		animation: slideIn 0.25s ease-out;
	}
	@keyframes slideIn {
		from { transform: translateX(120%); opacity: 0; }
		to { transform: translateX(0); opacity: 1; }
	}
	.icon { font-size: 18px; font-weight: 700; line-height: 1; padding-top: 2px; }
	.content { flex: 1; min-width: 0; }
	.msg { font-weight: 600; font-size: 14px; }
	.det { font-size: 12px; margin-top: 4px; opacity: 0.85; line-height: 1.5; }
	.close {
		background: none; border: none; font-size: 20px;
		line-height: 1; opacity: 0.6; padding: 0 4px;
	}
	.close:hover { opacity: 1; }
</style>
