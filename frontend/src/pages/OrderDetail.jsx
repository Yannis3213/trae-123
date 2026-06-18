import { createSignal, onMount, Show, For } from 'solid-js';
import { createStore } from 'solid-js/store';
import { useParams, useNavigate, A } from '../router.jsx';
import { api, showToast, useAuthStore } from '../store/auth.jsx';
import {
  StatusBadge, WarningBadge, RoleBadge, ExceptionBadge,
  Modal, formatTime
} from '../components/Common.jsx';

export default function OrderDetail() {
  const params = useParams();
  const navigate = useNavigate();
  const { userRole, permissions, currentUser } = useAuthStore();
  const [order, setOrder] = createSignal(null);
  const [loading, setLoading] = createSignal(false);
  const [users, setUsers] = createSignal([]);

  const [editMode, setEditMode] = createSignal(false);
  const [editForm, setEditForm] = createSignal({});

  const [remark, setRemark] = createSignal('');
  const [returnModal, setReturnModal] = createStore({ open: false });
  const [returnForm, setReturnForm] = createStore({
    reason: '', exception_type: 'missing_material', back_to_role: 'meeting_auditor'
  });

  const id = () => Number(params.id);

  onMount(async () => {
    try {
      setUsers(await api.getUsers());
    } catch {}
    load();
  });

  async function load() {
    try {
      setLoading(true);
      const o = await api.getOrder(id());
      setOrder(o);
    } catch (e) {
      showToast(e.message || '加载失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  function startEdit() {
    if (!order()) return;
    const o = order();
    setEditForm({
      ...o,
      _version: o.version,
    });
    setEditMode(true);
  }

  async function saveEdit() {
    try {
      setLoading(true);
      const payload = { ...editForm(), _version: order().version };
      const o = await api.updateOrder(id(), payload);
      setOrder(o);
      setEditMode(false);
      showToast('订单信息已更新', 'success');
    } catch (e) {
      if (e.status === 409) {
        showToast(`并发冲突：${e.message || '请刷新重试'}`, 'error');
      } else {
        showToast(e.message || '保存失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function correct() {
    try {
      setLoading(true);
      const payload = { ...editForm(), remark: remark() || '前厅接待补正完成', _version: order().version };
      const o = await api.correctOrder(id(), payload);
      setOrder(o);
      setEditMode(false);
      showToast('补正完成，已提交至客房主管签收办理', 'success');
    } catch (e) {
      if (e.status === 409) {
        showToast(e.message || '并发冲突，请刷新重试', 'error');
      } else {
        showToast(e.message || '操作失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function signOff() {
    try {
      setLoading(true);
      const payload = { ...editMode() ? editForm() : {}, remark: remark() || '', _version: order().version };
      const o = await api.signOffOrder(id(), payload);
      setOrder(o);
      setEditMode(false);
      showToast('办理完成，已提交值班经理复核归档', 'success');
    } catch (e) {
      if (e.status === 409) {
        showToast(`并发冲突：${e.message || '请刷新重试'}`, 'error');
      } else {
        showToast(e.message || '操作失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function review() {
    try {
      setLoading(true);
      const o = await api.reviewOrder(id(), { remark: remark() || '', _version: order().version });
      setOrder(o);
      showToast('复核完成（待归档）', 'success');
    } catch (e) {
      if (e.status === 409) {
        showToast(`并发冲突：${e.message || '请刷新重试'}`, 'error');
      } else {
        showToast(e.message || '操作失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function archive() {
    try {
      setLoading(true);
      const o = await api.archiveOrder(id(), { remark: remark() || '月底集中归档', _version: order().version });
      setOrder(o);
      showToast('签收完成，已归档', 'success');
    } catch (e) {
      if (e.status === 409) {
        showToast(`并发冲突：${e.message || '请刷新重试'}`, 'error');
      } else {
        showToast(e.message || '操作失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function doReturn() {
    if (!returnForm.reason) { showToast('请填写退回原因', 'warning'); return; }
    try {
      setLoading(true);
      const o = await api.returnOrder(id(), {
        reason: returnForm.reason,
        exception_type: returnForm.exception_type,
        back_to_role: returnForm.back_to_role,
        _version: order().version
      });
      setOrder(o);
      setReturnModal('open', false);
      setReturnForm({ reason: '', exception_type: 'missing_material', back_to_role: 'meeting_auditor' });
      showToast('已退回处理', 'success');
    } catch (e) {
      if (e.status === 409) {
        showToast(`并发冲突：${e.message || '请刷新重试'}`, 'error');
      } else {
        showToast(e.message || '操作失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  function flowSteps() {
    if (!order()) return [];
    const o = order();
    const steps = [
      {
        key: 'booking', title: '会议预订', role: '前厅接待',
        status: 'done'
      },
      {
        key: 'layout', title: '场地布置 + 费用确认', role: '客房主管',
        status: (
          o.current_handler_role === 'meeting_auditor' ? 'active' :
          (o.status === 'signed_completed' || o.current_handler_role === 'group_reviewer')
            ? 'done'
            : (o.status === 'exception_return' && o.current_handler_role === 'meeting_auditor' ? 'error' :
               (o.status === 'exception_return' && o.current_handler_role === 'meeting_registrar' ? 'error' : 'pending'))
        )
      },
      {
        key: 'review', title: '复核归档', role: '值班经理',
        status: (
          o.status === 'signed_completed' ? 'done' :
          (o.current_handler_role === 'group_reviewer' ? 'active' : 'pending')
        )
      }
    ];
    if (o.status === 'exception_return') {
      steps[1].status = 'error';
      if (o.current_handler_role === 'meeting_registrar') {
        steps[0].status = 'active';
        steps[0].title = '会议预订（补正中）';
      } else if (o.current_handler_role === 'meeting_auditor') {
        steps[1].title = '场地布置（重办中）';
      }
    }
    return steps;
  }

  function setF(k, v) {
    setEditForm({ ...editForm(), [k]: v });
  }

  return (
    <div>
      <div class="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <button class="small" onClick={() => navigate('/orders')}>← 返回列表</button>
            <h2 class="page-title" style={{ margin: 0 }}>
              {order()?.title || '加载中...'}
              <span style={{
                fontFamily: 'SFMono-Regular, Consolas, monospace',
                fontSize: 13, color: '#8c8c8c',
                marginLeft: 12, fontWeight: 400
              }}>
                #{order()?.order_no}
              </span>
            </h2>
          </div>
          <div class="page-subtitle">
            会议订单详情 · 责任链全流程处理
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <StatusBadge status={order()?.status} />
          <RoleBadge role={order()?.current_handler_role} />
          <WarningBadge level={order()?.warning_level} />
          {order()?.exception_type && <ExceptionBadge type={order()?.exception_type} />}
        </div>
      </div>

      <Show when={order()?.exception_reason}>
        <div class={`alert ${
          order()?.exception_type === 'overdue' ? 'alert-danger' :
          (order()?.exception_type === 'returned' || order()?.exception_type === 'concurrency_conflict')
            ? 'alert-warning' : 'alert-warning'
        }`}>
          <div style={{ flex: 1 }}>
            <div class="alert-title">
              ⚠️ 异常信息{order()?.exception_type && ` [${
                {missing_material:'缺材料', overdue:'逾期', returned:'退回', concurrency_conflict:'并发冲突'}[order().exception_type]
              }]`}：
            </div>
            <div class="alert-content">{order().exception_reason}</div>
          </div>
        </div>
      </Show>

      <div class="card">
        <div class="card-title">
          <span>📎 责任链处理流程</span>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
            当前版本 v{order()?.version || 1} · 更新时间：{formatTime(order()?.updated_at)}
          </span>
        </div>
        <div class="flow-stepper">
          <For each={flowSteps()}>
            {step => (
              <div class={`flow-step ${step.status}`}>
                <div class="flow-step-circle">
                  {step.status === 'done' ? '✓' : (step.status === 'error' ? '!' :
                     step.key === 'booking' ? '1' : step.key === 'layout' ? '2' : '3')}
                </div>
                <div class="flow-step-title">{step.title}</div>
                <div class="flow-step-role">{step.role}</div>
              </div>
            )}
          </For>
        </div>
      </div>

      <Show when={order()?._actions && order()._actions.length > 0}>
        <div class="action-bar">
          <div class="action-bar-hint">
            👤 当前角色：<RoleBadge role={userRole()} />
            · 您可以执行：
            {order()._actions.map(a => a.label).join(' / ')}
          </div>
          <For each={order()._actions}>
            {a => (
              <>
                <Show when={a.key === 'correct'}>
                  <Show when={!editMode()}>
                    <button onClick={() => startEdit()}>进入补正</button>
                  </Show>
                  <Show when={editMode()}>
                    <button class="primary" onClick={correct}>补正提交</button>
                  </Show>
                </Show>
                <Show when={a.key === 'sign_off'}>
                  <Show when={!editMode()}>
                    <button onClick={() => startEdit()}>编辑详情</button>
                  </Show>
                  <button class="primary" onClick={signOff}>{a.label}</button>
                </Show>
                <Show when={a.key === 'return_for_correction'}>
                  <button class="danger" onClick={() => setReturnModal('open', true)}>{a.label}</button>
                </Show>
                <Show when={a.key === 'review'}>
                  <button onClick={review}>{a.label}</button>
                </Show>
                <Show when={a.key === 'archive'}>
                  <button class="success" onClick={archive}>{a.label}</button>
                </Show>
                <Show when={a.key === 'edit_draft'}>
                  <Show when={!editMode()}>
                    <button onClick={() => startEdit()}>编辑草稿</button>
                  </Show>
                </Show>
              </>
            )}
          </For>
          <Show when={editMode()}>
            <button onClick={() => { setEditMode(false); setEditForm({}); }}>取消编辑</button>
            <Show when={userRole() !== 'meeting_registrar'}>
              <button class="primary" onClick={saveEdit}>保存修改</button>
            </Show>
          </Show>
        </div>
      </Show>

      <div class="detail-layout">
        <div>
          <div class="card">
            <div class="card-title">
              <span>{editMode() ? '✏️ 编辑模式' : '📝 会议预订信息'}</span>
            </div>
            <div class="form-grid">
              <div class="section-title">基本信息</div>
              {(
                editMode() ? (
                  <>
                    <div class="form-item">
                      <label>会议标题</label>
                      <input value={editForm().title || ''} onInput={e => setF('title', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>会议类型</label>
                      <input value={editForm().meeting_type || ''} onInput={e => setF('meeting_type', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>会议日期</label>
                      <input type="date" value={editForm().meeting_date || ''} onInput={e => setF('meeting_date', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>开始时间</label>
                      <input type="time" value={editForm().start_time || ''} onInput={e => setF('start_time', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>结束时间</label>
                      <input type="time" value={editForm().end_time || ''} onInput={e => setF('end_time', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>场地</label>
                      <input value={editForm().venue || ''} onInput={e => setF('venue', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>主办部门</label>
                      <input value={editForm().host_department || ''} onInput={e => setF('host_department', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>预计人数</label>
                      <input type="number" value={editForm().expected_attendees || ''} onInput={e => setF('expected_attendees', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>联系人</label>
                      <input value={editForm().host_contact || ''} onInput={e => setF('host_contact', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>联系电话</label>
                      <input value={editForm().host_phone || ''} onInput={e => setF('host_phone', e.target.value)} />
                    </div>

                    <div class="section-title">场地布置</div>
                    <div class="form-item">
                      <label>布置要求</label>
                      <input value={editForm().layout_requirement || ''} onInput={e => setF('layout_requirement', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>设备需求</label>
                      <input value={editForm().equipment || ''} onInput={e => setF('equipment', e.target.value)} />
                    </div>
                    <div class="form-item full-width">
                      <label>餐饮安排</label>
                      <input value={editForm().catering || ''} onInput={e => setF('catering', e.target.value)} />
                    </div>

                    <div class="section-title">费用确认</div>
                    <div class="form-item">
                      <label>预算金额 (元)</label>
                      <input type="number" value={editForm().budget_amount || ''} onInput={e => setF('budget_amount', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>实际金额 (元)</label>
                      <input type="number" value={editForm().actual_amount || ''} onInput={e => setF('actual_amount', e.target.value)} />
                    </div>
                    <div class="form-item">
                      <label>结算状态</label>
                      <select value={editForm().settlement_status || '未结算'} onChange={e => setF('settlement_status', e.target.value)}>
                        <option>未结算</option><option>已对账</option><option>已结算</option>
                      </select>
                    </div>
                    <div class="form-item full-width">
                      <label>发票信息</label>
                      <input value={editForm().invoice_info || ''} onInput={e => setF('invoice_info', e.target.value)} />
                    </div>
                  </>
                ) : (
                  <>
                    <div class="info-item">
                      <div class="info-label">订单号</div>
                      <div class="info-value" style={{ fontFamily: 'SFMono-Regular, monospace', fontSize: 12 }}>{order().order_no}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">会议标题</div>
                      <div class="info-value">{order().title}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">会议类型</div>
                      <div class="info-value">{order().meeting_type || '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">会议日期</div>
                      <div class="info-value">{order().meeting_date || '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">时间段</div>
                      <div class="info-value">{order().start_time || '-'} - {order().end_time || '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">场地</div>
                      <div class="info-value">{order().venue || '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">主办部门</div>
                      <div class="info-value">{order().host_department || '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">预计人数</div>
                      <div class="info-value">{order().expected_attendees ? `${order().expected_attendees} 人` : '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">联系人</div>
                      <div class="info-value">{order().host_contact || '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">联系电话</div>
                      <div class="info-value">{order().host_phone || '-'}</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">创建人</div>
                      <div class="info-value">{order().creator?.full_name || '-'} ({order().creator?.department || ''})</div>
                    </div>
                    <div class="info-item">
                      <div class="info-label">当前责任人</div>
                      <div class="info-value">{order().assignee?.full_name || '（待签收池）'}</div>
                    </div>
                  </>
                )
              )}
            </div>
          </div>

          <div class="card">
            <div class="card-title"><span>🏢 场地布置</span></div>
            <div class="info-grid">
              {editMode() ? (
                <>
                  <div class="form-item">
                    <label>布置要求</label>
                    <input value={editForm().layout_requirement || ''} onInput={e => setF('layout_requirement', e.target.value)} />
                  </div>
                  <div class="form-item">
                    <label>设备需求</label>
                    <input value={editForm().equipment || ''} onInput={e => setF('equipment', e.target.value)} />
                  </div>
                  <div class="form-item full-width">
                    <label>餐饮安排</label>
                    <input value={editForm().catering || ''} onInput={e => setF('catering', e.target.value)} />
                  </div>
                </>
              ) : (
                <>
                  <div class="info-item">
                    <div class="info-label">布置要求</div>
                    <div class="info-value">{order().layout_requirement || '-'}</div>
                  </div>
                  <div class="info-item">
                    <div class="info-label">设备需求</div>
                    <div class="info-value">{order().equipment || '-'}</div>
                  </div>
                  <div class="info-item full-width">
                    <div class="info-label">餐饮安排</div>
                    <div class="info-value">{order().catering || '-'}</div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div class="card">
            <div class="card-title"><span>💰 费用确认</span></div>
            <div class="info-grid">
              {editMode() ? (
                <>
                  <div class="form-item">
                    <label>预算金额 (元)</label>
                    <input type="number" value={editForm().budget_amount || ''} onInput={e => setF('budget_amount', e.target.value)} />
                  </div>
                  <div class="form-item">
                    <label>实际金额 (元)</label>
                    <input type="number" value={editForm().actual_amount || ''} onInput={e => setF('actual_amount', e.target.value)} />
                  </div>
                  <div class="form-item">
                    <label>结算状态</label>
                    <select value={editForm().settlement_status || '未结算'} onChange={e => setF('settlement_status', e.target.value)}>
                      <option>未结算</option><option>已对账</option><option>已结算</option>
                    </select>
                  </div>
                  <div class="form-item full-width">
                    <label>发票信息</label>
                    <input value={editForm().invoice_info || ''} onInput={e => setF('invoice_info', e.target.value)} />
                  </div>
                </>
              ) : (
                <>
                  <div class="info-item">
                    <div class="info-label">预算金额</div>
                    <div class="info-value">¥ {(order().budget_amount || 0).toFixed(2)}</div>
                  </div>
                  <div class="info-item">
                    <div class="info-label">实际金额</div>
                    <div class="info-value">
                      ¥ {(order().actual_amount || 0).toFixed(2)}
                      {order().budget_amount && order().actual_amount
                        ? (() => {
                            const diff = order().actual_amount - order().budget_amount;
                            const pct = order().budget_amount ? (diff / order().budget_amount * 100).toFixed(1) : 0;
                            if (Math.abs(diff) < 0.01) return null;
                            return (
                              <span style={{
                                marginLeft: 8, fontSize: 12,
                                color: diff > 0 ? '#cf1322' : '#389e0d'
                              }}>
                                ({diff > 0 ? '超支' : '节约'} {Math.abs(pct)}%，¥ {Math.abs(diff).toFixed(2)})
                              </span>
                            );
                          })()
                        : null}
                    </div>
                  </div>
                  <div class="info-item">
                    <div class="info-label">结算状态</div>
                    <div class="info-value">
                      <span class={`badge ${
                        order().settlement_status === '已结算' ? 'completed' :
                        order().settlement_status === '已对账' ? 'pending' : 'exception'
                      }`}>{order().settlement_status || '未结算'}</span>
                    </div>
                  </div>
                  <div class="info-item full-width">
                    <div class="info-label">发票信息</div>
                    <div class="info-value">{order().invoice_info || '-'}</div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div>
          <div class="card">
            <div class="card-title"><span>👥 责任链分配</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{
                padding: 12, borderRadius: 6,
                background: (order()?.status === 'exception_return' && order()?.current_handler_role === 'meeting_registrar')
                  ? '#e6f4ff' : '#f5f5f5'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <RoleBadge role="meeting_registrar" />
                  <strong style={{ fontSize: 13 }}>前厅接待</strong>
                </div>
                <div style={{ fontSize: 12, color: '#595959' }}>
                  创建人：{order()?.creator?.full_name || '-'}<br />
                  部门：{order()?.creator?.department || '-'}<br />
                  动作：创建 / 补正
                </div>
              </div>
              <div style={{
                padding: 12, borderRadius: 6,
                background: order()?.current_handler_role === 'meeting_auditor'
                  ? '#fff7e6' : '#f5f5f5'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <RoleBadge role="meeting_auditor" />
                  <strong style={{ fontSize: 13 }}>客房主管</strong>
                </div>
                <div style={{ fontSize: 12, color: '#595959' }}>
                  责任人：{order()?.assignee?.role === 'meeting_auditor' ? order().assignee.full_name : (order()?.assignee?.full_name + '（待分配）' || '客房主管签收池')}<br />
                  动作：签收办理 / 退回
                </div>
              </div>
              <div style={{
                padding: 12, borderRadius: 6,
                background: order()?.current_handler_role === 'group_reviewer'
                  ? '#f9f0ff' : '#f5f5f5'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <RoleBadge role="group_reviewer" />
                  <strong style={{ fontSize: 13 }}>值班经理</strong>
                </div>
                <div style={{ fontSize: 12, color: '#595959' }}>
                  复核人：{order()?.assignee?.role === 'group_reviewer' ? order().assignee.full_name : '集团复核池'}<br />
                  动作：复核 / 归档 / 退回
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-title"><span>⏰ 截止时间 & 预警</span></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
              <div>
                <div class="info-label" style={{ fontSize: 12 }}>截止时间</div>
                <div style={{ fontWeight: 600 }}>{formatTime(order()?.deadline)}</div>
              </div>
              <div>
                <div class="info-label" style={{ fontSize: 12 }}>预警等级</div>
                <div><WarningBadge level={order()?.warning_level} /></div>
              </div>
              <div>
                <div class="info-label" style={{ fontSize: 12 }}>异常类型</div>
                <div>{order()?.exception_type ? <ExceptionBadge type={order().exception_type} /> : <span style={{ color: '#8c8c8c' }}>无</span>}</div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-title"><span>📜 处理日志</span></div>
            <div class="timeline">
              <For each={[...(order()?.logs || [])].reverse()}>
                {log => {
                  const type = log.action === 'return_for_correction' ? 'error' :
                              (log.action === 'archive' || log.action === 'sign_off') ? 'done' : 'pending';
                  return (
                    <div class="timeline-item">
                      <div class={`timeline-dot ${type}`}></div>
                      <div class="timeline-header">
                        <span class="timeline-title">{log.action_label}</span>
                        <span class="timeline-role">
                          {{meeting_registrar:'前厅接待', meeting_auditor:'客房主管', group_reviewer:'值班经理'}[log.handler_role] || log.handler_role}
                        </span>
                        <span class="timeline-time">{formatTime(log.created_at)}</span>
                      </div>
                      {log.handler_name && (
                        <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 4 }}>
                          操作人：{log.handler_name}
                        </div>
                      )}
                      {log.remark && (
                        <div class="timeline-remark">{log.remark}</div>
                      )}
                      {log.from_status && (
                        <div style={{
                          fontSize: 11, color: '#8c8c8c',
                          marginTop: 4, display: 'flex', alignItems: 'center', gap: 6
                        }}>
                          <StatusBadge status={log.from_status} />
                          <span>→</span>
                          <StatusBadge status={log.to_status} />
                        </div>
                      )}
                    </div>
                  );
                }}
              </For>
              {(order()?.logs || []).length === 0 && (
                <div class="empty-state">暂无处理日志</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={returnModal.open}
        title={userRole() === 'group_reviewer' ? '退回办理（值班经理）' : '退回补正（客房主管）'}
        onClose={() => setReturnModal('open', false)}
        footer={
          <>
            <button onClick={() => setReturnModal('open', false)}>取消</button>
            <button class="danger" onClick={doReturn}>确认退回</button>
          </>
        }
      >
        {userRole() === 'group_reviewer' && (
          <div class="form-item" style={{ marginBottom: 16 }}>
            <label>退回到</label>
            <select
              value={returnForm.back_to_role}
              onChange={e => setReturnForm('back_to_role', e.target.value)}
            >
              <option value="meeting_auditor">客房主管（重新办理）</option>
              <option value="meeting_registrar">前厅接待（重新补正）</option>
            </select>
          </div>
        )}
        <div class="form-item" style={{ marginBottom: 16 }}>
          <label>异常类型</label>
          <select
            value={returnForm.exception_type}
            onChange={e => setReturnForm('exception_type', e.target.value)}
          >
            {userRole() === 'meeting_auditor' && <option value="missing_material">缺材料</option>}
            <option value="returned">退回（不通过）</option>
          </select>
        </div>
        <div class="form-item">
          <label>退回原因 *</label>
          <textarea
            placeholder="请详细说明退回原因，便于上游补正..."
            rows={5}
            value={returnForm.reason}
            onInput={e => setReturnForm('reason', e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
