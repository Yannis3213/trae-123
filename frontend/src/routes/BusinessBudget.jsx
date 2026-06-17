import { createSignal, onMount, For, Show } from 'solid-js';
import { useNavigate } from '../router.jsx';
import { api } from '../lib/api.js';
import { STATUS_COLORS, WARNING_COLORS } from '../lib/store.js';

const BusinessBudget = () => {
  const nav = useNavigate();
  const [orders, setOrders] = createSignal([]);
  const [stats, setStats] = createSignal([]);

  onMount(async () => {
    try {
      const r = await api.getPlanOrders({ business_line: '预算消耗' });
      setOrders(r.list);
      setStats(r.stats);
    } catch (e) {}
  });

  const statusCount = (s) => stats()?.find(x => x.status === s)?.cnt || 0;
  const totalBudget = () => orders().reduce((s,o) => s + (o.budget || 0), 0);
  const totalSpent = () => orders().reduce((s,o) => s + (o.spent || 0), 0);
  const rate = () => totalBudget() ? ((totalSpent() / totalBudget()) * 100).toFixed(1) + '%' : '0%';

  return (
    <div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-num">{orders().length}</div><div class="stat-label">预算消耗计划单总数</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#409eff'}}>¥{totalBudget().toLocaleString()}</div><div class="stat-label">总预算</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#67c23a'}}>¥{totalSpent().toLocaleString()}</div><div class="stat-label">已消耗</div></div>
        <div class="stat-card"><div class="stat-num">{rate()}</div><div class="stat-label">整体消耗率</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: STATUS_COLORS['待接单']}}>{statusCount('待接单')}</div><div class="stat-label">待接单</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: STATUS_COLORS['已接单']}}>{statusCount('已接单')}</div><div class="stat-label">已接单</div></div>
      </div>

      <div class="card">
        <div class="card-title">预算消耗 - 投放计划单列表</div>
        <table>
          <thead>
            <tr><th>单号</th><th>标题</th><th>预算</th><th>已消耗</th><th>消耗率</th><th>状态</th><th>证据</th><th>预警</th><th>操作</th></tr>
          </thead>
          <tbody>
            <For each={orders()}>{o => (
              <tr>
                <td><a onClick={() => nav(`/orders/${o.id}`)} style="cursor:pointer;">{o.order_no}</a></td>
                <td>{o.title}<Show when={o.abnormal_reason}><div style="color:#f56c6c;font-size:12px;"><span class="badge-dot red"/>{o.abnormal_reason}</div></Show></td>
                <td>¥{(o.budget||0).toLocaleString()}</td>
                <td>¥{(o.spent||0).toLocaleString()}</td>
                <td>{o.budget ? ((o.spent||0) / o.budget * 100).toFixed(1) + '%' : '-'}</td>
                <td><span class="tag" style={{background: STATUS_COLORS[o.status]}}>{o.status}</span></td>
                <td><span class={`badge-dot ${o.evidence_status === '已提交' ? 'green' : 'yellow'}`} />{o.evidence_status}</td>
                <td><span style={{color: WARNING_COLORS[o.warning_level]}}><span class={`badge-dot ${o.warning_level === '正常' ? 'green' : o.warning_level === '预警' ? 'yellow' : 'red'}`} />{o.warning_level}</span></td>
                <td><button class="btn btn-sm btn-default" onClick={() => nav(`/orders/${o.id}`)}>详情</button></td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default BusinessBudget;
