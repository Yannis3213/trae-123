<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import api from '$lib/api';
  import { auth, can } from '$stores/auth';

  let card = null;
  let tab = 'info';
  let showEvidence = false;
  let showNote = false;
  let showAnomaly = false;
  let showApprove = false;
  let showReject = false;
  let evidenceJson = '';
  let noteContent = '';
  let anomaly = { cause_type: '缺证据', description: '' };
  let rejectReason = '';
  let toast = null;
  let toast2 = null;

  function showToast(msg, type = 'success') {
    toast = { msg, type };
    setTimeout(() => toast = null, 2500);
  }

  async function load() {
    if (!$auth) { goto('/login'); return; }
    const id = $page.params.id;
    card = await api.get(`/treatment-cards/${id}`);
    evidenceJson = card.evidence_json || '';
  }

  onMount(load);

  async function saveEvidence() {
    try {
      await api.put(`/treatment-cards/${card.id}/evidence`, { evidence_json: evidenceJson });
      showEvidence = false;
      showToast('证据已补正');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function doApprove() {
    try {
      await api.post(`/treatment-cards/${card.id}/approve`, { version: card.version });
      showApprove = false;
      showToast('核验通过');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function doReject() {
    if (!rejectReason.trim()) { showToast('请填写退回原因', 'error'); return; }
    try {
      await api.post(`/treatment-cards/${card.id}/reject`, { reason: rejectReason });
      showReject = false;
      showToast('已退回补正');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function doReview() {
    try {
      await api.post(`/treatment-cards/${card.id}/review`);
      showToast('复核归档完成');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function saveNote() {
    if (!noteContent.trim()) { showToast('请填写备注', 'error'); return; }
    try {
      await api.post(`/treatment-cards/${card.id}/audit-note`, { content: noteContent });
      showNote = false; noteContent = '';
      showToast('备注已添加');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function saveAnomaly() {
    if (!anomaly.description.trim()) { showToast('请填写异常描述', 'error'); return; }
    try {
      await api.post(`/treatment-cards/${card.id}/anomaly-cause`, anomaly);
      showAnomaly = false; anomaly = { cause_type: '缺证据', description: '' };
      showToast('异常原因已登记');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }
</script>

{#if card}
  <div class="card">
    <div class="card-title">
      <span>📄 {card.card_no} · {card.customer_name} · {card.card_type}</span>
      <div style="display:flex; gap: 8px;">
        <button class="btn ghost" on:click={() => goto('/list')}>← 返回列表</button>
        {#if can($auth, 'evidence') && (card.sub_status === '缺证据' || card.sub_status === '退回补正')}
          <button class="btn" on:click={() => showEvidence = true}>补正证据</button>
        {/if}
        {#if can($auth, 'approve') && (card.status === '待核验' || card.status === '核验失败')}
          <button class="btn" disabled={card.overdue} on:click={() => showApprove = true}>{card.overdue ? '逾期不可核验' : '办理核验'}</button>
          <button class="btn danger" on:click={() => showReject = true}>退回补正</button>
        {/if}
        {#if can($auth, 'review') && card.status === '核验完成'}
          <button class="btn" on:click={doReview}>复核归档</button>
        {/if}
        {#if can($auth, 'note')}
          <button class="btn secondary" on:click={() => showNote = true}>+ 审核备注</button>
        {/if}
        {#if can($auth, 'anomaly')}
          <button class="btn secondary" on:click={() => showAnomaly = true}>+ 异常原因</button>
        {/if}
      </div>
    </div>

    {#if card.overdue}
      <div class="alert danger">⚠️ 此单据已逾期（截止日 {card.deadline_at}），月底批量处理时不会整批放行，请单独处理并登记异常原因。</div>
    {/if}
    {#if !card.has_evidence && card.status !== '核验完成'}
      <div class="alert warn">🔔 剩余提醒：证据材料缺失，核验时会被拦截，需登记员补正。</div>
    {/if}
    {#if card.remaining_alert}
      <div class="alert info">🔔 剩余提醒：仅剩 {card.remaining_times} 次（共 {card.total_times} 次，需跟进客户预约。</div>
    {/if}

    <div class="tabs">
      <div class="tab {tab === 'info' ? 'active' : ''}" on:click={() => tab = 'info'}>基本信息</div>
      <div class="tab {tab === 'consume' ? 'active' : ''}" on:click={() => tab = 'consume'}>消耗记录</div>
      <div class="tab {tab === 'evidence' ? 'active' : ''}" on:click={() => tab = 'evidence'}>证据/附件</div>
      <div class="tab {tab === 'logs' ? 'active' : ''}" on:click={() => tab = 'logs'}>处理日志</div>
      <div class="tab {tab === 'notes' ? 'active' : ''}" on:click={() => tab = 'notes'}>审核备注</div>
      <div class="tab {tab === 'causes' ? 'active' : ''}" on:click={() => tab = 'causes'}>异常原因</div>
    </div>

    {#if tab === 'info'}
      <div class="detail-grid">
        <div class="item"><span class="k">卡号</span><span class="v">{card.card_no}</span></div>
        <div class="item"><span class="k">客户</span><span class="v">{card.customer_name}</span></div>
        <div class="item"><span class="k">卡类型</span><span class="v">{card.card_type}</span></div>
        <div class="item"><span class="k">总次数</span><span class="v">{card.total_times}</span></div>
        <div class="item"><span class="k">已用次数</span><span class="v">{card.used_times}</span></div>
        <div class="item"><span class="k">剩余次数</span><span class="v" style={card.remaining_alert ? 'color:var(--danger);font-weight:600;' : ''}>{card.remaining_times}</span></div>
        <div class="item"><span class="k">美容顾问</span><span class="v">{card.consultant || '-'}</span></div>
        <div class="item"><span class="k">护理师</span><span class="v">{card.therapist || '-'}</span></div>
        <div class="item"><span class="k">门店</span><span class="v">{card.store_name || '-'}</span></div>
        <div class="item"><span class="k">截止日期</span><span class="v" style={card.overdue ? 'color:var(--danger);font-weight:600;' : ''}>{card.deadline_at || '-'}</span></div>
        <div class="item"><span class="k">状态</span><span class="v"><span class="tag {card.status === '待核验' ? 'pending' : card.status === '核验失败' ? 'failed' : 'completed'}">{card.status}</span></span></div>
        <div class="item"><span class="k">子状态</span><span class="v">
          {#if card.sub_status === '顺利'}<span class="tag sub-normal">顺利</span>
          {:else if card.sub_status === '缺证据'}<span class="tag sub-evidence">缺证据</span>
          {:else if card.sub_status === '逾期'}<span class="tag sub-overdue">逾期</span>
          {:else if card.sub_status === '退回补正'}<span class="tag sub-return">退回补正</span>
          {:else if card.sub_status === '状态冲突'}<span class="tag sub-conflict">状态冲突</span>
          {/if}
        </span></div>
        <div class="item"><span class="k">数据版本</span><span class="v">v{card.version}</span></div>
        <div class="item"><span class="k">创建时间</span><span class="v">{card.created_at}</span></div>
        <div class="item"><span class="k">更新时间</span><span class="v">{card.updated_at}</span></div>
      </div>
    {/if}

    {#if tab === 'consume'}
      {#if card.consumptions?.length}
        <table class="table">
          <thead><tr><th>日期</th><th>服务项目</th><th>护理师</th><th>备注</th><th>登记人</th><th>时间</th></tr></thead>
          <tbody>
            {#each card.consumptions as c}
              <tr>
                <td>{c.service_date}</td><td>{c.service_item}</td><td>{c.therapist || '-'}</td>
                <td>{c.remark || '-'}</td><td>{c.created_by}</td><td>{c.created_at?.slice(0, 16)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="empty">暂无消耗记录</div>
      {/if}
    {/if}

    {#if tab === 'evidence'}
      <div style="margin-bottom:14px;">
        <b>证据 JSON：</b>
        <pre style="background:#f8f8f8;padding:10px;border-radius:4px;margin-top:6px;white-space:pre-wrap;word-break:break-all;">{card.evidence_json || '(空)'}</pre>
      </div>
      <b>附件列表：</b>
      {#if card.attachments?.length}
        <table class="table" style="margin-top:6px;">
          <thead><tr><th>文件名</th><th>大小</th><th>上传时间</th></tr></thead>
          <tbody>
            {#each card.attachments as a}
              <tr><td>{a.file_name}</td><td>{Math.round(a.file_size/1024)}KB</td><td>{a.created_at?.slice(0,16)}</td></tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="empty" style="padding:12px;">暂无附件</div>
      {/if}
    {/if}

    {#if tab === 'logs'}
      {#if card.logs?.length}
        {#each card.logs as l}
          <div class="log-item">
          <div class="meta">{l.created_at} · {l.operator_name || '系统'}
            {#if l.old_status || l.new_status}
              <span style="margin-left:8px;color:var(--gray);">
                {#if l.old_status}<span class="tag {l.old_status === '待核验' ? 'pending' : l.old_status === '核验失败' ? 'failed' : 'completed'}">{l.old_status}</span>{/if}
                {#if l.old_status && l.new_status} → {/if}
                {#if l.new_status}<span class="tag {l.new_status === '待核验' ? 'pending' : l.new_status === '核验失败' ? 'failed' : 'completed'}">{l.new_status}</span>{/if}
              </span>
            {/if}
          </div>
          <div><span class="action">{l.action}</span></div>
          {#if l.remark}<div class="remark">{l.remark}</div>{/if}
        </div>
        {/each}
      {:else}
        <div class="empty">暂无日志</div>
      {/if}
    {/if}

    {#if tab === 'notes'}
      {#if card.audit_notes?.length}
        {#each card.audit_notes as n}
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
      {#if card.anomaly_causes?.length}
        {#each card.anomaly_causes as a}
          <div class="log-item">
            <div class="meta">{a.created_at} · {a.operator_name} · <span class="tag {a.cause_type === '缺证据' ? 'sub-evidence' : a.cause_type === '逾期' ? 'sub-overdue' : a.cause_type === '退回补正' ? 'sub-return' : 'sub-conflict'}">{a.cause_type}</span></div>
            <div>{a.description}</div>
          </div>
        {/each}
      {:else}
        <div class="empty">暂无异常原因</div>
      {/if}
    {/if}
  </div>
{:else}
  <div class="empty">加载中...</div>
{/if}

{#if showEvidence}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showEvidence = false)}>
    <div class="modal">
      <div class="modal-header"><h3>补正证据材料</h3><button class="close" on:click={() => showEvidence = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row"><label>证据 JSON</label><textarea rows="6" bind:value={evidenceJson} placeholder='{"signature":"客户已签字确认","photos":3}'></textarea></div>
        <div class="alert info">补正后子状态将从「缺证据/退回补正」自动转为「顺利」。</div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showEvidence = false}>取消</button>
        <button class="btn" on:click={saveEvidence}>确认补正</button>
      </div>
    </div>
  </div>
{/if}

{#if showApprove}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showApprove = false)}>
    <div class="modal">
      <div class="modal-header"><h3>办理核验 · {card?.card_no}</h3><button class="close" on:click={() => showApprove = false}>×</button></div>
      <div class="modal-body">
        {#if !card?.has_evidence}
          <div class="alert danger">⚠️ 剩余提醒缺记录：证据为空且无附件，核验将被拦截并自动写入异常原因。</div>
        {:else}
          <div class="alert info">确认通过核验，状态将变更为「核验完成」。</div>
        {/if}
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showApprove = false}>取消</button>
        <button class="btn" on:click={doApprove}>确认核验</button>
      </div>
    </div>
  </div>
{/if}

{#if showReject}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showReject = false)}>
    <div class="modal">
      <div class="modal-header"><h3>退回补正 · {card?.card_no}</h3><button class="close" on:click={() => showReject = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row"><label>退回原因 *</label><textarea rows="4" bind:value={rejectReason} placeholder="请填写详细退回原因，将作为异常原因留痕"></textarea></div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showReject = false}>取消</button>
        <button class="btn danger" on:click={doReject}>确认退回</button>
      </div>
    </div>
  </div>
{/if}

{#if showNote}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showNote = false)}>
    <div class="modal">
      <div class="modal-header"><h3>添加审核备注</h3><button class="close" on:click={() => showNote = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row"><label>备注内容 *</label><textarea rows="4" bind:value={noteContent}></textarea></div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showNote = false}>取消</button>
        <button class="btn" on:click={saveNote}>提交备注</button>
      </div>
    </div>
  </div>
{/if}

{#if showAnomaly}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showAnomaly = false)}>
    <div class="modal">
      <div class="modal-header"><h3>登记异常原因</h3><button class="close" on:click={() => showAnomaly = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row">
          <label>异常类型</label>
          <select bind:value={anomaly.cause_type}>
            <option>缺证据</option><option>逾期</option><option>退回补正</option><option>状态冲突</option><option>越权</option><option>旧版本</option>
          </select>
        </div>
        <div class="form-row"><label>异常描述 *</label><textarea rows="4" bind:value={anomaly.description}></textarea></div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showAnomaly = false}>取消</button>
        <button class="btn" on:click={saveAnomaly}>登记异常</button>
      </div>
    </div>
  </div>
{/if}

{#if toast}
  <div class="toast {toast.type}">{toast.msg}</div>
{/if}
