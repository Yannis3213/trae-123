import { createSignal, onMount, For, Show } from 'solid-js';
import { useNavigate } from '../router.jsx';
import { api } from '../lib/api.js';
import { STATUS_COLORS, WARNING_COLORS } from '../lib/store.js';

const MonthlyQueue = () => {
  const nav = useNavigate();
  const [queue, setQueue] = createSignal([]);
  const [fMonth, setFMonth] = createSignal(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`);
  const [fWarning, setFWarning] = createSignal('');
  const [fStatus, setFStatus] = createSignal('');

  const load = async () => {
    try {
      setQueue(await api.getMonthlyQueue({ month: fMonth(), warning_level: fWarning(), status: fStatus() }));
    } catch (e) {}
  };

  onMount(load);

  const normal = () => queue().filter(q => q.warning_level === '正常').length;
  const warning = () => queue().filter(q => q.warning_level === '预警').length;
  const urgent = () => queue().filter(q => q.warning_level === '紧急').length;

  return (
    <div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-num">{queue().length}</div><div class="stat-label">月底队列总数</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: WARNING_COLORS['正常']}}>{normal()}</div><div class="stat-label">正常</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: WARNING_COLORS['预警']}}>{warning()}</div><div class="stat-label">预警</div></div>
        <div class="stat-card"><div class="stat-num" style={{color: WARNING_COLORS['紧急']}}>{urgent()}</div><div class="stat-label">紧急</div></div>
      </div>

      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input type="month" value={fMonth()} onChange={(e) => setFMonth(e.target.value)} />
            <select value={fWarning()} onChange={(e) => setFWarning(e.target.value)}>
              <option value="">全部预警</option>
              <option value="正常">正常</option>
              <option value="预警">预警</option>
              <option value="紧急">紧急</option>
            </select>
            <select value={fStatus()} onChange={(e) => setFStatus(e.target.value)}>
              <option value="">全部状态</option>
              <option value="待接单">待接单</option>
              <option value="已接单">已接单</option>
              <option value="验收通过">验收通过</option>
            </select>
          </div>
          <button class="btn btn-default" onClick={load}>刷新</button>
        </div>

        <table>
          <thead>
            <tr>
              <th>优先级</th>
              <th>单号</th>
              <th>标题</th>
              <th>业务线</th>
              <th>责任人</th>
              <th>截止时间</th>
              <th>预警等级</th>
              <th>状态</th>
              <th>异常</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <For each={queue()}>{(q, i) => (
              <tr>
                <td>{i() + 1}</td>
                <td><a onClick={() => nav(`/orders/${q.order_id}`)} style="cursor:pointer;">{q.order_no}</a></td>
                <td>
                  {q.title}
                  <Show when={q.abnormal_reason}><div style="color:#f56c6c;font-size:12px;"><span class="badge-dot red"/>{q.abnormal_reason}</div></Show>
                  <Show when={q.conflict_note}><div style="color:#e6a23c;font-size:12px;"><span class="badge-dot yellow"/>{q.conflict_note}</div></Show>
                  <Show when={q.return_reason}><div style="color:#e6a23c;font-size:12px;">退回：{q.return_reason}</div></Show>
                </td>
                <td>{q.business_line}</td>
                <td>{q.responsible_name || q.current_handler_name || '-'}</td>
                <td>{q.deadline?.slice(0,10) || '-'}</td>
                <td>
                  <span style={{color: WARNING_COLORS[q.warning_level]}}>
                    <span class={`badge-dot ${q.warning_level === '正常' ? 'green' : q.warning_level === '预警' ? 'yellow' : 'red'}`} />
                    {q.warning_level}
                  </span>
                  <Show when={q.is_overdue}><div style="color:#f56c6c;font-size:12px;">已逾期</div></Show>
                  <Show when={q.is_returned}><div style="color:#e6a23c;font-size:12px;">已退回</div></Show>
                </td>
                <td><span class="tag" style={{background: STATUS_COLORS[q.status]}}>{q.status}</span></td>
                <td>
                  <Show when={q.evidence_status === '待提交'}><div style="color:#e6a23c;font-size:12px;">缺证据</div></Show>
                  <Show when={q.is_overdue}><div style="color:#f56c6c;font-size:12px;">已逾期</div></Show>
                  <Show when={q.is_returned}><div style="color:#e6a23c;font-size:12px;">退回补正</div></Show>
                  <Show when={q.conflict_note}><div style="color:#e6a23c;font-size:12px;">状态冲突</div></Show>
                </td>
                <td><button class="btn btn-sm btn-default" onClick={() => nav(`/orders/${q.order_id}`)}>详情</button></td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MonthlyQueue;
