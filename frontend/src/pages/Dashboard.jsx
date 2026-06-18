import { createSignal, onMount, Show, For } from 'solid-js';
import { A, useNavigate } from '../router.jsx';
import { api, showToast } from '../store/auth.jsx';

export default function Dashboard() {
  const [stats, setStats] = createSignal(null);
  const [loading, setLoading] = createSignal(true);
  const navigate = useNavigate();

  async function load() {
    try {
      setLoading(true);
      const data = await api.getDashboard();
      setStats(data);
    } catch (e) {
      showToast(e.message || '加载失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  onMount(load);

  function renderBar(items, colorVar, total) {
    return (
      <div style={{ marginTop: 12 }}>
        <For each={items}>
          {item => {
            const pct = total > 0 ? Math.round(item.count / total * 100) : 0;
            return (
              <div style={{ marginBottom: 8 }}>
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: 4,
                  fontSize: 12,
                  color: '#595959'
                }}>
                  <span>{item.label}</span>
                  <span style={{ fontWeight: 600, color: '#262626' }}>
                    {item.count} {total > 0 && <span style={{ color: '#8c8c8c' }}>({pct}%)</span>}
                  </span>
                </div>
                <div style={{
                  height: 8,
                  background: '#f5f5f5',
                  borderRadius: 4,
                  overflow: 'hidden'
                }}>
                  <div style={{
                    height: '100%',
                    width: `${pct}%`,
                    background: `var(${colorVar})`,
                    borderRadius: 4,
                    transition: 'width 0.3s'
                  }}></div>
                </div>
              </div>
            );
          }}
        </For>
      </div>
    );
  }

  return (
    <div>
      <div class="page-header">
        <div>
          <h2 class="page-title">首页概览</h2>
          <div class="page-subtitle">酒店集团月底集中处理会议订单 · 全链路责任链可视化</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => navigate('/orders')}>查看全部订单</button>
          <button onClick={() => navigate('/queue')}>进入月底队列</button>
        </div>
      </div>

      <Show when={!loading() && stats()}>
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">全部会议订单</div>
            <div class="stat-value">{stats().summary.total_orders}</div>
            <div class="stat-extra">当前系统累计</div>
          </div>
          <div class="stat-card warn">
            <div class="stat-label">待办理 / 待签收</div>
            <div class="stat-value">{stats().summary.pending_sign_count}</div>
            <div class="stat-extra">
              <A href="/orders?scope=todo">查看我待办 →</A>
            </div>
          </div>
          <div class="stat-card danger">
            <div class="stat-label">异常回传（需补正/重办）</div>
            <div class="stat-value">{stats().summary.exception_return_count}</div>
            <div class="stat-extra">含缺材料/退回/并发冲突</div>
          </div>
          <div class="stat-card success">
            <div class="stat-label">签收完成（归档）</div>
            <div class="stat-value">{stats().summary.completed_count}</div>
            <div class="stat-extra">
              累计费用 {stats().summary.completed_total_amount.toFixed(2)} 元
            </div>
          </div>
          <div class="stat-card purple">
            <div class="stat-label">我的待办</div>
            <div class="stat-value">{stats().summary.my_todo_count}</div>
            <div class="stat-extra">按当前角色分配</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
          <div class="card">
            <div class="card-title">按订单状态</div>
            {renderBar(stats().by_status, '--primary', stats().summary.total_orders)}
          </div>
          <div class="card">
            <div class="card-title">当前处理环节（责任链）</div>
            {renderBar(stats().by_current_handler, '--warning', stats().summary.total_orders)}
          </div>
          <div class="card">
            <div class="card-title">预警等级（按截止时间）</div>
            {renderBar(stats().by_warning_level, '--danger', stats().summary.total_orders)}
          </div>
          <div class="card">
            <div class="card-title">异常类型分布</div>
            {(() => {
              const total = stats().by_exception_type.reduce((s, x) => s + x.count, 0);
              return renderBar(stats().by_exception_type, '--primary', Math.max(1, total));
            })()}
            <div style={{
              marginTop: 12,
              padding: 12,
              background: '#fafcff',
              borderRadius: 6,
              fontSize: 12,
              color: '#595959',
              lineHeight: 1.7
            }}>
              <strong style={{ color: '#262626' }}>四类演示数据：</strong><br />
              · 缺材料 → MT20260618002（前厅接待待补正）<br />
              · 逾期 → MT20260615003（已过截止时间，紧急）<br />
              · 退回 → MT20260610004（值班经理退回客房主管）<br />
              · 并发冲突 → MT20260605005（已解决并归档）
            </div>
          </div>
        </div>

        <div class="card" style={{ marginTop: 16 }}>
          <div class="card-title">
            <span>📌 责任链流程说明</span>
          </div>
          <div class="flow-stepper">
            <div class="flow-step done">
              <div class="flow-step-circle">1</div>
              <div class="flow-step-title">会议预订</div>
              <div class="flow-step-role">前厅接待（创建/补正）</div>
            </div>
            <div class="flow-step active">
              <div class="flow-step-circle">2</div>
              <div class="flow-step-title">场地布置 + 费用确认</div>
              <div class="flow-step-role">客房主管（办理）</div>
            </div>
            <div class="flow-step">
              <div class="flow-step-circle">3</div>
              <div class="flow-step-title">复核归档</div>
              <div class="flow-step-role">值班经理（集团复核）</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>角色</th>
                <th>可见动作</th>
                <th>可处理状态</th>
                <th>三段状态标识</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>前厅接待（会议登记员）</td>
                <td>创建会议订单 · 补正材料 · 编辑草稿</td>
                <td>异常回传（exception_return）</td>
                <td>待签收 → 异常回传 → 签收完成</td>
              </tr>
              <tr>
                <td>客房主管（会议审核主管）</td>
                <td>签收办理 · 退回补正 · 批量办理</td>
                <td>待签收 / 异常回传</td>
                <td>待签收 → 异常回传 → 签收完成</td>
              </tr>
              <tr>
                <td>值班经理（集团复核负责人）</td>
                <td>复核 · 归档 · 退回 · 批量归档 · 导出</td>
                <td>待签收 / 签收完成</td>
                <td>待签收 → 异常回传 → 签收完成</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Show>
    </div>
  );
}
