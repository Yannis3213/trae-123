<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import api from '$lib/api';
  import { auth, can } from '$stores/auth';
  import { subTag, statusTag } from '$lib/tags';

  let archive = null;
  let tab = 'overview';
  let toast = null;

  function showToast(msg, type = 'success') {
    toast = { msg, type };
    setTimeout(() => toast = null, 2500);
  }

  async function load() {
    if (!$auth) { goto('/login'); return; }
    if (!can($auth, 'archive')) { goto('/list'); return; }
    const id = $page.params.id;
    try {
      archive = await api.get(`/treatment-cards/${id}/archive`);
    } catch (e) {
      showToast(e.message, 'error');
      goto('/list');
    }
  }

  onMount(load);
</script>

{#if archive}
  <div class="card">
    <div class="card-title">
      <span>📦 归档包 · {archive.card.card_no} · {archive.card.customer_name} · {archive.card.card_type}</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn ghost" on:click={() => goto('/detail/' + archive.card.id)}>← 返回详情</button>
        <button class="btn ghost" on:click={() => goto('/list')}>返回列表</button>
        <span class="tag sub-archived" style="font-size:14px;padding:4px 12px;">已归档 · 只读</span>
      </div>
    </div>

    <div class="alert info">
      此归档包为只读视图，由<b>{archive.viewed_by?.role}（{archive.viewed_by?.name}）</b>于 {archive.viewed_at} 查看。
      归档记录的所有变更操作均已被系统拦截，越权尝试已完整留痕。
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-bottom:18px;">
      <div style="background:#f0f9ff;padding:14px;border-radius:6px;text-align:center;">
        <div style="font-size:24px;font-weight:700;color:var(--info);">{archive.stats.total_logs}</div>
        <div style="font-size:11px;color:var(--gray);">处理记录</div>
      </div>
      <div style="background:#f0f9ff;padding:14px;border-radius:6px;text-align:center;">
        <div style="font-size:24px;font-weight:700;color:var(--info);">{archive.stats.total_consumptions}</div>
        <div style="font-size:11px;color:var(--gray);">消耗记录</div>
      </div>
      <div style="background:#f0f9ff;padding:14px;border-radius:6px;text-align:center;">
        <div style="font-size:24px;font-weight:700;color:var(--info);">{archive.stats.total_attachments}</div>
        <div style="font-size:11px;color:var(--gray);">附件</div>
      </div>
      <div style="background:#f0f9ff;padding:14px;border-radius:6px;text-align:center;">
        <div style="font-size:24px;font-weight:700;color:var(--info);">{archive.stats.total_notes}</div>
        <div style="font-size:11px;color:var(--gray);">审核备注</div>
      </div>
      <div style="background:#fef3c7;padding:14px;border-radius:6px;text-align:center;">
        <div style="font-size:24px;font-weight:700;color:var(--warn);">{archive.stats.total_causes}</div>
        <div style="font-size:11px;color:var(--gray);">异常原因</div>
      </div>
      <div style="background:#fef2f2;padding:14px;border-radius:6px;text-align:center;">
        <div style="font-size:24px;font-weight:700;color:var(--danger);">{archive.stats.total_interceptions}</div>
        <div style="font-size:11px;color:var(--gray);">越权拦截</div>
      </div>
    </div>

    <div class="tabs">
      <div class="tab {tab === 'overview' ? 'active' : ''}" on:click={() => tab = 'overview'}>概览</div>
      <div class="tab {tab === 'interception' ? 'active' : ''}" on:click={() => tab = 'interception'}>🚫 越权拦截追溯</div>
      <div class="tab {tab === 'logs' ? 'active' : ''}" on:click={() => tab = 'logs'}>处理记录</div>
      <div class="tab {tab === 'consumptions' ? 'active' : ''}" on:click={() => tab = 'consumptions'}>消耗记录</div>
      <div class="tab {tab === 'attachments' ? 'active' : ''}" on:click={() => tab = 'attachments'}>附件</div>
      <div class="tab {tab === 'notes' ? 'active' : ''}" on:click={() => tab = 'notes'}>审核备注</div>
      <div class="tab {tab === 'causes' ? 'active' : ''}" on:click={() => tab = 'causes'}>异常原因</div>
    </div>

    {#if tab === 'overview'}
      <div class="detail-grid" style="margin-bottom:16px;">
        <div class="item"><span class="k">卡号</span><span class="v">{archive.card.card_no}</span></div>
        <div class="item"><span class="k">客户</span><span class="v">{archive.card.customer_name}</span></div>
        <div class="item"><span class="k">卡类型</span><span class="v">{archive.card.card_type}</span></div>
        <div class="item"><span class="k">门店</span><span class="v">{archive.card.store_name || '-'}</span></div>
        <div class="item"><span class="k">美容顾问</span><span class="v">{archive.card.consultant || '-'}</span></div>
        <div class="item"><span class="k">护理师</span><span class="v">{archive.card.therapist || '-'}</span></div>
        <div class="item"><span class="k">次数</span><span class="v">已用 {archive.card.used_times} / 总 {archive.card.total_times} / 剩余 {archive.card.remaining_times}</span></div>
        <div class="item"><span class="k">状态</span><span class="v"><span class="tag {statusTag(archive.card.status)}">{archive.card.status}</span> / <span class="tag sub-archived">已归档</span></span></div>
        <div class="item"><span class="k">截止日期</span><span class="v">{archive.card.deadline_at || '-'}</span></div>
        <div class="item"><span class="k">创建时间</span><span class="v">{archive.card.created_at}</span></div>
        <div class="item"><span class="k">更新时间</span><span class="v">{archive.card.updated_at}</span></div>
        <div class="item"><span class="k">数据版本</span><span class="v">v{archive.card.version}</span></div>
      </div>
      {#if archive.interception.total_attempts > 0}
        <div class="alert danger">
          🚫 此归档记录共有 <b>{archive.interception.total_attempts}</b> 次越权拦截，拦截操作类型：{archive.interception.actions_blocked.join('、')}
        </div>
      {:else}
        <div class="alert info">此归档记录无越权拦截记录，流程完整合规。</div>
      {/if}
    {/if}

    {#if tab === 'interception'}
      {#if archive.interception.total_attempts === 0}
        <div class="empty">无越权拦截记录</div>
      {:else}
        <div class="alert danger" style="margin-bottom:16px;">
          🚫 越权拦截追溯：共 {archive.interception.total_attempts} 次越权操作被拦截，操作类型：
          {#each archive.interception.actions_blocked as act}<span class="tag sub-conflict" style="margin:0 4px;">{act}</span>{/each}
        </div>

        <h4 style="margin-bottom:8px;color:var(--danger);">异常原因（越权操作类）</h4>
        {#each archive.interception.cause_entries as ac}
          <div class="log-item" style="border-left-color:var(--danger);">
            <div class="meta">{ac.created_at} · {ac.operator_name} · <span class="tag sub-conflict">越权操作</span></div>
            <div>{ac.description}</div>
          </div>
        {/each}

        <h4 style="margin:16px 0 8px;color:var(--warn);">拦截处理日志</h4>
        {#each archive.interception.log_entries as l}
          <div class="log-item" style="border-left-color:var(--warn);">
            <div class="meta">{l.created_at} · {l.operator_name} · <span class="action" style="color:var(--warn);">{l.action}</span></div>
            {#if l.remark}<div class="remark">{l.remark}</div>{/if}
          </div>
        {/each}
      {/if}
    {/if}

    {#if tab === 'logs'}
      {#if archive.logs?.length}
        {#each archive.logs as l}
          <div class="log-item">
            <div class="meta">{l.created_at} · {l.operator_name || '系统'}
              {#if l.old_status || l.new_status}
                <span style="margin-left:8px;color:var(--gray);">
                  {#if l.old_status}<span class="tag {statusTag(l.old_status)}">{l.old_status}</span>{/if}
                  {#if l.old_status && l.new_status} → {/if}
                  {#if l.new_status}<span class="tag {statusTag(l.new_status)}">{l.new_status}</span>{/if}
                </span>
              {/if}
            </div>
            <div><span class="action">{l.action}</span></div>
            {#if l.remark}<div class="remark">{l.remark}</div>{/if}
          </div>
        {/each}
      {:else}
        <div class="empty">暂无处理记录</div>
      {/if}
    {/if}

    {#if tab === 'consumptions'}
      {#if archive.consumptions?.length}
        <table class="table">
          <thead><tr><th>日期</th><th>服务项目</th><th>护理师</th><th>备注</th><th>登记人</th><th>时间</th></tr></thead>
          <tbody>
            {#each archive.consumptions as c}
              <tr>
                <td>{c.service_date}</td><td>{c.service_item}</td><td>{c.therapist || '-'}</td>
                <td>{c.remark || '-'}</td><td>{c.operator_name || '-'}</td><td>{c.created_at?.slice(0, 16)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="empty">暂无消耗记录</div>
      {/if}
    {/if}

    {#if tab === 'attachments'}
      {#if archive.attachments?.length}
        <table class="table">
          <thead><tr><th>文件名</th><th>大小</th><th>上传人</th><th>上传时间</th></tr></thead>
          <tbody>
            {#each archive.attachments as a}
              <tr>
                <td>{a.file_name}</td>
                <td>{Math.round(a.file_size/1024)}KB</td>
                <td>{a.operator_name || '-'}</td>
                <td>{a.created_at?.slice(0, 16)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="empty">暂无附件</div>
      {/if}
    {/if}

    {#if tab === 'notes'}
      {#if archive.audit_notes?.length}
        {#each archive.audit_notes as n}
          <div class="log-item">
            <div class="meta">{n.created_at} · {n.operator_name}</div>
            <div>{n.content}</div>
          </div>
        {/each}
      {:else}
        <div class="empty">暂无审核备注</div>
      {/if}
    {/if}

    {#if tab === 'causes'}
      {#if archive.anomaly_causes?.length}
        {#each archive.anomaly_causes as a}
          <div class="log-item" style={a.cause_type === '越权操作' ? 'border-left-color:var(--danger);' : ''}>
            <div class="meta">{a.created_at} · {a.operator_name} · <span class="tag {subTag(a.cause_type)}">{a.cause_type}</span></div>
            <div>{a.description}</div>
          </div>
        {/each}
      {:else}
        <div class="empty">暂无异常原因</div>
      {/if}
    {/if}
  </div>
{:else}
  <div class="empty">加载归档包中...</div>
{/if}

{#if toast}
  <div class="toast {toast.type}">{toast.msg}</div>
{/if}
