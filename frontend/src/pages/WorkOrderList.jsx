import { createSignal, onMount, For, Show, createEffect } from 'solid-js'
import { apiGet, apiPost } from '../utils/api'
import WorkOrderDetail from '../components/WorkOrderDetail.jsx'
import CreateWorkOrder from '../components/CreateWorkOrder.jsx'
import SupplementWorkOrder from '../components/SupplementWorkOrder.jsx'

function statusClass(s) {
  if (s === '待确认') return 'pending'
  if (s === '异常') return 'abnormal'
  if (s === '已复查') return 'rechecked'
  return 'other'
}

export default function WorkOrderList(props) {
  const [actionable, setActionable] = createSignal([])
  const [readonly, setReadonly] = createSignal([])
  const [actionableCounts, setActionableCounts] = createSignal({ total: 0, '待确认': 0, '异常': 0, '已复查': 0 })
  const [readonlyCounts, setReadonlyCounts] = createSignal({ total: 0, '已归档': 0, '异常': 0, '无可办动作': 0 })
  const [displayFilter, setDisplayFilter] = createSignal('')
  const [selected, setSelected] = createSignal(new Set())
  const [detailId, setDetailId] = createSignal(null)
  const [showCreate, setShowCreate] = createSignal(false)
  const [showSupplement, setShowSupplement] = createSignal(null)
  const [batchResult, setBatchResult] = createSignal(null)
  const [activeTab, setActiveTab] = createSignal('all')
  const [showReadonly, setShowReadonly] = createSignal(false)

  const loadData = async () => {
    const w = await apiGet('/workorders' + (displayFilter() ? `?display_status=${displayFilter()}` : ''))
    setActionable(w?.actionable_orders || [])
    setReadonly(w?.readonly_orders || [])
    setActionableCounts(w?.actionable_counts || { total: 0, '待确认': 0, '异常': 0, '已复查': 0 })
    setReadonlyCounts(w?.readonly_counts || { total: 0, '已归档': 0, '异常': 0, '无可办动作': 0 })
  }

  createEffect(() => {
    if (props.user) loadData()
  })

  createEffect(() => {
    if (displayFilter() && props.user) loadData()
  })

  const toggleSelect = (id) => {
    const s = new Set(selected())
    if (s.has(id)) s.delete(id); else s.add(id)
    setSelected(s)
  }

  const toggleSelectAll = () => {
    if (selectedCountInSelectable() === selectableCount() && selectableCount() > 0) {
      const s = new Set(selected())
      filteredOrders().filter(canSelect).forEach(o => s.delete(o.id))
      setSelected(s)
    } else {
      const s = new Set(selected())
      filteredOrders().filter(canSelect).forEach(o => s.add(o.id))
      setSelected(s)
    }
  }

  const canCreate = () => props.user?.role === '报修登记员'
  const canAuditBatch = () => props.user?.role === '报修审核主管'
  const canReviewBatch = () => props.user?.role === '物业服务中心复核负责人'

  const canSelect = (o) => {
    if (!o) return false
    if (props.user?.role === '报修审核主管') return !!o.can_batch_dispatch
    if (props.user?.role === '物业服务中心复核负责人') return !!o.can_batch_file
    return false
  }
  const selectableCount = () => filteredOrders().filter(canSelect).length
  const selectedCountInSelectable = () => filteredOrders().filter(o => canSelect(o) && selected().has(o.id)).length

  const batchDispatch = async () => {
    if (selected().size === 0) return alert('请先选择工单')
    const res = await apiPost('/workorders/batch', {
      ids: Array.from(selected()), action: 'dispatch',
      assigned_to: 'u005', assigned_to_name: '吴维修', remark: '批量派单'
    })
    setBatchResult(res.data)
    setSelected(new Set())
    loadData()
  }

  const batchFile = async () => {
    if (selected().size === 0) return alert('请先选择工单')
    const res = await apiPost('/workorders/batch', {
      ids: Array.from(selected()), action: 'file', remark: '批量复核归档'
    })
    setBatchResult(res.data)
    setSelected(new Set())
    loadData()
  }

  const filteredOrders = () => {
    if (activeTab() === 'all') return actionable()
    return actionable().filter(o => o.display_status === activeTab())
  }

  return (
    <div>
      <div class="stats-row">
        <div class="stat-card blue">
          <div class="label">可办工单总数</div>
          <div class="value">{actionableCounts()['total']}</div>
        </div>
        <div class="stat-card yellow">
          <div class="label">待确认（可办）</div>
          <div class="value">{actionableCounts()['待确认']}</div>
        </div>
        <div class="stat-card red">
          <div class="label">异常（可办）</div>
          <div class="value">{actionableCounts()['异常']}</div>
        </div>
        <div class="stat-card green">
          <div class="label">已复查（可办）</div>
          <div class="value">{actionableCounts()['已复查']}</div>
        </div>
      </div>

      <div class="toolbar">
        <div class="left">
          <Show when={canCreate()}>
            <button class="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>+ 新建工单</button>
          </Show>
          <Show when={canAuditBatch()}>
            <button class="btn btn-success btn-sm" onClick={batchDispatch}>批量派单（{selectedCountInSelectable()}/{selectableCount()}）</button>
          </Show>
          <Show when={canReviewBatch()}>
            <button class="btn btn-success btn-sm" onClick={batchFile}>批量归档（{selectedCountInSelectable()}/{selectableCount()}）</button>
          </Show>
          <select value={displayFilter()} onChange={(e) => { setDisplayFilter(e.target.value); setActiveTab('all') }}>
            <option value="">全部显示状态</option>
            <option value="待确认">待确认</option>
            <option value="异常">异常</option>
            <option value="已复查">已复查</option>
          </select>
        </div>
        <div class="right">
          <button class="btn btn-default btn-sm" onClick={loadData}>🔄 刷新</button>
        </div>
      </div>

      <Show when={batchResult()}>
        <div class="batch-result">
          <strong>批量处理结果：</strong>
          <For each={batchResult()?.results || []}>
            {(r) => (
              <span style="margin-right: 12px;">
                {r.id}: <span class={r.success ? 'success' : 'fail'}>
                  {r.success ? `成功 → ${r.new_status}` : `失败（${r.error}）`}
                </span>
              </span>
            )}
          </For>
          <button class="btn-link" onClick={() => setBatchResult(null)} style="float: right;">关闭</button>
        </div>
      </Show>

      <div class="tabs">
        <div class={`tab ${activeTab() === 'all' ? 'active' : ''}`} onClick={() => setActiveTab('all')}>全部</div>
        <div class={`tab ${activeTab() === '待确认' ? 'active' : ''}`} onClick={() => setActiveTab('待确认')}>待确认</div>
        <div class={`tab ${activeTab() === '异常' ? 'active' : ''}`} onClick={() => setActiveTab('异常')}>异常</div>
        <div class={`tab ${activeTab() === '已复查' ? 'active' : ''}`} onClick={() => setActiveTab('已复查')}>已复查</div>
      </div>

      <div class="data-table">
        <table>
          <thead>
            <tr>
              <th style="width:40px">
                <Show when={canAuditBatch() || canReviewBatch()}>
                  <input type="checkbox" class="checkbox"
                    checked={selectableCount() > 0 && selectedCountInSelectable() === selectableCount()}
                    onClick={toggleSelectAll} />
                </Show>
              </th>
              <th>工单编号</th>
              <th>标题</th>
              <th>报修类型</th>
              <th>业主</th>
              <th>地址</th>
              <th>阶段</th>
              <th>显示状态</th>
              <th>经办人</th>
              <th>创建时间</th>
              <th style="width:180px">操作</th>
            </tr>
          </thead>
          <tbody>
            <For each={filteredOrders()} fallback={<tr><td colspan="11" class="empty">当前角色暂无可办理工单</td></tr>}>
              {(o) => (
                <tr class={selected().has(o.id) ? 'selected' : ''}>
                  <td>
                    <Show when={canAuditBatch() || canReviewBatch()}>
                      <input type="checkbox" class="checkbox"
                        checked={selected().has(o.id)}
                        disabled={!canSelect(o)}
                        onClick={() => canSelect(o) && toggleSelect(o.id)} />
                    </Show>
                  </td>
                  <td style="font-family:monospace; color:#2563eb;">{o.order_no}</td>
                  <td>{o.title}</td>
                  <td>{o.repair_type}</td>
                  <td>{o.owner_name}<br /><span style="color:#9ca3af; font-size:12px;">{o.owner_phone}</span></td>
                  <td>{o.address}</td>
                  <td><span class="stage-tag">{o.stage}</span></td>
                  <td><span class={`status-tag ${statusClass(o.display_status)}`}>{o.display_status}</span></td>
                  <td>{o.assigned_to_name || '-'}</td>
                  <td style="color:#6b7280; font-size:12px;">{new Date(o.created_at).toLocaleString('zh-CN')}</td>
                  <td>
                    <button class="btn-link" onClick={() => setDetailId(o.id)}>详情</button>
                    <Show when={o.can_edit}>
                      <button class="btn-link" onClick={() => setShowSupplement(o)}>补正/补录</button>
                    </Show>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>

      <Show when={readonlyCounts()['total'] > 0}>
        <div class="readonly-section">
          <div class="readonly-header" onClick={() => setShowReadonly(!showReadonly())}>
            <span>📁 职责范围内只读工单（{readonlyCounts()['total']} 条）
              <span class="readonly-subcounts">
                已归档 {readonlyCounts()['已归档']} · 异常 {readonlyCounts()['异常']} · 无可办动作 {readonlyCounts()['无可办动作']}
              </span>
            </span>
            <span class="arrow">{showReadonly() ? '▲' : '▼'}</span>
          </div>
          <Show when={showReadonly()}>
            <div class="data-table readonly-table">
              <table>
                <thead>
                  <tr>
                    <th>工单编号</th><th>标题</th><th>报修类型</th><th>业主</th>
                    <th>地址</th><th>阶段</th><th>显示状态</th><th>经办人</th>
                    <th>创建时间</th><th style="width:120px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={readonly()}>
                    {(o) => (
                      <tr style="opacity:0.75; background:#fafafa;">
                        <td style="font-family:monospace; color:#6b7280;">{o.order_no}</td>
                        <td>{o.title}</td>
                        <td>{o.repair_type}</td>
                        <td>{o.owner_name}</td>
                        <td>{o.address}</td>
                        <td><span class="stage-tag">{o.stage}</span></td>
                        <td><span class={`status-tag ${statusClass(o.display_status)}`}>{o.display_status}</span></td>
                        <td>{o.assigned_to_name || '-'}</td>
                        <td style="color:#6b7280; font-size:12px;">{new Date(o.created_at).toLocaleString('zh-CN')}</td>
                        <td>
                          <button class="btn-link" onClick={() => setDetailId(o.id)}>详情（只读）</button>
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={detailId()}>
        <WorkOrderDetail id={detailId()} user={props.user} onClose={() => setDetailId(null)} onRefresh={loadData} />
      </Show>

      <Show when={showCreate()}>
        <CreateWorkOrder user={props.user} onClose={() => { setShowCreate(false); loadData() }} />
      </Show>

      <Show when={showSupplement()}>
        <SupplementWorkOrder order={showSupplement()} user={props.user} onClose={() => { setShowSupplement(null); loadData() }} />
      </Show>
    </div>
  )
}
