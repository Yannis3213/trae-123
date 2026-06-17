<script>
  import { onMount } from 'svelte';
  import api from '$lib/api';
  import { goto } from '$app/navigation';
  import { auth, can } from '$stores/auth';
  import { subTag, statusTag } from '$lib/tags';

  let cards = [];
  let statusFilter = '';
  let keyword = '';
  let showCreate = false;
  let showConsume = false;
  let showReject = false;
  let currentCard = null;
  let toast = null;

  let form = { customer_name: '', card_type: '', total_times: 10, consultant: '', therapist: '', store_name: '', deadline_at: '', evidence_json: '' };
  let consumeForm = { service_item: '', therapist: '', service_date: '', remark: '' };
  let rejectReason = '';
  const evidencePlaceholder = '{"signature":"客户已签","photos":3}（JSON 格式，留空则子状态为缺证据）';

  function showToast(msg, type = 'success') {
    toast = { msg, type };
    setTimeout(() => toast = null, 2500);
  }

  async function load() {
    if (!$auth) { goto('/login'); return; }
    cards = await api.get('/treatment-cards', { params: { status: statusFilter, keyword } });
  }

  $: filtered = cards.filter(c => {
    if (statusFilter && c.status !== statusFilter) return false;
    if (keyword) {
      const kw = keyword.toLowerCase();
      if (!c.card_no.toLowerCase().includes(kw) && !c.customer_name.toLowerCase().includes(kw) && !c.card_type.toLowerCase().includes(kw)) return false;
    }
    return true;
  });

  $: overdueList = filtered.filter(c => c.overdue);
  $: approachingList = filtered.filter(c => !c.overdue && c.approaching);
  $: normalList = filtered.filter(c => !c.overdue && !c.approaching);

  onMount(load);

  async function createCard() {
    try {
      await api.post('/treatment-cards', form);
      showCreate = false;
      showToast('疗程开卡成功');
      form = { customer_name: '', card_type: '', total_times: 10, consultant: '', therapist: '', store_name: '', deadline_at: '', evidence_json: '' };
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  function openConsume(c) {
    currentCard = c;
    consumeForm = { service_item: `${c.card_type}-第${c.used_times + 1}次`, therapist: c.therapist, service_date: new Date().toISOString().slice(0, 10), remark: '' };
    showConsume = true;
  }

  async function doConsume() {
    try {
      const res = await api.post(`/treatment-cards/${currentCard.id}/consumptions`, consumeForm);
      showConsume = false;
      showToast(`消耗登记成功，剩余 ${res.remaining_times} 次`);
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function approveCard(c) {
    try {
      await api.post(`/treatment-cards/${c.id}/approve`, { version: c.version });
      showToast('核验通过');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  function openReject(c) {
    currentCard = c;
    rejectReason = '';
    showReject = true;
  }

  async function doReject() {
    if (!rejectReason.trim()) { showToast('请填写退回原因', 'error'); return; }
    try {
      await api.post(`/treatment-cards/${currentCard.id}/reject`, { reason: rejectReason });
      showReject = false;
      showToast('已退回补正');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }

  async function reviewCard(c) {
    try {
      await api.post(`/treatment-cards/${c.id}/review`);
      showToast('复核归档完成');
      load();
    } catch (e) { showToast(e.message, 'error'); }
  }
</script>

<div class="card">
  <div class="card-title">
    <span>📋 疗程卡记录列表 · 按职责推进</span>
    {#if can($auth, 'create')}
      <button class="btn" on:click={() => showCreate = true}>+ 疗程开卡</button>
    {/if}
  </div>
  <div class="filter-bar">
    <select bind:value={statusFilter}>
      <option value="">全部状态</option>
      <option value="待核验">待核验</option>
      <option value="核验失败">核验失败</option>
      <option value="核验完成">核验完成</option>
    </select>
    <input bind:value={keyword} placeholder="搜索卡号/客户/卡类型" style="width: 240px;" />
    <span style="font-size:12px;color:var(--gray);margin-left:auto;">共 {filtered.length} 条 · 逾期 {overdueList.length} · 临期 {approachingList.length} · 正常 {normalList.length}</span>
  </div>
</div>

<div class="list-page">
  <div class="list-main">
    {#each [['逾期（需单独处理）', 'overdue', overdueList], ['临期（7天内到期）', 'approaching', approachingList], ['正常', 'normal', normalList]] as [title, cls, list]}
      {#if list.length || title === '正常'}
        <div class="group-title {cls}"><span class="dot"></span>{title}（{list.length}）</div>
        <div class="card" style="padding: 0; margin-bottom: 16px;">
          {#if list.length}
            <table class="table">
              <thead>
                <tr>
                  <th>卡号</th><th>客户</th><th>卡类型</th><th>次数</th><th>顾问/护理师</th><th>门店</th><th>截止</th><th>状态</th><th>子状态</th><th>操作</th>
                </tr>
              </thead>
              <tbody>
                {#each list as c}
                  <tr class={c.overdue ? 'overdue' : c.approaching ? 'approaching' : ''}>
                    <td>
                      <a href="/detail/{c.id}" style="color:var(--brand);">{c.card_no}</a>
                      {#if c.remaining_alert}<span class="tag sub-overdue" style="margin-left:4px;">剩余{c.remaining_times}次</span>{/if}
                    </td>
                    <td>{c.customer_name}</td>
                    <td>{c.card_type}</td>
                    <td>
                      {c.remaining_times}/{c.total_times}
                      {#if c.remaining_alert} 🔔{/if}
                    </td>
                    <td>{c.consultant || '-'}/{c.therapist || '-'}</td>
                    <td>{c.store_name || '-'}</td>
                    <td style={c.overdue ? 'color:var(--danger);font-weight:600;' : c.approaching ? 'color:var(--warn);' : ''}>{c.deadline_at?.slice(0, 10) || '-'}</td>
                    <td><span class="tag {statusTag(c.status)}">{c.status}</span></td>
                    <td>
                      <span class="tag {subTag(c.sub_status)}">{c.sub_status}</span>
                      {#if c.archived && c.interception_summary?.has_interception}
                        <span class="tag sub-conflict" style="margin-left:4px;" title="{c.interception_summary.latest_cause}">
                          🚫 {c.interception_summary.count} 次拦截 · 最近：{c.interception_summary.latest_operator}
                        </span>
                      {/if}
                    </td>
                    <td>
                      <div class="actions">
                        <button class="btn sm ghost" on:click={() => goto('/detail/' + c.id)}>详情</button>
                        {#if can($auth, 'consume') && c.remaining_times > 0 && !c.archived}
                          <button class="btn sm secondary" on:click={() => openConsume(c)}>消耗</button>
                        {/if}
                        {#if can($auth, 'evidence') && (c.sub_status === '缺证据' || c.sub_status === '退回补正') && !c.archived}
                          <button class="btn sm" on:click={() => goto('/detail/' + c.id)}>补正</button>
                        {/if}
                        {#if can($auth, 'approve') && (c.status === '待核验' || c.status === '核验失败') && !c.archived}
                          <button class="btn sm" disabled={c.overdue} on:click={() => approveCard(c)}>{c.overdue ? '逾期不可' : '核验'}</button>
                          <button class="btn sm danger" on:click={() => openReject(c)}>退回</button>
                        {/if}
                        {#if can($auth, 'review') && c.status === '核验完成' && !c.archived}
                          <button class="btn sm" on:click={() => reviewCard(c)}>复核归档</button>
                        {/if}
                        {#if c.archived}
                          <span class="tag sub-archived">已归档</span>
                          {#if c.interception_summary?.has_interception}
                            <span class="tag sub-conflict" title="{c.interception_summary.latest_cause}" style="margin-left:4px;">
                              🚫 {c.interception_summary.count} 次拦截
                            </span>
                          {/if}
                          {#if can($auth, 'archive')}
                            <button class="btn sm secondary" on:click={() => goto('/archive/' + c.id)}>📦 归档包</button>
                          {/if}
                        {/if}
                      </div>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <div class="empty">暂无数据</div>
          {/if}
        </div>
      {/if}
    {/each}
  </div>

  <aside class="list-side">
    <div class="role-queue">
      <h4>🔑 我的职责队列</h4>
      <div class="q-item"><span>待处理总数</span><b>{filtered.filter(c => !c.archived).length}</b></div>
      {#if can($auth, 'create')}
        <div class="q-item"><span>待消耗登记</span><b>{filtered.filter(c => c.remaining_times > 0 && c.remaining_times <= 3).length}</b></div>
        <div class="q-item"><span>需补正证据</span><b>{filtered.filter(c => c.sub_status === '缺证据' || c.sub_status === '退回补正').length}</b></div>
      {/if}
      {#if can($auth, 'approve')}
        <div class="q-item"><span>待我核验</span><b>{filtered.filter(c => c.status === '待核验' && !c.overdue).length}</b></div>
        <div class="q-item"><span>逾期拦截</span><b style="color:var(--danger)">{filtered.filter(c => c.overdue).length}</b></div>
      {/if}
      {#if can($auth, 'review')}
        <div class="q-item"><span>待复核归档</span><b>{filtered.filter(c => c.status === '核验完成' && !c.archived).length}</b></div>
        <div class="q-item"><span>已归档</span><b>{filtered.filter(c => c.archived).length}</b></div>
      {/if}
    </div>

    {#if $auth?.role === '门店店长'}
      <div class="role-queue">
        <h4>👥 顾问/护理师记录视图</h4>
        {#each [...new Set(filtered.map(c => c.consultant).filter(Boolean))] as consultant}
          <div class="q-item">
            <span>{consultant}</span>
            <b>{filtered.filter(c => c.consultant === consultant).length}</b>
          </div>
        {/each}
        {#each [...new Set(filtered.map(c => c.therapist).filter(Boolean))] as therapist}
          <div class="q-item">
            <span>{therapist}</span>
            <b>{filtered.filter(c => c.therapist === therapist).length}</b>
          </div>
        {/each}
      </div>
    {/if}

    <div class="role-queue">
      <h4>📌 状态口径</h4>
      <div class="q-item"><span>待核验</span><span class="tag pending">初始</span></div>
      <div class="q-item"><span>核验失败</span><span class="tag failed">退回补正</span></div>
      <div class="q-item"><span>核验完成</span><span class="tag completed">可归档</span></div>
      <div class="q-item"><span>已归档</span><span class="tag sub-archived">终态</span></div>
    </div>
  </aside>
</div>

{#if showCreate}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showCreate = false)}>
    <div class="modal">
      <div class="modal-header"><h3>+ 疗程开卡</h3><button class="close" on:click={() => showCreate = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row"><label>客户姓名 *</label><input bind:value={form.customer_name} placeholder="请输入客户姓名" /></div>
        <div class="form-row"><label>卡类型 *</label><input bind:value={form.card_type} placeholder="如：水光针疗程卡" /></div>
        <div class="form-row"><label>总次数 *</label><input type="number" bind:value={form.total_times} min="1" /></div>
        <div class="form-row"><label>美容顾问</label><input bind:value={form.consultant} placeholder="请输入美容顾问姓名" /></div>
        <div class="form-row"><label>护理师</label><input bind:value={form.therapist} placeholder="请输入护理师姓名" /></div>
        <div class="form-row"><label>门店</label><input bind:value={form.store_name} placeholder="请输入门店名称" /></div>
        <div class="form-row"><label>截止日期</label><input type="date" bind:value={form.deadline_at} /></div>
        <div class="form-row"><label>证据材料</label><textarea rows="3" bind:value={form.evidence_json} placeholder={evidencePlaceholder}></textarea></div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showCreate = false}>取消</button>
        <button class="btn" on:click={createCard}>确认开卡</button>
      </div>
    </div>
  </div>
{/if}

{#if showConsume}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showConsume = false)}>
    <div class="modal">
      <div class="modal-header"><h3>📝 消耗登记 · {currentCard?.card_no}（{currentCard?.customer_name}）</h3><button class="close" on:click={() => showConsume = false}>×</button></div>
      <div class="modal-body">
        <div style="margin-bottom:10px;font-size:13px;color:var(--gray);">
          当前：已用 {currentCard?.used_times} 次 / 总 {currentCard?.total_times} 次 / 剩余 {currentCard?.remaining_times} 次
        </div>
        <div class="form-row"><label>服务日期</label><input type="date" bind:value={consumeForm.service_date} /></div>
        <div class="form-row"><label>服务项目 *</label><input bind:value={consumeForm.service_item} placeholder="请输入服务项目名称" /></div>
        <div class="form-row"><label>护理师</label><input bind:value={consumeForm.therapist} placeholder="护理师姓名" /></div>
        <div class="form-row"><label>备注</label><textarea rows="2" bind:value={consumeForm.remark} placeholder="可选备注"></textarea></div>
        {#if currentCard && currentCard.remaining_times <= 4 && currentCard.remaining_times > 0}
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

{#if showReject}
  <div class="modal-mask" on:click={(e) => e.target.className === 'modal-mask' && (showReject = false)}>
    <div class="modal">
      <div class="modal-header"><h3>↩ 退回补正 · {currentCard?.card_no}</h3><button class="close" on:click={() => showReject = false}>×</button></div>
      <div class="modal-body">
        <div class="form-row"><label>退回原因 *</label><textarea rows="4" bind:value={rejectReason} placeholder="请详细描述需补正内容，将写入异常原因留痕"></textarea></div>
        <div class="alert warn">退回后单据状态变更为「核验失败 / 退回补正」，异常原因将写入 anomaly_causes 表留痕。</div>
      </div>
      <div class="modal-footer">
        <button class="btn ghost" on:click={() => showReject = false}>取消</button>
        <button class="btn danger" on:click={doReject}>确认退回</button>
      </div>
    </div>
  </div>
{/if}

{#if toast}
  <div class="toast {toast.type}">{toast.msg}</div>
{/if}
