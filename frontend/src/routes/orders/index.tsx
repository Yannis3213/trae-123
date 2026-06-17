import { createSignal, onMount, For, Show } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { api } from '~/lib/api';
import { user, STATUS_COLORS, WARNING_COLORS, STATUSES, BUSINESS_LINES } from '~/lib/store';

export default function PlanOrders() {
  const nav = useNavigate();
  const [orders, setOrders] = createSignal([]);
  const [stats, setStats] = createSignal([]);
  const [businessStats, setBusinessStats] = createSignal([]);
  const [selected, setSelected] = createSignal(new Set());
  const [showBatch, setShowBatch] = createSignal(false);
  const [showCreate, setShowCreate] = createSignal(false);
  const [showTakeOrder, setShowTakeOrder] = createSignal(null);
  const [handlers, setHandlers] = createSignal([]);

  const [fStatus, setFStatus] = createSignal('');
  const [fBusiness, setFBusiness] = createSignal('');
  const [fKeyword, setFKeyword] = createSignal('');
  const [fWarning, setFWarning] = createSignal('');
  const [fOverdue, setFOverdue] = createSignal('');
  const [fReturned, setFReturned] = createSignal('');

  const [batchStatus, setBatchStatus] = createSignal('已接单');
  const [batchRemark, setBatchRemark] = createSignal('');
  const [batchNextHandlerId, setBatchNextHandlerId] = createSignal('');
  const [batchResult, setBatchResult] = createSignal(null);

  const [takeNextHandlerId, setTakeNextHandlerId] = createSignal('');

  const [form, setForm] = createSignal({ title: '', business_line: '广告投放', amount: '', budget: '', deadline: '', current_handler_id: '', next_handler_id: '', shop_owner_id: '', operator_id: '', remark: '' });

  const load = async () => {
    try {
      const r = await api.getPlanOrders({ status: fStatus(), business_line: fBusiness(), keyword: fKeyword(), warning_level: fWarning(), is_overdue: fOverdue(), is_returned: fReturned() });
      setOrders(r.list);
      setStats(r.stats);
      setBusinessStats(r.businessStats);
    } catch (e) {}
  };

  onMount(async () => {
    load();
    try { setHandlers(await api.getHandlers()); } catch (e) {}
  });

  const toggleSel = (id) => {
    const s = new Set(selected());
    if (s.has(id)) s.delete(id); else s.add(id);
    setSelected(s);
  };

  const toggleAll = () => {
    if (selected().size === orders().length) setSelected(new Set());
    else setSelected(new Set(orders().map(o => o.id)));
  };

  const statusCount = (s) => stats()?.find(x => x.status === s)?.cnt || 0;
  const totalCount = () => statusCount('待接单') + statusCount('已接单') + statusCount('验收通过');

  const shopOwners = () => handlers().filter(h => h.role === 'shop_owner');

  const runBatch = async () => {
    if (selected().size === 0) return alert('请先选择投放计划单');
    try {
      const body = { ids: Array.from(selected()), status: batchStatus(), remark: batchRemark(), action: '批量状态变更' };
      if (batchStatus() !== '验收通过' && batchNextHandlerId()) body.next_handler_id = batchNextHandlerId();
      const r = await api.batchProcess(body);
      setBatchResult(r);
      setSelected(new Set());
      load();
    } catch (e) {
      alert(e.message);
    }
  };

  const doSingleStatus = async (o, status, action) => {
    try {
      const body = { status, action };
      if (status !== '验收通过' && o.next_handler_id) body.next_handler_id = o.next_handler_id;
      await api.updateStatus(o.id, body);
      load();
    } catch (e) { alert(e.message); }
  };

  const doTakeOrder = async () => {
    const o = showTakeOrder();
    if (!o) return;
    try {
      await api.updateStatus(o.id, { status: '已接单', action: '接单', next_handler_id: takeNextHandlerId() || undefined });
      setShowTakeOrder(null);
      setTakeNextHandlerId('');
      load();
    } catch (e) { alert(e.message); }
  };

  const doReturn = async (o) => {
    const reason = prompt('请输入退回补正原因：');
    if (!reason) return;
    try { await api.returnOrder(o.id, { reason }); load(); } catch (e) { alert(e.message); }
  };

  const submitCreate = async () => {
    try {
      await api.createPlanOrder(form());
      setShowCreate(false);
      load();
      setForm({ title: '', business_line: '广告投放', amount: '', budget: '', deadline: '', current_handler_id: '', next_handler_id: '', shop_owner_id: '', operator_id: '', remark: '' });
    } catch (e) { alert(e.message); }
  };

  return (
    <div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-num">{totalCount()}</div><div class="stat-label">投放计划单总数</div></div>
        <For each={STATUSES}>{s => (
          <div class="stat-card"><div class="stat-num" style={{color: STATUS_COLORS[s]}}>{statusCount(s)}</div><div class="stat-label">{s}</div></div>
        )}</For>
      </div>

      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <select value={fStatus()} onChange={(e) => { setFStatus(e.target.value); load(); }}>
              <option value="">全部状态</option>
              <For each={STATUSES}>{s => <option value={s}>{s}</option>}</For>
            </select>
            <select value={fBusiness()} onChange={(e) => { setFBusiness(e.target.value); load(); }}>
              <option value="">全部业务线</option>
              <For each={BUSINESS_LINES}>{b => <option value={b}>{b}</option>}</For>
            </select>
            <select value={fWarning()} onChange={(e) => { setFWarning(e.target.value); load(); }}>
              <option value="">全部预警</option>
              <option value="正常">正常</option><option value="预警">预警</option><option value="紧急">紧急</option>
            </select>
            <select value={fOverdue()} onChange={(e) => { setFOverdue(e.target.value); load(); }}>
              <option value="">逾期</option><option value="1">是</option><option value="0">否</option>
            </select>
            <select value={fReturned()} onChange={(e) => { setFReturned(e.target.value); load(); }}>
              <option value="">退回</option><option value="1">是</option><option value="0">否</option>
            </select>
            <input placeholder="搜索单号/标题" value={fKeyword()} onInput={(e) => setFKeyword(e.target.value)} onKeyDown={(e) => e.key==='Enter' && load()} />
          </div>
          <button class="btn btn-default" onClick={load}>刷新</button>
          <button class="btn" onClick={() => setShowBatch(true)} disabled={selected().size === 0}>批量处理（{selected().size}）</button>
          <Show when={user()?.role === 'register' || user()?.role === 'admin'}>
            <button class="btn btn-success" onClick={() => setShowCreate(true)}>新建投放计划单</button>
          </Show>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:36px;"><input type="checkbox" checked={selected().size === orders().length && orders().length > 0} onChange={toggleAll} /></th>
              <th>单号</th>
              <th>标题</th>
              <th>业务线</th>
              <th>金额</th>
              <th>状态</th>
              <th>证据</th>
              <th>当前处理人</th>
              <th>下一处理人</th>
              <th>预警</th>
              <th>截止</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <For each={orders()}>{o => (
              <tr>
                <td><input type="checkbox" checked={selected().has(o.id)} onChange={() => toggleSel(o.id)} /></td>
                <td><a onClick={() => nav(`/orders/${o.id}`)} style="cursor:pointer;">{o.order_no}</a></td>
                <td>
                  {o.title}
                  <Show when={o.abnormal_reason}><div style="color:#f56c6c;font-size:12px;margin-top:2px;"><span class="badge-dot red" />{o.abnormal_reason}</div></Show>
                  <Show when={o.conflict_note}><div style="color:#e6a23c;font-size:12px;margin-top:2px;"><span class="badge-dot yellow" />{o.conflict_note}</div></Show>
                  <Show when={o.return_reason}><div style="color:#f56c6c;font-size:12px;margin-top:2px;">退回原因：{o.return_reason}</div></Show>
                </td>
                <td>{o.business_line}</td>
                <td>¥{(o.amount||0).toLocaleString()}</td>
                <td><span class="tag" style={{background: STATUS_COLORS[o.status]}}>{o.status}</span></td>
                <td>
                  <span class={`badge-dot ${o.evidence_status === '已提交' ? 'green' : 'yellow'}`} />
                  {o.evidence_status}
                  <Show when={o.attachment_count > 0}><span style="color:#909399;margin-left:4px;">({o.attachment_count})</span></Show>
                </td>
                <td>{o.current_handler_name || '-'}</td>
                <td>{o.next_handler_name || '-'}</td>
                <td>
                  <span style={{color: WARNING_COLORS[o.warning_level]}}>
                    <span class={`badge-dot ${o.warning_level === '正常' ? 'green' : o.warning_level === '预警' ? 'yellow' : 'red'}`} />
                    {o.warning_level}
                  </span>
                  <Show when={o.is_overdue}><div style="color:#f56c6c;font-size:12px;">已逾期</div></Show>
                  <Show when={o.is_returned}><div style="color:#e6a23c;font-size:12px;">已退回</div></Show>
                </td>
                <td>{o.deadline?.slice(0,10) || '-'}</td>
                <td>
                  <div style="display:flex;gap:4px;flex-wrap:wrap;">
                    <button class="btn btn-sm btn-default" onClick={() => nav(`/orders/${o.id}`)}>详情</button>
                    <Show when={o.status === '待接单' && (user()?.role === 'operator' || user()?.role === 'admin')}>
                      <button class="btn btn-sm" onClick={() => { setShowTakeOrder(o); setTakeNextHandlerId(''); }}>接单</button>
                    </Show>
                    <Show when={o.status === '已接单' && (user()?.role === 'shop_owner' || user()?.role === 'admin')}>
                      <button class="btn btn-sm btn-success" onClick={() => doSingleStatus(o, '验收通过', '验收通过')}>验收通过</button>
                    </Show>
                    <Show when={o.status === '已接单' && (user()?.role === 'shop_owner' || user()?.role === 'admin')}>
                      <button class="btn btn-sm btn-warning" onClick={() => doReturn(o)}>退回补正</button>
                    </Show>
                  </div>
                </td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </div>

      <Show when={showTakeOrder()}>
        <div class="modal-mask" onClick={() => setShowTakeOrder(null)}>
          <div class="modal" onClick={(e) => e.stopPropagation()} style="width:420px;">
            <div class="modal-header"><strong>接单 - 选择下一处理人</strong><button onClick={() => setShowTakeOrder(null)}>✕</button></div>
            <div class="modal-body">
              <div style="margin-bottom:12px;">单号：<strong>{showTakeOrder()?.order_no}</strong></div>
              <div class="form-item">
                <label>下一处理人（店铺负责人）</label>
                <select value={takeNextHandlerId()} onChange={(e) => setTakeNextHandlerId(e.target.value)}>
                  <option value="">请选择店铺负责人</option>
                  <For each={shopOwners()}>{h => <option value={h.id}>{h.name}</option>}</For>
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowTakeOrder(null)}>取消</button>
              <button class="btn" onClick={doTakeOrder}>确认接单</button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={showBatch()}>
        <div class="modal-mask" onClick={() => !batchResult() && setShowBatch(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header"><strong>批量处理投放计划单</strong><button onClick={() => { setShowBatch(false); setBatchResult(null); }}>✕</button></div>
            <Show when={!batchResult()}>
              <div class="modal-body">
                <div style="margin-bottom:12px;">已选择 {selected().size} 条投放计划单</div>
                <div class="form-item">
                  <label>目标状态</label>
                  <select value={batchStatus()} onChange={(e) => { setBatchStatus(e.target.value); setBatchNextHandlerId(''); }}>
                    <For each={STATUSES}>{s => <option value={s}>{s}</option>}</For>
                  </select>
                </div>
                <Show when={batchStatus() === '已接单'}>
                  <div class="form-item">
                    <label>下一处理人（店铺负责人）</label>
                    <select value={batchNextHandlerId()} onChange={(e) => setBatchNextHandlerId(e.target.value)}>
                      <option value="">请选择店铺负责人</option>
                      <For each={shopOwners()}>{h => <option value={h.id}>{h.name}</option>}</For>
                    </select>
                  </div>
                </Show>
                <Show when={batchStatus() === '验收通过'}>
                  <div style="color:#909399;font-size:13px;padding:8px 0;">验收通过为终态，无需指定下一处理人</div>
                </Show>
                <div class="form-item">
                  <label>备注</label>
                  <textarea value={batchRemark()} onInput={(e) => setBatchRemark(e.target.value)} rows="3" />
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" onClick={() => setShowBatch(false)}>取消</button>
                <button class="btn" onClick={runBatch}>确认批量处理</button>
              </div>
            </Show>
            <Show when={batchResult()}>
              <div class="modal-body">
                <div style="margin-bottom:12px;">
                  批次号：<strong>{batchResult().batch_no}</strong>
                </div>
                <div style="display:flex;gap:20px;margin-bottom:16px;">
                  <div>成功：<span style="color:#67c23a;font-weight:600;">{batchResult().success}</span></div>
                  <div>失败：<span style="color:#f56c6c;font-weight:600;">{batchResult().fail}</span></div>
                </div>
                <Show when={batchResult().success_details?.length > 0}>
                  <div style="color:#67c23a;font-size:13px;margin-bottom:12px;">
                    <div style="margin-bottom:6px;font-weight:600;">成功详情：</div>
                    <For each={batchResult().success_details}>{d => (
                      <div style="margin-bottom:4px;">• {d.order_no || `ID:${d.id}`} → {d.next_handler_name ? `下一处理人：${d.next_handler_name}` : '状态已变更'}</div>
                    )}</For>
                  </div>
                </Show>
                <Show when={batchResult().fail_details?.length > 0}>
                  <div style="color:#f56c6c;font-size:13px;">
                    <div style="margin-bottom:6px;font-weight:600;">失败详情：</div>
                    <For each={batchResult().fail_details}>{d => (
                      <div style="margin-bottom:4px;">• {d.order_no || `ID:${d.id}`}：{d.reason}</div>
                    )}</For>
                  </div>
                </Show>
              </div>
              <div class="modal-footer">
                <button class="btn" onClick={() => { setShowBatch(false); setBatchResult(null); }}>完成</button>
              </div>
            </Show>
          </div>
        </div>
      </Show>

      <Show when={showCreate()}>
        <div class="modal-mask" onClick={() => setShowCreate(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()} style="width:640px;">
            <div class="modal-header"><strong>新建投放计划单</strong><button onClick={() => setShowCreate(false)}>✕</button></div>
            <div class="modal-body">
              <div class="form-item">
                <label>标题</label>
                <input value={form().title} onInput={(e) => setForm({...form(), title: e.target.value})} placeholder="请输入投放计划单标题" />
              </div>
              <div class="form-row">
                <div class="form-item">
                  <label>业务线</label>
                  <select value={form().business_line} onChange={(e) => setForm({...form(), business_line: e.target.value})}>
                    <For each={BUSINESS_LINES}>{b => <option value={b}>{b}</option>}</For>
                  </select>
                </div>
                <div class="form-item">
                  <label>金额(元)</label>
                  <input type="number" value={form().amount} onInput={(e) => setForm({...form(), amount: e.target.value})} />
                </div>
              </div>
              <div class="form-row">
                <div class="form-item">
                  <label>预算(元)</label>
                  <input type="number" value={form().budget} onInput={(e) => setForm({...form(), budget: e.target.value})} />
                </div>
                <div class="form-item">
                  <label>截止时间</label>
                  <input type="date" value={form().deadline} onInput={(e) => setForm({...form(), deadline: e.target.value})} />
                </div>
              </div>
              <div class="form-row">
                <div class="form-item">
                  <label>当前处理人(运营专员)</label>
                  <select value={form().current_handler_id} onChange={(e) => setForm({...form(), current_handler_id: e.target.value || null})}>
                    <option value="">请选择</option>
                    <For each={handlers().filter(h => h.role === 'operator')}>{h => <option value={h.id}>{h.name}</option>}</For>
                  </select>
                </div>
                <div class="form-item">
                  <label>下一处理人(店铺负责人)</label>
                  <select value={form().next_handler_id} onChange={(e) => setForm({...form(), next_handler_id: e.target.value || null})}>
                    <option value="">请选择</option>
                    <For each={shopOwners()}>{h => <option value={h.id}>{h.name}</option>}</For>
                  </select>
                </div>
              </div>
              <div class="form-item">
                <label>备注</label>
                <textarea value={form().remark} onInput={(e) => setForm({...form(), remark: e.target.value})} rows="2" />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowCreate(false)}>取消</button>
              <button class="btn" onClick={submitCreate}>提交</button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
