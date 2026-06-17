<script>
  import { onMount } from 'svelte';
  import api from '$lib/api';
  import { goto } from '$app/navigation';
  import { auth } from '$stores/auth';

  let stats = null;
  let allCards = [];
  let exportJson = '';

  onMount(async () => {
    if (!$auth) { goto('/login'); return; }
    stats = await api.get('/stats/summary');
  });

  async function doExport() {
    allCards = await api.get('/export/treatment-cards');
    exportJson = JSON.stringify(allCards, null, 2);
  }

  function download() {
    if (!exportJson) return;
    const blob = new Blob([exportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `treatment-cards-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<div class="card">
  <div class="card-title"><span>📊 统计概览</span></div>
  {#if stats}
    <div class="stat-grid">
      <div class="stat-card"><div class="num">{stats.total}</div><div class="label">疗程卡总数</div></div>
      <div class="stat-card warn"><div class="num">{stats.pending}</div><div class="label">待核验</div></div>
      <div class="stat-card danger"><div class="num">{stats.failed}</div><div class="label">核验失败</div></div>
      <div class="stat-card success"><div class="num">{stats.completed}</div><div class="label">核验完成</div></div>
      <div class="stat-card danger"><div class="num">{stats.overdue}</div><div class="label">逾期单据</div></div>
      <div class="stat-card warn"><div class="num">{stats.remaining_alert}</div><div class="label">剩余提醒（≤3次）</div></div>
      <div class="stat-card info"><div class="num">{stats.lack_evidence}</div><div class="label">缺证据</div></div>
    </div>
  {/if}
</div>

<div class="card">
  <div class="card-title">
    <span>📤 数据导出</span>
    <div style="display:flex; gap: 8px;">
      <button class="btn secondary" on:click={doExport}>导出 JSON</button>
      {#if exportJson}<button class="btn" on:click={download}>下载文件</button>{/if}
    </div>
  </div>
  {#if exportJson}
    <pre style="max-height: 360px; overflow: auto; background: #f8f8f8; padding: 12px; border-radius: 4px; font-size: 12px;">{exportJson}</pre>
  {:else}
    <div class="empty">点击「导出 JSON」查看并下载全量疗程卡数据</div>
  {/if}
</div>

<div class="card">
  <div class="card-title"><span>🔧 辅助入口</span></div>
  <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px;">
    <a href="/" class="stat-card" style="text-decoration:none;color:inherit;"><div style="font-size:16px;font-weight:600;color:var(--brand);">🏠 核心工作台</div><div class="label" style="margin-top:4px;">围绕疗程开卡/消耗/提醒</div></a>
    <a href="/list" class="stat-card" style="text-decoration:none;color:inherit;"><div style="font-size:16px;font-weight:600;color:var(--brand);">📋 疗程卡列表</div><div class="label" style="margin-top:4px;">逾期/临期/正常分组</div></a>
    <a href="/month-end" class="stat-card" style="text-decoration:none;color:inherit;"><div style="font-size:16px;font-weight:600;color:var(--brand);">📅 月底集中处理</div><div class="label" style="margin-top:4px;">批量核验/复核，逾期拦截</div></a>
  </div>
</div>
