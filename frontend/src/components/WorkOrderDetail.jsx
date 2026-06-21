import { createSignal, onMount, For, Show, createEffect } from 'solid-js'
import { apiGet, apiPost } from '../utils/api'

function statusClass(s) {
  if (s === '待确认') return 'pending'
  if (s === '异常') return 'abnormal'
  if (s === '已复查') return 'rechecked'
  return 'other'
}

export default function WorkOrderDetail(props) {
  const [order, setOrder] = createSignal(null)
  const [records, setRecords] = createSignal([])
  const [audit, setAudit] = createSignal([])
  const [remark, setRemark] = createSignal('')
  const [exceptionReason, setExceptionReason] = createSignal('')
  const [msg, setMsg] = createSignal('')

  const load = async () => {
    const [o, r, a] = await Promise.all([
      apiGet(`/workorders/${props.id}`),
      apiGet(`/workorders/${props.id}/records`),
      apiGet(`/workorders/${props.id}/audit`)
    ])
    setOrder(o)
    setRecords(r || [])
    setAudit(a || [])
  }

  onMount(load)

  const originalRecords = () => records().filter(r => r.source === '原始记录')
  const supplementRecords = () => records().filter(r => r.source === '补录记录')

  const canDispatch = () => props.user?.role === '报修审核主管' && (order()?.status === '业主报修' || order()?.status === '待确认') && order()?.stage !== '已归档'
  const canProcess = () => props.user?.role === '维修主管' && order()?.status === '维修派单' && order()?.stage !== '已归档'
  const canAbnormal = () => props.user?.role === '维修主管' && (order()?.status === '维修派单' || order()?.status === '完工回访') && order()?.stage !== '已归档'
  const canComplete = () => props.user?.role === '项目经理' && order()?.status === '完工回访' && order()?.stage !== '已归档'
  const canFile = () => props.user?.role === '物业服务中心复核负责人' && (order()?.status === '已复查' || order()?.status === '完工回访') && order()?.stage !== '已归档'

  const doTransition = async (newStatus) => {
    setMsg('')
    const res = await apiPost('/workorders/transition', {
      work_order_id: order().id,
      version: order().version,
      new_status: newStatus,
      assigned_to: newStatus === '维修派单' ? 'u005' : '',
      assigned_to_name: newStatus === '维修派单' ? '吴维修' : '',
      remark: remark(),
      exception_reason: exceptionReason()
    })
    if (res.status === 200) {
      setMsg(`✅ 操作成功：状态已变更为 ${newStatus}`)
      setRemark('')
      setExceptionReason('')
      load()
      props.onRefresh?.()
    } else {
      setMsg(`❌ 操作失败：${res.data?.error || res.data}`)
    }
  }

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="modal" style="max-width: 1100px;">
        <div class="modal-header">
          <h3>
            📋 工单详情 <span style="color:#2563eb; font-family:monospace; font-weight:normal;">{order()?.order_no}</span>
            <span class={`status-tag ${statusClass(order()?.display_status)}`} style="margin-left: 10px;">{order()?.display_status}</span>
            <span class="stage-tag" style="margin-left: 6px;">{order()?.stage}</span>
          </h3>
          <button class="modal-close" onClick={props.onClose}>×</button>
        </div>
        <div class="modal-body">
          <Show when={order()}>
            <div class="detail-grid">
              <div class="detail-item"><div class="label">标题</div><div class="value">{order().title}</div></div>
              <div class="detail-item"><div class="label">报修类型</div><div class="value">{order().repair_type}</div></div>
              <div class="detail-item"><div class="label">业主姓名</div><div class="value">{order().owner_name}</div></div>
              <div class="detail-item"><div class="label">联系电话</div><div class="value">{order().owner_phone}</div></div>
              <div class="detail-item"><div class="label">地址</div><div class="value">{order().address}</div></div>
              <div class="detail-item"><div class="label">经办人</div><div class="value">{order().assigned_to_name || '-'}</div></div>
              <div class="detail-item"><div class="label">创建人</div><div class="value">{order().created_by_name}</div></div>
              <div class="detail-item"><div class="label">创建时间</div><div class="value">{new Date(order().created_at).toLocaleString('zh-CN')}</div></div>
              <div class="detail-item full"><div class="label">问题描述</div><div class="value">{order().description}</div></div>
              <Show when={order().exception_reason}>
                <div class="detail-item full">
                  <div class="label" style="color:#dc2626;">异常原因</div>
                  <div class="value" style="color:#dc2626; background:#fef2f2; padding:8px; border-radius:4px;">{order().exception_reason}</div>
                </div>
              </Show>
            </div>

            <div class="section-title">📝 处理记录（来源、时间、提交人完整追溯）</div>
            <div class="records-columns">
              <div>
                <div style="font-weight:600; color:#1e3a8a; margin-bottom:10px;">🟦 原始记录（{originalRecords().length}条）</div>
                <For each={originalRecords()} fallback={<div style="color:#9ca3af; padding:12px; text-align:center;">暂无原始记录</div>}>
                  {(r) => (
                    <div class="record-card original">
                      <div class="meta">
                        <span>👤 {r.submitted_by}</span>
                        <span>{new Date(r.submitted_at).toLocaleString('zh-CN')}</span>
                      </div>
                      <div class="meta">
                        <span style="color:#1e3a8a;">来源：{r.source} · 阶段：{r.stage}</span>
                        <span style="color:#9ca3af; font-size:11px;">ID: {r.submitted_by_id}</span>
                      </div>
                      <div class="content">{r.content}</div>
                      <Show when={r.field_name}>
                        <div class="field-change">
                          字段变更：{r.field_name} 从「{r.old_value}」→「{r.new_value}」
                        </div>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
              <div>
                <div style="font-weight:600; color:#92400e; margin-bottom:10px;">🟧 补录记录（{supplementRecords().length}条）</div>
                <For each={supplementRecords()} fallback={<div style="color:#9ca3af; padding:12px; text-align:center;">暂无补录记录</div>}>
                  {(r) => (
                    <div class="record-card supplement">
                      <div class="meta">
                        <span>👤 {r.submitted_by}</span>
                        <span>{new Date(r.submitted_at).toLocaleString('zh-CN')}</span>
                      </div>
                      <div class="meta">
                        <span style="color:#92400e;">来源：{r.source} · 阶段：{r.stage}</span>
                        <span style="color:#9ca3af; font-size:11px;">ID: {r.submitted_by_id}</span>
                      </div>
                      <div class="content">{r.content}</div>
                      <Show when={r.field_name}>
                        <div class="field-change">
                          字段变更：{r.field_name} 从「{r.old_value}」→「{r.new_value}」
                        </div>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </div>

            <div class="section-title">🔍 审计轨迹（每次状态变化均有记录）</div>
            <div class="audit-list">
              <For each={audit()} fallback={<div style="color:#9ca3af; padding:12px; text-align:center;">暂无审计记录</div>}>
                {(l) => (
                  <div class="audit-item">
                    <div class="top">
                      <span class={`action ${l.failure_reason ? 'fail' : ''}`}>
                        {l.failure_reason ? '⚠️ ' : (l.exception_reason ? '🔶 ' : '✓ '}{l.action}
                        <Show when={l.previous_status || l.new_status}>
                          <span style="font-weight:normal; margin-left:6px; font-size:12px;">
                            {l.previous_status} → {l.new_status}
                          </span>
                        </Show>
                      </span>
                      <span class="time">{new Date(l.created_at).toLocaleString('zh-CN')}</span>
                    </div>
                    <div class="op">
                      操作人：{l.operator_name}（{l.operator_role}）ID:{l.operator_id}
                    </div>
                    <Show when={l.remark}>
                      <div class="remark">备注：{l.remark}</div>
                    </Show>
                    <Show when={l.exception_reason}>
                      <div class="remark" style="color:#b45309;">业务异常：{l.exception_reason}</div>
                    </Show>
                    <Show when={l.failure_reason}>
                      <div class="remark" style="color:#dc2626;">失败原因：{l.failure_reason}</div>
                    </Show>
                  </div>
                )}
              </For>
            </div>

            <div class="section-title">⚡ 工单流转操作（三段式：业主报修 → 维修派单 → 完工回访）</div>
            <div class="form-group">
              <label>操作备注</label>
              <textarea value={remark()} onInput={(e) => setRemark(e.target.value)} rows="2" placeholder="请输入本次操作的说明备注" />
            </div>
            <Show when={canAbnormal()}>
              <div class="form-group">
                <label style="color:#dc2626;">异常原因（标注异常时必填）</label>
                <input value={exceptionReason()} onInput={(e) => setExceptionReason(e.target.value)} placeholder="请描述异常原因" />
              </div>
            </Show>

            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
              <Show when={canDispatch()}>
                <button class="btn btn-primary" onClick={() => doTransition('维修派单')}>① 审核派单 → 维修派单</button>
              </Show>
              <Show when={canProcess()}>
                <button class="btn btn-success" onClick={() => doTransition('完工回访')}>② 维修完成 → 完工回访</button>
              </Show>
              <Show when={canAbnormal()}>
                <button class="btn btn-warning" onClick={() => doTransition('异常')}>⚠️ 标注异常</button>
              </Show>
              <Show when={canComplete()}>
                <button class="btn btn-success" onClick={() => doTransition('已复查')}>③ 回访确认 → 已复查</button>
              </Show>
              <Show when={canFile()}>
                <button class="btn btn-primary" onClick={() => doTransition('已归档')}>📦 复核归档</button>
              </Show>
              <Show when={!canDispatch() && !canProcess() && !canComplete() && !canFile() && !canAbnormal()}>
                <div style="color:#6b7280; font-size:13px; padding:8px 12px; background:#f9fafb; border-radius:4px;">
                  当前角色（{props.user?.role}）在本阶段无可执行操作
                </div>
              </Show>
            </div>

            <Show when={msg()}>
              <div style={`margin-top: 14px; padding: 10px 14px; border-radius: 6px; font-size: 13px; ${msg().startsWith('✅') ? 'background:#d1fae5; color:#065f46;' : 'background:#fee2e2; color:#991b1b;'}`}>
                {msg()}
              </div>
            </Show>
          </Show>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" onClick={props.onClose}>关闭</button>
        </div>
      </div>
    </div>
  )
}
