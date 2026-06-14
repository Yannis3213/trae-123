<script lang="ts">
	import { goto } from '$app/navigation';
	import { currentRole, moduleConfig } from '$lib/store';
	import { ROLE_MAP } from '$lib/types';

	$: cfg = $moduleConfig;
	$: roleKey = $currentRole;

	function goDefault() {
		switch (roleKey) {
			case 'registrant': goto('/registration'); break;
			case 'auditor': goto('/audit'); break;
			case 'reviewer': goto('/review'); break;
			default: goto('/registration');
		}
	}
</script>

<svelte:head><title>系统首页 · 媒介计划单管理系统</title></svelte:head>

<div class="welcome">
	<div class="hero">
		<h1>欢迎使用 媒介计划单管理系统</h1>
		<p class="subtitle">
			全流程数字化处理：登记 → 核验 → 复核归档
		</p>
		<div class="current-card">
			<div class="cc-row">
				<div class="cc-label">当前岗位</div>
				<div class="cc-value">{ROLE_MAP[roleKey] || '-'}</div>
			</div>
			<div class="cc-row">
				<div class="cc-label">业务模块</div>
				<div class="cc-value">{cfg.label}</div>
			</div>
			<div class="cc-row">
				<div class="cc-label">待处理队列</div>
				<div class="cc-value highlight">{cfg.queueLabel}</div>
			</div>
			<button class="primary-btn" on:click={goDefault}>进入工作区 →</button>
		</div>
	</div>

	<div class="modules">
		<div class="mod-card" on:click={() => goto('/registration')}>
			<div class="mod-icon reg">登</div>
			<h3>媒介计划单登记</h3>
			<p>创建计划单、提交核验、处理退回补正。客户执行补齐材料。</p>
			<div class="mod-tags">
				<span>新建</span><span>编辑</span><span>补正</span><span>提交</span>
			</div>
		</div>
		<div class="mod-card" on:click={() => goto('/audit')}>
			<div class="mod-icon aud">核</div>
			<h3>过程核验</h3>
			<p>创意主管核验内容，可通过或退回补正。状态自动回写。</p>
			<div class="mod-tags">
				<span>核验</span><span>退回补正</span><span>证据核查</span>
			</div>
		</div>
		<div class="mod-card" on:click={() => goto('/review')}>
			<div class="mod-icon rev">归</div>
			<h3>复核归档</h3>
			<p>客户总监收口复核，办结或退回核验。留痕不可篡改。</p>
			<div class="mod-tags">
				<span>复核</span><span>办结归档</span><span>审计</span>
			</div>
		</div>
		<div class="mod-card" on:click={() => goto('/batch')}>
			<div class="mod-icon bat">批</div>
			<h3>批量处理中心</h3>
			<p>批量导入计划单、批量处理、离线台账与差异比对。</p>
			<div class="mod-tags">
				<span>批量导入</span><span>批量变更</span><span>结果追踪</span>
			</div>
		</div>
	</div>
</div>

<style>
	.welcome { max-width: 1200px; margin: 0 auto; }
	.hero { text-align: center; padding: 40px 20px 20px; }
	.hero h1 { font-size: 32px; color: #1e3a8a; margin-bottom: 12px; }
	.subtitle { font-size: 16px; color: #6b7280; margin-bottom: 28px; }
	.current-card {
		display: inline-block;
		text-align: left;
		background: #fff;
		padding: 24px 28px;
		border-radius: 12px;
		box-shadow: 0 4px 20px rgba(37, 99, 235, 0.1);
		min-width: 440px;
		border-left: 4px solid #2563eb;
	}
	.cc-row {
		display: flex;
		justify-content: space-between;
		padding: 8px 0;
		border-bottom: 1px dashed #e5e7eb;
		gap: 24px;
	}
	.cc-row:last-of-type { border-bottom: none; margin-bottom: 16px; }
	.cc-label { color: #6b7280; }
	.cc-value { font-weight: 600; color: #1f2937; }
	.cc-value.highlight { color: #2563eb; }
	.primary-btn {
		width: 100%;
		background: linear-gradient(135deg, #2563eb, #1e40af);
		color: #fff;
		border: none;
		padding: 12px;
		border-radius: 8px;
		font-size: 15px;
		font-weight: 600;
		transition: transform 0.1s;
	}
	.primary-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3); }

	.modules {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 20px;
		padding: 32px 0;
	}
	.mod-card {
		background: #fff;
		border-radius: 12px;
		padding: 24px;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
		cursor: pointer;
		transition: all 0.2s;
		border-top: 3px solid transparent;
	}
	.mod-card:hover {
		transform: translateY(-4px);
		box-shadow: 0 12px 24px rgba(0, 0, 0, 0.1);
		border-top-color: #2563eb;
	}
	.mod-icon {
		width: 52px;
		height: 52px;
		border-radius: 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 22px;
		font-weight: 700;
		color: #fff;
		margin-bottom: 16px;
	}
	.mod-icon.reg { background: #3b82f6; }
	.mod-icon.aud { background: #8b5cf6; }
	.mod-icon.rev { background: #10b981; }
	.mod-icon.bat { background: #f59e0b; }
	.mod-card h3 { font-size: 18px; color: #1f2937; margin-bottom: 8px; }
	.mod-card p { font-size: 13px; color: #6b7280; line-height: 1.6; margin-bottom: 16px; }
	.mod-tags { display: flex; gap: 6px; flex-wrap: wrap; }
	.mod-tags span {
		background: #eff6ff;
		color: #1e40af;
		font-size: 12px;
		padding: 3px 10px;
		border-radius: 12px;
	}
</style>
