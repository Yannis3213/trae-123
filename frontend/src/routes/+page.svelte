<script>
  import { onMount } from 'svelte';
  import api from '$lib/api';
  import { goto } from '$app/navigation';
  import { auth, can } from '$stores/auth';

  let stats = null;

  onMount(async () => {
    if (!$auth) { goto('/login'); return; }
    stats = await api.get('/stats/summary');
  });
</script>

<div class="card">
  <div class="card-title">
    <span>📊 核心工作台 · 数据概览</span>
    <span style="font-size:12px;color:var(--gray);">当前身份：{$auth?.role}</span>
  </div>
  {#if stats}
    <div class="stat-grid">
      <div class="stat-card"><div class="num">{stats.total}</div><div class="label">疗程卡总数</div></div>
      <div class="stat-card warn"><div class="num">{stats.pending}</div><div class="label">待核验</div></div>
      <div class="stat-card danger"><div class="num">{stats.failed}</div><div class="label">核验失败（需补正）</div></div>
      <div class="stat-card success"><div class="num">{stats.completed}</div><div class="label">核验完成</div></div>
      <div class="stat-card danger"><div class="num">{stats.overdue}</div><div class="label">逾期单据 ⚠️</div></div>
      <div class="stat-card warn"><div class="num">{stats.remaining_alert}</div><div class="label">剩余提醒（≤3次）</div></div>
      <div class="stat-card info"><div class="num">{stats.lack_evidence}</div><div class="label">缺证据</div></div>
    </div>
  {/if}
</div>

<div class="card">
  <div class="card-title">
    <span>🎯 核心动作 · 按职责推进</span>
  </div>
  <div class="stat-grid">
    {#if can($auth, 'create')}
      <div class="stat-card" style="cursor:pointer;" on:click={() => goto('/list')}>
        <div style="font-size:20px;font-weight:700;color:var(--brand);">+ 疗程开卡</div>
        <div class="label" style="margin-top:6px;">登记员：新建客户疗程卡</div>
      </div>
      <div class="stat-card warn" style="cursor:pointer;" on:click={() => goto('/list')}>
        <div style="font-size:20px;font-weight:700;color:var(--warn);">📝 消耗登记</div>
        <div class="label" style="margin-top:6px;">登记服务消耗，自动更新剩余</div>
      </div>
      <div class="stat-card info" style="cursor:pointer;" on:click={() => goto('/list')}>
        <div style="font-size:20px;font-weight:700;color:var(--info);">🔔 剩余提醒</div>
        <div class="label" style="margin-top:6px;">剩余≤3次自动高亮跟进</div>
      </div>
    {/if}
    {#if can($auth, 'approve')}
      <div class="stat-card success" style="cursor:pointer;" on:click={() => goto('/list')}>
        <div style="font-size:20px;font-weight:700;color:var(--success);">✓ 办理核验</div>
        <div class="label" style="margin-top:6px;">审核主管：核验证据办理通过</div>
      </div>
      <div class="stat-card danger" style="cursor:pointer;" on:click={() => goto('/list')}>
        <div style="font-size:20px;font-weight:700;color:var(--danger);">↩ 退回补正</div>
        <div class="label" style="margin-top:6px;">材料不齐退回，异常原因留痕</div>
      </div>
    {/if}
    {#if can($auth, 'review')}
      <div class="stat-card" style="cursor:pointer;" on:click={() => goto('/list')}>
        <div style="font-size:20px;font-weight:700;color:var(--brand);">📦 复核归档</div>
        <div class="label" style="margin-top:6px;">复核负责人/店长：最终归档</div>
      </div>
    {/if}
    <div class="stat-card info" style="cursor:pointer;" on:click={() => goto('/month-end')}>
      <div style="font-size:20px;font-weight:700;color:var(--info);">📅 月底集中处理</div>
      <div class="label" style="margin-top:6px;">批量办理，逾期拦截不悄悄放行</div>
    </div>
  </div>
</div>

<div class="card">
  <div class="card-title">
    <span>🕒 最新疗程卡记录</span>
    <a href="/list" style="font-size:12px;color:var(--brand);">查看全部 →</a>
  </div>
  {#if stats?.latest?.length}
    <table class="table">
      <thead>
        <tr>
          <th>卡号</th><th>客户</th><th>卡类型</th><th>状态</th><th>子状态</th><th>剩余/总次数</th><th>更新时间</th><th>操作</th>
        </tr>
      </thead>
      <tbody>
        {#each stats.latest as c}
          <tr>
            <td>{c.card_no}</td>
            <td>{c.customer_name}</td>
            <td>{c.card_type}</td>
            <td><span class="tag {c.status === '待核验' ? 'pending' : c.status === '核验失败' ? 'failed' : 'completed'}">{c.status}</span></td>
            <td>
              {#if c.sub_status === '顺利'}<span class="tag sub-normal">顺利</span>
              {:else if c.sub_status === '缺证据'}<span class="tag sub-evidence">缺证据</span>
              {:else if c.sub_status === '逾期'}<span class="tag sub-overdue">逾期</span>
              {:else if c.sub_status === '退回补正'}<span class="tag sub-return">退回补正</span>
              {:else if c.sub_status === '状态冲突'}<span class="tag sub-conflict">状态冲突</span>
              {/if}
            </td>
            <td>{c.remaining_times}/{c.total_times || '-'}</td>
            <td>{c.updated_at?.slice(0, 16)}</td>
            <td><a href="/detail/{c.id}" style="color:var(--brand);font-size:12px;">详情</a></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <div class="empty">暂无记录</div>
  {/if}
</div>
