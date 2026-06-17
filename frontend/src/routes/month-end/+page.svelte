<script>
  import { onMount } from 'svelte';
  import api from '$lib/api';
  import { goto } from '$app/navigation';
  import { auth, can } from '$stores/auth';
  import { subTag, statusTag } from '$lib/tags';

  let cards = [];
  let selected = new Set();
  let batchAction = 'approve';
  let result = null;
  let processing = false;
  let toast = null;

  function showToast(msg, type = 'success') {
    toast = { msg, type };
    setTimeout(() => toast = null, 2500);
  }

  onMount(async () => {
    if (!$auth) { goto('/login'); return; }
    cards = await api.get('/treatment-cards');
  });

  function toggle(id) {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id); else s.add(id);
    selected = s;
  }

  function toggleAll() {
    const unarchived = cards.filter(c => !c.archived).map(c => c.id);
    const currentUnarchived = [...selected].filter(id => cards.find(c => c.id === id) && !cards.find(c => c.id === id).archived);
    if (currentUnarchived.length === unarchived.length && unarchived.length > 0) {
      selected = new Set([...selected].filter(id => !unarchived.includes(id)));
    } else {
      selected = new Set([...selected, ...unarchived]);
    }
  }

  async function doBatch() {
    if (selected.size === 0) { showToast('请先选择要处理的记录', 'error'); return; }
    processing = true; result = null;
    try {
      result = await api.post('/treatment-cards/batch', { ids: [...selected], action: batchAction });
      showToast(`批量完成：成功 ${result.success_count} 条，失败 ${result.failure_count} 条`, result.failure_count ? 'info' : 'success');
      cards = await api.get('/treatment-cards');
      selected = new Set();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      processing = false;
    }
  }

  $: overdueCount = [...selected].reduce((acc, id) => acc + (cards.find(c => c.id === id)?.overdue ? 1 : 0), 0);
  $: pendingCount = [...selected].filter(id => {
    const c = cards.find(x => x.id === id);
    return c && (c.status === '待核验' || c.status === '核验失败');
  }).length;
  $: completedCount = [...selected].filter(id => cards.find(x => x.id === id)?.status === '核验完成').length;
</script>

<div class="card">
  <div class="card-title">
    <span>📅 月底集中处理 · 批量办理</span>
    <span style="font-size:12px;color:var(--gray);">当前身份：{$auth?.role}</span>
  </div>
  <div class="alert info">
    说明：月底批量处理时，<b style="color:var(--danger);">逾期单据不会整批放行</b>，会被单独拦截并写入异常原因；缺证据的单据也会被拦截，需登记员补正后再核验。
  </div>
  <div class="filter-bar">
    <select bind:value={batchAction}>
      {#if can($auth, 'approve')}
        <option value="approve">批量办理核验（审核主管）</option>
      {/if}
      {#if can($auth, 'review')}
        <option value="review">批量复核归档（复核负责人/店长）</option>
      {/if}
    </select>
    <span style="font-size:12px;color:var(--gray);">
      已选 <b>{selected.size}</b> 条
      {#if overdueCount > 0} · <span style="color:var(--danger);">逾期 {overdueCount} 条（将被拦截）</span>{/if}
      {#if batchAction === 'approve'} · 可核验 {pendingCount} 条{/if}
      {#if batchAction === 'review'} · 可归档 {completedCount} 条{/if}
    </span>
    <span style="margin-left:auto;display:flex;gap:8px;">
      <button class="btn ghost" on:click={toggleAll}>全选/反选</button>
      <button class="btn" disabled={selected.size === 0 || processing} on:click={doBatch}>
        {processing ? '处理中...' : `开始批量${batchAction === 'approve' ? '核验' : '归档'}`}
      </button>
    </span>
  </div>
</div>

{#if result}
  <div class="card batch-result">
    <div class="card-title"><span>🎯 批量处理结果</span></div>
    <div class="section">
      <h5 class="ok">✓ 成功（{result.success_count} 条）</h5>
      {#if result.successes?.length}
        <ul>{#each result.successes as s}<li>{s.card_no} · {s.customer}</li>{/each}</ul>
      {:else}<div style="color:var(--gray);font-size:12px;">无</div>{/if}
    </div>
    <div class="section">
      <h5 class="bad">✗ 失败/拦截（{result.failure_count} 条）</h5>
      {#if result.failures?.length}
        <ul>
          {#each result.failures as f}
            <li>
              <b>{f.card_no || '#' + f.id} · {f.customer || ''}</b>
              ：<span style="color:var(--danger);">{f.reason}</span>
              {#if f.cause_type} <span class="tag {subTag(f.cause_type)}">{f.cause_type}</span>{/if}
            </li>
          {/each}
        </ul>
      {:else}<div style="color:var(--gray);font-size:12px;">无</div>{/if}
    </div>
  </div>
{/if}

<div class="card" style="padding:0;">
  <table class="table">
    <thead>
      <tr>
        <th style="width:36px;"><input type="checkbox" checked={selected.size === cards.length && cards.length > 0} on:change={toggleAll} /></th>
        <th>卡号</th><th>客户</th><th>卡类型</th><th>剩余/总</th><th>门店</th><th>截止</th><th>状态</th><th>子状态</th><th>异常</th>
      </tr>
    </thead>
    <tbody>
      {#each cards as c}
        <tr class={c.overdue ? 'overdue' : c.approaching ? 'approaching' : ''}>
          <td><input type="checkbox" checked={selected.has(c.id)} on:change={() => toggle(c.id)} disabled={c.archived} /></td>
          <td>
            <a href="/detail/{c.id}" style="color:var(--brand);">{c.card_no}</a>
            {#if c.remaining_alert}<span class="tag sub-overdue" style="margin-left:4px;">剩{c.remaining_times}次</span>{/if}
            {#if c.archived}<span class="tag sub-archived" style="margin-left:4px;">已归档</span>{/if}
            {#if c.archived && c.interception_summary?.has_interception}
              <span class="tag sub-conflict" style="margin-left:4px;" title="{c.interception_summary.latest_cause}">
                🚫 {c.interception_summary.count} 次
              </span>
            {/if}
            {#if c.archived && can($auth, 'archive')}<a href="/archive/{c.id}" style="margin-left:4px;font-size:11px;color:var(--info);">📦归档包</a>{/if}
          </td>
          <td>{c.customer_name}</td>
          <td>{c.card_type}</td>
          <td>{c.remaining_times}/{c.total_times}</td>
          <td>{c.store_name || '-'}</td>
          <td style={c.overdue ? 'color:var(--danger);font-weight:600;' : c.approaching ? 'color:var(--warn);' : ''}>{c.deadline_at?.slice(0, 10) || '-'}</td>
          <td><span class="tag {statusTag(c.status)}">{c.status}</span></td>
          <td><span class="tag {subTag(c.sub_status)}">{c.sub_status}</span></td>
          <td>
            {#if c.overdue}<span class="tag sub-overdue">逾期</span>{/if}
            {#if !c.has_evidence && c.status !== '核验完成'}<span class="tag sub-evidence">缺证据</span>{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

{#if toast}
  <div class="toast {toast.type}">{toast.msg}</div>
{/if}
