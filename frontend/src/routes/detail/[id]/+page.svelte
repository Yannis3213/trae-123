<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import api from '$lib/api';
  import { auth, can } from '$stores/auth';
  import { subTag, statusTag } from '$lib/tags';

  let card = null;
  let tab = 'info';
  let showEvidence = false;
  let showConsume = false;
  let showNote = false;
  let showAnomaly = false;
  let showApprove = false;
  let showReject = false;
  let showUpload = false;
  let evidenceJson = '';
  let noteContent = '';
  let anomaly = { cause_type: '缺证据', description: '' };
  let rejectReason = '';
  let consumeForm = { service_item: '', therapist: '', service_date: '', remark: '' };
  let uploadForm = { file_name: '', file_url: '' };
  let toast = null;
  const evidencePlaceholder = '{"signature":"客户已签字确认","photos":3}';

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
      showToast('证据已补正，子状态已恢复为「顺利」');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  function openConsume() {
    consumeForm = {
      service_item: `${card.card_type}-第${card.used_times + 1}次`,
      therapist: card.therapist,
      service_date: new Date().toISOString().slice(0, 10),
      remark: ''
    };
    showConsume = true;
  }

  async function doConsume() {
    try {
      const res = await api.post(`/treatment-cards/${card.id}/consumptions`, consumeForm);
      showConsume = false;
      showToast(`消耗登记成功，剩余 ${res.remaining_times} 次`);
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function doApprove() {
    try {
      await api.post(`/treatment-cards/${card.id}/approve`, { version: card.version });
      showApprove = false;
      showToast('核验通过，状态已变更为「核验完成」');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function doReject() {
    if (!rejectReason.trim()) { showToast('请填写退回原因', 'error'); return; }
    try {
      await api.post(`/treatment-cards/${card.id}/reject`, { reason: rejectReason });
      showReject = false;
      showToast('已退回补正，异常原因已写入留痕');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function doReview() {
    try {
      await api.post(`/treatment-cards/${card.id}/review`);
      showToast('复核归档完成，子状态已变更为「已归档」');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function saveNote() {
    if (!noteContent.trim()) { showToast('请填写备注', 'error'); return; }
    try {
      await api.post(`/treatment-cards/${card.id}/audit-note`, { content: noteContent });
      showNote = false; noteContent = '';
      showToast('备注已添加，处理日志已留痕');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function saveAnomaly() {
    if (!anomaly.description.trim()) { showToast('请填写异常描述', 'error'); return; }
    try {
      await api.post(`/treatment-cards/${card.id}/anomaly-cause`, anomaly);
      showAnomaly = false; anomaly = { cause_type: '缺证据', description: '' };
      showToast('异常原因已登记，处理日志已留痕');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function doUpload() {
    if (!uploadForm.file_name.trim() || !uploadForm.file_url.trim()) {
      showToast('请填写文件名和文件路径', 'error'); return;
    }
    try {
      await api.post('/attachments', {
        business_type: 'treatment_card',
        business_id: card.id,
        file_name: uploadForm.file_name,
        file_url: uploadForm.file_url
      });
      showUpload = false;
      uploadForm = { file_name: '', file_url: '' };
      showToast('附件上传成功');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function deleteAttachment(aid, fileName) {
    if (!confirm(`确认删除附件「${fileName}」？`)) return;
    try {
      await api.delete(`/attachments/${aid}`);
      showToast('附件已删除');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }
</script>

{#if card}
  <div class="card">
    <div class="card-title">
      <span>📄 {card.card_no} · {card.customer_name} · {card.card_type}</span>
      <div style="display:flex; gap: 8px; flex-wrap: wrap;">
        <button class="btn ghost" on:click={() => goto('/list')}>← 返回列表</button>
        {#if can($auth, 'consume') && card.remaining_times > 0 && !card.archived}
          <button class="btn secondary" on:click={openConsume}>📝 消耗登记</button>
        {/if}
        {#if can($auth, 'evidence') && (card.sub_status === '缺证据' || card.sub_status === '退回补正') && !card.archived}
          <button class="btn" on:click={() => showEvidence = true}>补正证据</button>
        {/if}
        {#if can($auth, 'approve') && (card.status === '待核验' || card.status === '核验失败') && !card.archived}
          <button class="btn" disabled={card.overdue} on:click={() => showApprove = true}>{card.overdue ? '逾期不可核验' : '办理核验'}</button>
          <button class="btn danger" on:click={() => showReject = true}>退回补正</button>
        {/if}
        {#if can($auth, 'review') && card.status === '核验完成' && !card.archived}
          <button class="btn" on:click={doReview}>复核归档</button>
        {/if}
        {#if card.archived}
          <span class="tag sub-archived" style="font-size:14px;padding:4px 12px;">已归档</span>
          {#if card.interception_summary?.has_interception}
            <span class="tag sub-conflict" style="font-size:13px;padding:4px 10px;" title="{card.interception_summary.latest_cause}">
              🚫 {card.interception_summary.count} 次越权拦截 · 最近：{card.interception_summary.latest_operator}
            </span>
          {/if}
        {/if}
        {#if can($auth, 'attachment_create') && !card.archived}
          <button class="btn secondary" on:click={() => showUpload = true}>+ 上传附件</button>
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
    {#if card.archived && card.interception_summary?.has_interception}
      <div class="alert danger">
        🚫 <b>越权拦截追溯</b>：此归档记录共有 <b>{card.interception_summary.count}</b> 次越权操作被系统拦截，
        最近一次：<b>{card.interception_summary.latest_operator}</b> 尝试
        <span style="background:#fef2f2;padding:2px 6px;border-radius:4px;color:var(--danger);">{card.interception_summary.latest_cause_short}</span>
        <a href="/archive/{card.id}" style="margin-left:12px;color:var(--brand);font-weight:600;">查看完整归档包 →</a>
      </div>
    {/if}
    {#if card.archived && !card.interception_summary?.has_interception}
      <div class="alert info">
        ✅ 此记录已复核归档，流程完整合规，无越权拦截记录。
        <a href="/archive/{card.id}" style="margin-left:12px;color:var(--brand);font-weight:600;">查看归档包 →</a>
      </div>
    {/if}
    {#if !card.has_evidence && card.status !== '核验完成'}
      <div class="alert warn">🔔 剩余提醒：证据材料缺失，核验时会被拦截（提示"剩余提醒缺记录时不能悄悄放行"），需登记员补正。</div>
    {/if}
    {#if card.remaining_alert}
      <div class="alert info">🔔 剩余提醒：仅剩 {card.remaining_times} 次 / 共 {card.total_times} 次，需跟进客户预约。</div>
    {/if}

    <div class="tabs">
      <div class="tab {tab === 'info' ? 'active' : ''}" on:click={() => tab = 'info'}>基本信息</div>
      <div class="tab {tab === 'consume' ? 'active' : ''}" on:click={() => tab = 'consume'}>消耗记录</div>
      <div class="tab {tab === 'evidence' ? 'active' : ''}" on:click={() => tab = 'evidence'}>证据/附件</div>
      <div class="tab {tab === 'logs' ? 'active' : ''}" on:click={() => tab = 'logs'}>处理日志</div>
      <div class="tab {tab === 'notes' ? 'active' : ''}" on:click={() => tab = 'notes'}>审核备注</div>
      <div class="tab {tab === 'causes' ? 'active' : ''}" on:click={() => tab = 'causes'}>异常原因</div>
      {#if card.archived}
        <div class="tab {tab === 'archive' ? 'active' : ''}" on:click={() => tab = 'archive'} style="color:var(--info);">📦 归档包</div>
      {/if}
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
        <div class="item"><span class="k">状态</span><span class="v"><span class="tag {statusTag(card.status)}">{card.status}</span></span></div>
        <div class="item"><span class="k">子状态</span><span class="v"><span class="tag {subTag(card.sub_status)}">{card.sub_status}</span></span></div>
        <div class="item"><span class="k">数据版本</span><span class="v">v{card.version}</span></div>
        <div class="item"><span class="k">创建时间</span><span class="v">{card.created_at}</span></div>
        <div class="item"><span class="k">更新时间</span><span class="v">{card.updated_at}</span></div>
        <div class="item"><span class="k">有证据</span><span class="v">{card.has_evidence ? '是' : '否（缺证据）'}</span></div>
      </div>
    {/if}

    {#if tab === 'consume'}
      <div style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:13px;color:var(--gray);">共 {card.consumptions?.length || 0} 条消耗记录</span>
        {#if can($auth, 'consume') && card.remaining_times > 0 && !card.archived}
          <button class="btn sm" on:click={openConsume}>+ 消耗登记</button>
        {/if}
      </div>
      {#if card.consumptions?.length}
        <table class="table">
          <thead><tr><th>日期</th><th>服务项目</th><th>护理师</th><th>备注</th><th>登记人</th><th>时间</th></tr></thead>
          <tbody>
            {#each card.consumptions as c}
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

    {#if tab === 'evidence'}
      <div style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <b>证据 JSON</b>
          {#if can($auth, 'evidence') && (card.sub_status === '缺证据' || card.sub_status === '退回补正') && !card.archived}
            <button class="btn sm" on:click={() => showEvidence = true}>补正证据</button>
          {/if}
        </div>
        <pre style="background:#f8f8f8;padding:10px;border-radius:4px;white-space:pre-wrap;word-break:break-all;">{card.evidence_json || '(空 — 缺证据)'}</pre>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <b>附件列表（{card.attachments?.length || 0}）</b>
        {#if can($auth, 'attachment_create') && !card.archived}
          <button class="btn sm secondary" on:click={() => showUpload = true}>+ 上传附件</button>
        {/if}
      </div>
      {#if card.attachments?.length}
        <table class="table">
          <thead><tr><th>文件名</th><th>大小</th><th>上传人</th><th>上传时间</th><th>操作</th></tr></thead>
          <tbody>
            {#each card.attachments as a}
              <tr>
                <td>{a.file_name}</td>
                <td>{Math.round(a.file_size/1024)}KB</td>
                <td>{a.operator_name || '-'}</td>
                <td>{a.created_at?.slice(0,16)}</td>
                <td>
                  {#if can($auth, 'attachment_delete') && !card.archived}
                    <button class="btn sm danger" on:click={() => deleteAttachment(a.id, a.file_name)}>删除</button>
                  {/if}
                </td>
              </tr>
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
        <div class="empty">暂无日志</div>
      {/if}
    {/if}

    {#if tab === 'notes'}
      {#if can($auth, 'note')}
        <div style="margin-bottom:12px;">
          <button class="btn sm secondary" on:click={() => showNote = true}>+ 添加审核备注</button>
        </div>
      {/if}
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
      {#if can($auth, 'anomaly')}
        <div style="margin-bottom:12px;">
          <button class="btn sm secondary" on:click={() => showAnomaly = true}>+ 登记异常原因</button>
        </div>
      {/if}
      {#if card.anomaly_causes?.length}
        {#each card.anomaly_causes as a}
          <div class="log-item">
            <div class="meta">{a.created_at} · {a.operator_name} · <span class="tag {subTag(a.cause_type)}">{a.cause_type}</span></div>
            <div>{a.description}</div>
          </div>
        {/each}
      {:else}
        <div class="empty">暂无异常原因</div>
      {/if}
    {/if}

    {#if tab === 'archive' && card.archived}
      <div class="alert info" style="margin-bottom:16px;">
        📦 归档包为只读视图，包含归档记录的完整追溯信息。所有变更操作已被拦截。
        <a href="/archive/{card.id}" style="color:var(--brand);font-weight:600;margin-left:8px;">查看完整归档包 →</a>
      </div>
      <div class="detail-grid" style="margin-bottom:16px;">
        <div class="item"><span class="k">卡号</span><span class="v">{card.card_no}</span></div>
        <div class="item"><span class="k">客户</span><span class="v">{card.customer_name}</span></div>
        <div class="item"><span class="k">状态</span><span class="v"><span class="tag {statusTag(card.status)}">{card.status}</span> / <span class="tag sub-archived">已归档</span></span></div>
        <div class="item"><span class="k">次数</span><span class="v">已用 {card.used_times} / 总 {card.total_times} / 剩余 {card.remaining_times}</span></div>
      </div>
      <div style="display:flex;gap:12px;margin-bottom:16px;">
        <div style="flex:1;background:#f0f9ff;padding:10px;border-radius:6px;text-align:center;">
          <div style="font-size:20px;font-weight:700;color:var(--info);">{card.logs?.length || 0}</div>
          <div style="font-size:11px;color:var(--gray);">处理记录</div>
        </div>
        <div style="flex:1;background:#f0f9ff;padding:10px;border-radius:6px;text-align:center;">
          <div style="font-size:20px;font-weight:700;color:var(--info);">{card.attachments?.length || 0}</div>
          <div style="font-size:11px;color:var(--gray);">附件</div>
        </div>
        <div style="flex:1;background:#f0f9ff;padding:10px;border-radius:6px;text-align:center;">
          <div style="font-size:20px;font-weight:700;color:var(--info);">{card.audit_notes?.length || 0}</div>
          <div style="font-size:11px;color:var(--gray);">审核备注</div>
        </div>
        <div style="flex:1;background:#fef2f2;padding:10px;border-radius:6px;text-align:center;">
          <div style="font-size:20px;font-weight:700;color:var(--danger);">{card.anomaly_causes?.filter(a => a.cause_type === '越权操作').length || 0}</div>
          <div style="font-size:11px;color:var(--gray);">越权拦截</div>
        </div>
      </div>
      {#if card.anomaly_causes?.filter(a => a.cause_type === '越权操作').length}
        <div style="margin-bottom:12px;">
          <b style="color:var(--danger);">🚫 越权拦截追溯</b>
          {#each card.anomaly_causes.filter(a => a.cause_type === '越权操作') as ac}
            <div class="log-item" style="border-left-color:var(--danger);">
              <div class="meta">{ac.created_at} · {ac.operator_name} · <span class="tag sub-conflict">越权操作</span></div>
              <div>{ac.description}</div>
            </div>
          {/each}
        </div>
      {/if}
      {#if card.logs?.filter(l => l.action.includes('拦截')).length}
        <div style="margin-bottom:12px;">
          <b>拦截操作日志</b>
          {#each card.logs.filter(l => l.action.includes('拦截')) as l}
            <div class="log-item" style="border-left-color:var(--warn);">
              <div class="meta">{l.created_at} · {l.operator_name} · <span class="action" style="color:var(--warn);">{l.action}</span></div>
              {#if l.remark}<div class="remark">{l.remark}</div>{/if}
            </div>
          {/each}
        </div>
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
        <div class="form-row"><label>证据 JSON</label><textarea rows="6" bind:value={evidenceJson} placeholder={evidencePlaceholder}></textarea></div>
        <div class="alert info">补正后子状态将从「{card?.sub_status}」自动转为「顺利」，同时自动写入审核备注留痕。</div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showEvidence = false}>取消</button>
        <button class="btn" on:click={saveEvidence}>确认补正</button>
      </div>
    </div>
  </div>
{/if}

{#if showConsume}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showConsume = false)}>
    <div class="modal">
      <div class="modal-header"><h3>📝 消耗登记 · {card?.card_no}</h3><button class="close" on:click={() => showConsume = false}>×</button></div>
      <div class="modal-body">
        <div style="margin-bottom:10px;font-size:13px;color:var(--gray);">
          当前：已用 {card?.used_times} 次 / 总 {card?.total_times} 次 / 剩余 {card?.remaining_times} 次
        </div>
        <div class="form-row"><label>服务日期</label><input type="date" bind:value={consumeForm.service_date} /></div>
        <div class="form-row"><label>服务项目 *</label><input bind:value={consumeForm.service_item} placeholder="请输入服务项目名称" /></div>
        <div class="form-row"><label>护理师</label><input bind:value={consumeForm.therapist} placeholder="护理师姓名" /></div>
        <div class="form-row"><label>备注</label><textarea rows="2" bind:value={consumeForm.remark} placeholder="可选备注"></textarea></div>
        {#if card && card.remaining_times <= 4 && card.remaining_times > 0}
          <div class="alert warn">⚠️ 消耗后剩余次数将≤3次，将自动触发剩余提醒。</div>
        {/if}
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showConsume = false}>取消</button>
        <button class="btn" on:click={doConsume}>确认登记</button>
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
          <div class="alert danger">⚠️ 剩余提醒缺记录：证据为空且无附件，核验将被拦截并自动写入异常原因（"剩余提醒缺记录时不能悄悄放行"）。</div>
        {:else}
          <div class="alert info">确认通过核验，状态将变更为「核验完成 / 顺利」。</div>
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
        <div class="alert warn">退回后单据状态变更为「核验失败 / 退回补正」，退回原因将写入 anomaly_causes 和 processing_logs 留痕。</div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showReject = false}>取消</button>
        <button class="btn danger" on:click={doReject}>确认退回</button>
      </div>
    </div>
  </div>
{/if}

{#if showUpload}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showUpload = false)}>
    <div class="modal">
      <div class="modal-header"><h3>上传附件</h3><button class="close" on:click={() => showUpload = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row"><label>文件名 *</label><input bind:value={uploadForm.file_name} placeholder="如：客户签字确认单.jpg" /></div>
        <div class="form-row"><label>文件路径 *</label><input bind:value={uploadForm.file_url} placeholder="如：/static/uploads/sign.jpg" /></div>
        <div class="alert info">上传后该疗程卡的证据状态将更新（有附件 = 有证据），上传动作将写入处理日志留痕。</div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showUpload = false}>取消</button>
        <button class="btn" on:click={doUpload}>确认上传</button>
      </div>
    </div>
  </div>
{/if}

{#if showNote}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showNote = false)}>
    <div class="modal">
      <div class="modal-header"><h3>添加审核备注</h3><button class="close" on:click={() => showNote = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row"><label>备注内容 *</label><textarea rows="4" bind:value={noteContent} placeholder="请输入审核备注内容"></textarea></div>
        <div class="alert info">备注将同时写入 audit_notes 表和 processing_logs 表留痕。</div>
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
        <div class="form-row"><label>异常描述 *</label><textarea rows="4" bind:value={anomaly.description} placeholder="请输入异常描述"></textarea></div>
        <div class="alert info">异常原因将同时写入 anomaly_causes 表和 processing_logs 表留痕。</div>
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
