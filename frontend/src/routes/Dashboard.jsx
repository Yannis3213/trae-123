import { createSignal, onMount, For } from 'solid-js';
import { api } from '../lib/api.js';
import { STATUS_COLORS, WARNING_COLORS, ROLE_LABELS, BUSINESS_LINES } from '../lib/store.js';

const Dashboard = () => {
  const [data, setData] = createSignal(null);

  onMount(async () => {
    try { setData(await api.getDashboard()); } catch (e) {}
  });

  const statusCount = (s) => data()?.statusStats?.find(x => x.status === s)?.count || 0;
  const total = () => statusCount('待接单') + statusCount('已接单') + statusCount('验收通过');

  return (
    <div>
      <div class="stat-grid">
        <div class="stat-card">
          <div class="stat-num">{total()}</div>
          <div class="stat-label">投放计划单总数</div>
        </div>
        <For each={['待接单', '已接单', '验收通过']}>{s => (
          <div class="stat-card">
            <div class="stat-num" style={{color: STATUS_COLORS[s]}}>{statusCount(s)}</div>
            <div class="stat-label">{s}</div>
          </div>
        )}</For>
        <div class="stat-card">
          <div class="stat-num" style={{color: '#f56c6c'}}>{data()?.overdueStats?.find(x=>x.is_overdue===1)?.count||0}</div>
          <div class="stat-label">逾期未处理</div>
        </div>
        <div class="stat-card">
          <div class="stat-num" style={{color: '#e6a23c'}}>{data()?.warningStats?.find(x=>x.warning_level==='预警')?.count||0}</div>
          <div class="stat-label">预警中</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">业务线分布</div>
        <table>
          <thead>
            <tr>
              <th>业务线</th>
              <th>单数</th>
              <th>总金额(元)</th>
              <th>总预算(元)</th>
              <th>已消耗(元)</th>
              <th>消耗率</th>
            </tr>
          </thead>
          <tbody>
            <For each={BUSINESS_LINES}>{bl => {
              const s = data()?.businessStats?.find(x => x.business_line === bl);
              const rate = s && s.total_budget ? ((s.total_spent / s.total_budget) * 100).toFixed(1) + '%' : '0%';
              return (
                <tr>
                  <td>{bl}</td>
                  <td>{s?.count || 0}</td>
                  <td>{(s?.total_amount || 0).toLocaleString()}</td>
                  <td>{(s?.total_budget || 0).toLocaleString()}</td>
                  <td>{(s?.total_spent || 0).toLocaleString()}</td>
                  <td>{rate}</td>
                </tr>
              );
            }}</For>
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-title">责任人处理情况</div>
        <table>
          <thead>
            <tr>
              <th>姓名</th>
              <th>角色</th>
              <th>当前处理单数</th>
            </tr>
          </thead>
          <tbody>
            <For each={data()?.handlerStats || []}>{h => (
              <tr>
                <td>{h.name}</td>
                <td>{ROLE_LABELS[h.role] || h.role}</td>
                <td>{h.count}</td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Dashboard;
