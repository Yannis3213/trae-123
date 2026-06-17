import { createSignal, onMount, For, Show } from 'solid-js';
import { useNavigate, useParams } from '@solidjs/router';
import { api } from '~/lib/api';
import { user, STATUS_COLORS, WARNING_COLORS, ROLE_LABELS, STATUSES } from '~/lib/store';

export default function PlanOrderDetail() {
  const nav = useNavigate();
  const params = useParams();
  const [order, setOrder] = createSignal(null);
  const [handlers, setHandlers] = createSignal([]);
  const [tab, setTab] = createSignal('info');
  const [showStatus, setShowStatus] = createSignal(false);
  const [showReturn, setShowReturn] = createSignal(false);
  const [newStatus, setNewStatus] = createSignal('');
  const [statusRemark, setStatusRemark] = createSignal('');
  const [statusEvidence, setStatusEvidence] = createSignal('');
  const [statusAbnormal, setStatusAbnormal] = createSignal('');
  const [returnReason, setReturnReason] = createSignal('');
  const [nextHandlerId, setNextHandlerId] = createSignal('');

  const load = async () => {
    try {
      setOrder(await api.getPlanOrder(params.id));
    } catch (e) { alert(e.message); nav('/orders'); }
  };

  onMount(async () => {
    load();
    try { setHandlers(await api.getHandlers()); } catch (e) {}
  });

  const filteredHandlers = () => {
    if (newStatus() === '已接单') return handlers().filter(h => h.role === 'shop_owner');
    if (newStatus() === '验收通过') return [];
    return handlers();
  };

  const submitStatus = async () => {
    try {
      const body = {
        status: newStatus(),
        action: newStatus(),
        remark: statusRemark(),
        evidence: statusEvidence(),
        abnormal_reason: statusAbnormal()
      };
      if (newStatus() !== '验收通过' && nextHandlerId()) body.next_handler_id = nextHandlerId();
      await api.updateStatus(order().id, body);
      setShowStatus(false);
      setNewStatus(''); setStatusRemark(''); setStatusEvidence(''); setStatusAbnormal(''); setNextHandlerId('');
      load();
    } catch (e) { alert(e.message); }
  };

  const openStatusModal = (status) => {
    setNewStatus(status);
    setNextHandlerId('');
    setStatusRemark('');
    setStatusEvidence('');
    setStatusAbnormal('');
    setShowStatus(true);
  };

  const submitReturn = async () => {
    try {
      await api.returnOrder(order().id, { reason: returnReason() });
      setShowReturn(false);
      setReturnReason('');
      load();
    } catch (e) { alert(e.message); }
  };

  const canTakeOrder = () => order()?.status === '待接单' && (user()?.role === 'operator' || user()?.role === 'admin');
  const canAccept = () => order()?.status === '已接单' && (user()?.role === 'shop_owner' || user()?.role === 'admin');
  const canReturn = () => order()?.status === '已接单' && (user()?.role === 'shop_owner' || user()?.role === 'admin');

  return (
    <div>
      <div style="margin-bottom:12px;">
        <button class="btn btn-default btn-sm" onClick={() => nav('/orders')}>← 返回列表</button>
      </div>

      <Show when={order()}>
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
            <div>
              <h2 style="margin-bottom:8px;">{order().order_no} - {order().title}</h2>
              <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;">
                <span class="tag" style={{background: STATUS_COLORS[order().status]}}>{order().status}</span>
                <span class="tag" style="background:#909399;">{order().business_line}</span>
                <span style={{color: WARNING_COLORS[order().warning_level]}}>
                  <span class={`badge-dot ${order().warning_level === '正常' ? 'green' : order().warning_level === '预警' ? 'yellow' : 'red'}`} />
                  预警：{order().warning_level}
                </span>
                <Show when={order().is_overdue}><span style="color:#f56c6c;"><span class="badge-dot red" />已逾期</span></Show>
                <Show when={order().is_returned}><span style="color:#e6a23c;"><span class="badge-dot yellow" />已退回</span></Show>
              </div>
            </div>
            <div style="display:flex;gap:8px;">
              <Show when={canTakeOrder()}>
                <button class="btn" onClick={() => openStatusModal('已接单')}>接单</button>
              </Show>
              <Show when={canAccept()}>
                <button class="btn btn-success" onClick={() => openStatusModal('验收通过')}>验收通过</button>
              </Show>
              <Show when={canReturn()}>
                <button class="btn btn-warning" onClick={() => setShowReturn(true)}>退回补正</button>
              </Show>
            </div>
          </div>

          <div class="tabs">
            <div class="tab" classList={{active: tab() === 'info'}} onClick={() => setTab('info')}>基本信息</div>
            <div class="tab" classList={{active: tab() === 'tracks'}} onClick={() => setTab('tracks')}>处理轨迹 ({order().tracks?.length||0})</div>
            <div class="tab" classList={{active: tab() === 'attach'}} onClick={() => setTab('attach')}>附件 ({order().attachments?.length||0})</div>
            <div class="tab" classList={{active: tab() === 'audit'}} onClick={() => setTab('audit')}>审计轨迹 ({order().audits?.length||0})</div>
          </div>

          <Show when={tab() === 'info'}>
            <div class="detail-grid">
              <div class="detail-item"><span class="label">投放计划单号：</span><span class="value">{order().order_no}</span></div>
              <div class="detail-item"><span class="label">状态：</span><span class="value"><span class="tag" style={{background: STATUS_COLORS[order().status]}}>{order().status}</span></span></div>
              <div class="detail-item"><span class="label">业务线：</span><span class="value">{order().business_line}</span></div>
              <div class="detail-item"><span class="label">金额：</span><span class="value">¥{(order().amount||0).toLocaleString()}</span></div>
              <div class="detail-item"><span class="label">预算：</span><span class="value">¥{(order().budget||0).toLocaleString()}</span></div>
              <div class="detail-item"><span class="label">已消耗：</span><span class="value">¥{(order().spent||0).toLocaleString()}</span></div>
              <div class="detail-item"><span class="label">投放计划登记员：</span><span class="value">{order().register_name || '-'}</span></div>
              <div class="detail-item"><span class="label">当前处理人：</span><span class="value">{order().current_handler_name || '-'}</span></div>
              <div class="detail-item"><span class="label">下一处理人：</span><span class="value">{order().next_handler_name || '-'}</span></div>
              <div class="detail-item"><span class="label">店铺负责人：</span><span class="value">{order().shop_owner_name || '-'}</span></div>
              <div class="detail-item"><span class="label">运营专员：</span><span class="value">{order().operator_name || '-'}</span></div>
              <div class="detail-item"><span class="label">仓配主管：</span><span class="value">{order().warehouse_owner_name || '-'}</span></div>
              <div class="detail-item"><span class="label">证据状态：</span><span class="value">
                <span class={`badge-dot ${order().evidence_status === '已提交' ? 'green' : 'yellow'}`} />
                {order().evidence_status}
              </span></div>
              <div class="detail-item"><span class="label">预警等级：</span><span class="value" style={{color: WARNING_COLORS[order().warning_level]}}>
                <span class={`badge-dot ${order().warning_level === '正常' ? 'green' : order().warning_level === '预警' ? 'yellow' : 'red'}`} />
                {order().warning_level}
              </span></div>
              <div class="detail-item"><span class="label">截止时间：</span><span class="value">{order().deadline || '-'}</span></div>
              <div class="detail-item"><span class="label">创建时间：</span><span class="value">{order().created_at}</span></div>
              <div class="detail-item"><span class="label">更新时间：</span><span class="value">{order().updated_at}</span></div>
            </div>

            <Show when={order().abnormal_reason || order().return_reason || order().conflict_note || order().remark}>
              <div style="margin-top:20px;padding-top:16px;border-top:1px solid #ebeef5;">
                <div class="card-title" style="font-size:14px;">异常信息</div>
                <div class="detail-grid">
                  <Show when={order().abnormal_reason}>
                    <div class="detail-item"><span class="label" style="color:#f56c6c;">异常原因：</span><span class="value" style="color:#f56c6c;">{order().abnormal_reason}</span></div>
                  </Show>
                  <Show when={order().return_reason}>
                    <div class="detail-item"><span class="label" style="color:#e6a23c;">退回原因：</span><span class="value" style="color:#e6a23c;">{order().return_reason}</span></div>
                  </Show>
                  <Show when={order().conflict_note}>
                    <div class="detail-item"><span class="label" style="color:#e6a23c;">状态冲突：</span><span class="value" style="color:#e6a23c;">{order().conflict_note}</span></div>
                  </Show>
                  <Show when={order().remark}>
                    <div class="detail-item"><span class="label">备注：</span><span class="value">{order().remark}</span></div>
                  </Show>
                </div>
              </div>
            </Show>
          </Show>

          <Show when={tab() === 'tracks'}>
            <div class="timeline">
              <For each={order().tracks || []}>{t => (
                <div class="timeline-item">
                  <div>
                    <div style="font-weight:600;">{t.action} <Show when={t.from_status && t.to_status}><span style="color:#909399;font-weight:normal;font-size:12px;">（{t.from_status} → {t.to_status}）</span></Show></div>
                    <div class="tl-time">{t.created_at}</div>
                    <div class="tl-content" style="margin-top:6px;">
                      <Show when={t.remark}><div>备注：{t.remark}</div></Show>
                      <Show when={t.evidence}><div style="color:#67c23a;">证据：{t.evidence}</div></Show>
                      <Show when={t.abnormal_reason}><div style="color:#f56c6c;">异常原因：{t.abnormal_reason}</div></Show>
                      <Show when={t.next_handler_name}><div style="color:#409eff;">指定下一处理人：{t.next_handler_name}</div></Show>
                    </div>
                    <div class="tl-user">操作人：{t.operator_name}（{ROLE_LABELS[t.operator_role] || t.operator_role}）</div>
                  </div>
                </div>
              )}</For>
            </div>
          </Show>

          <Show when={tab() === 'attach'}>
            <Show when={(order().attachments || []).length === 0}>
              <div style="color:#909399;padding:20px;text-align:center;">暂无附件</div>
            </Show>
            <table>
              <thead>
                <tr><th>文件名</th><th>类型</th><th>大小</th><th>上传时间</th></tr>
              </thead>
              <tbody>
                <For each={order().attachments || []}>{a => (
                  <tr>
                    <td>{a.file_name}</td>
                    <td>{a.file_type || '-'}</td>
                    <td>{a.file_size ? (a.file_size / 1024).toFixed(1) + ' KB' : '-'}</td>
                    <td>{a.uploaded_at}</td>
                  </tr>
                )}</For>
              </tbody>
            </table>
          </Show>

          <Show when={tab() === 'audit'}>
            <table>
              <thead>
                <tr><th>时间</th><th>操作人</th><th>角色</th><th>动作</th><th>原值</th><th>新值</th></tr>
              </thead>
              <tbody>
                <For each={order().audits || []}>{a => (
                  <tr>
                    <td>{a.created_at}</td>
                    <td>{a.user_name}</td>
                    <td>{ROLE_LABELS[a.user_role] || a.user_role}</td>
                    <td>{a.action}</td>
                    <td>{a.old_value || '-'}</td>
                    <td style="color:#409eff;">{a.new_value || '-'}</td>
                  </tr>
                )}</For>
              </tbody>
            </table>
          </Show>
        </div>

        <Show when={showStatus()}>
          <div class="modal-mask" onClick={() => setShowStatus(false)}>
            <div class="modal" onClick={(e) => e.stopPropagation()}>
              <div class="modal-header"><strong>状态变更：{newStatus()}</strong><button onClick={() => setShowStatus(false)}>✕</button></div>
              <div class="modal-body">
                <div class="form-item">
                  <label>目标状态</label>
                  <select value={newStatus()} onChange={(e) => { setNewStatus(e.target.value); setNextHandlerId(''); }}>
                    <For each={STATUSES}>{s => <option value={s}>{s}</option>}</For>
                  </select>
                </div>
                <div class="form-item">
                  <label>下一处理人{newStatus() === '已接单' ? '（店铺负责人）' : ''}</label>
                  <Show when={newStatus() !== '验收通过'}>
                    <select value={nextHandlerId()} onChange={(e) => setNextHandlerId(e.target.value)}>
                      <option value="">请选择{newStatus() === '已接单' ? '店铺负责人' : '处理人'}</option>
                      <For each={filteredHandlers()}>{h => <option value={h.id}>{h.name}（{ROLE_LABELS[h.role]}）</option>}</For>
                    </select>
                    <Show when={newStatus() === '已接单'}>
                      <div style="color:#909399;font-size:12px;margin-top:4px;">接单时建议选择店铺负责人作为下一处理人</div>
                    </Show>
                  </Show>
                  <Show when={newStatus() === '验收通过'}>
                    <div style="color:#909399;font-size:13px;padding:4px 0;">验收通过为终态，无需指定下一处理人</div>
                  </Show>
                </div>
                <div class="form-item">
                  <label>证据（可选）</label>
                  <input value={statusEvidence()} onInput={(e) => setStatusEvidence(e.target.value)} placeholder="上传/提交的证据说明" />
                </div>
                <div class="form-item">
                  <label>异常原因（可选）</label>
                  <input value={statusAbnormal()} onInput={(e) => setStatusAbnormal(e.target.value)} placeholder="如有异常请说明" />
                </div>
                <div class="form-item">
                  <label>备注</label>
                  <textarea value={statusRemark()} onInput={(e) => setStatusRemark(e.target.value)} rows="3" />
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" onClick={() => setShowStatus(false)}>取消</button>
                <button class="btn" onClick={submitStatus}>确认</button>
              </div>
            </div>
          </div>
        </Show>

        <Show when={showReturn()}>
          <div class="modal-mask" onClick={() => setShowReturn(false)}>
            <div class="modal" onClick={(e) => e.stopPropagation()}>
              <div class="modal-header"><strong>退回补正</strong><button onClick={() => setShowReturn(false)}>✕</button></div>
              <div class="modal-body">
                <div class="form-item">
                  <label>退回原因</label>
                  <textarea value={returnReason()} onInput={(e) => setReturnReason(e.target.value)} rows="4" placeholder="请详细说明退回补正原因" />
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-default" onClick={() => setShowReturn(false)}>取消</button>
                <button class="btn btn-warning" onClick={submitReturn}>确认退回</button>
              </div>
            </div>
          </div>
        </Show>
      </Show>
    </div>
  );
}
