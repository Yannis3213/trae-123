import { createSignal, onMount, For, Show } from 'solid-js';
import { useNavigate } from '../router.jsx';
import { api } from '../lib/api.js';
import { STATUS_COLORS, WARNING_COLORS } from '../lib/store.js';

const BusinessRegister = () => {
  const nav = useNavigate();
  const [orders, setOrders] = createSignal([]);
  const [stats, setStats] = createSignal([]);

  onMount(async () => {
    try {
      const r = await api.getPlanOrders({ business_line: '投放计划单登记' });
      setOrders(r.list);
      setStats(r.stats);
    } catch (e) {}
  });

  const statusCount = (s) => stats()?.find(x => x.status === s)?.cnt || 0;
  const overdueCount = () => orders().filter(o => o.is_overdue).length;
  const returnedCount = () => orders().filter(o => o.is_returned).length;

  return (
    <div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-num">{orders().length}</div><div class="stat-label">投放计划单登记总数</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: STATUS_COLORS['待接单']}}>{statusCount('待接单')}</div><div class="stat-label">待接单</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: STATUS_COLORS['已接单']}}>{statusCount('已接单')}</div><div class="stat-label">已接单</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: STATUS_COLORS['验收通过']}}>{statusCount('验收通过')}</div><div class="stat-label">验收通过</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#f56c6c'}}>{overdueCount()}</div><div class="stat-label">逾期未处理</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#e6a23c'}}>{returnedCount()}</div><div class="stat-label">已退回补正</div></div>
      </div>

      <div class="card">
        <div class="card-title">投放计划单登记 - 投放计划单列表</div>
        <table>
          <thead>
            <tr><th>单号</th><th>标题</th><th>登记人</th><th>状态</th><th>证据</th><th>退回</th><th>逾期</th><th>当前处理人</th><th>下一处理人</th><th>操作</th></tr>
          </thead>
          <tbody>
            <For each={orders()}>{o => (
              <tr>
                <td><a onClick={() => nav(`/orders/${o.id}`)} style="cursor:pointer;">{o.order_no}</a></td>
                <td>
                  {o.title}
                  <Show when={o.abnormal_reason}><div style="color:#f56c6c;font-size:12px;"><span class="badge-dot red"/>{o.abnormal_reason}</div></Show>
                  <Show when={o.conflict_note}><div style="color:#e6a23c;font-size:12px;"><span class="badge-dot yellow"/>{o.conflict_note}</div></Show>
                  <Show when={o.return_reason}><div style="color:#f56c6c;font-size:12px;">退回：{o.return_reason}</div></Show>
                </td>
                <td>{o.register_name || '-'}</td>
                <td><span class="tag" style={{background: STATUS_COLORS[o.status]}}>{o.status}</span></td>
                <td><span class={`badge-dot ${o.evidence_status === '已提交' ? 'green' : 'yellow'}`} />{o.evidence_status}</td>
                <td><Show when={o.is_returned}><span class="tag" style="background:#e6a23c;">已退回</span></Show><Show when={!o.is_returned}>-</Show></td>
                <td><Show when={o.is_overdue}><span class="tag" style="background:#f56c6c;">已逾期</span></Show><Show when={!o.is_overdue}>-</Show></td>
                <td>{o.current_handler_name || '-'}</td>
                <td>{o.next_handler_name || '-'}</td>
                <td><button class="btn btn-sm btn-default" onClick={() => nav(`/orders/${o.id}`)}>详情</button></td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default BusinessRegister;
