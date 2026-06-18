import { createSignal, onMount, Show, For } from 'solid-js';
import { useNavigate } from '../router.jsx';
import { api, showToast, useAuthStore } from '../store/auth.jsx';
import {
  StatusBadge, WarningBadge, RoleBadge, ExceptionBadge,
  formatTime
} from '../components/Common.jsx';

export default function MonthlyQueue() {
  const navigate = useNavigate();
  const { userRole } = useAuthStore();
  const [loading, setLoading] = createSignal(false);
  const [onlyMy, setOnlyMy] = createSignal(true);
  const [viewMode, setViewMode] = createSignal('card');
  const [warningFilter, setWarningFilter] = createSignal('all');
  const [data, setData] = createSignal({ total: 0, by_warning: {}, items: [] });

  async function load() {
    try {
      setLoading(true);
      const q = await api.getMonthlyQueue(onlyMy());
      setData(q);
    } catch (e) {
      showToast(e.message || '加载失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  onMount(load);

  async function doExport() {
    try {
      await api.exportCsv({ include_completed: 'false' });
      showToast('已开始导出月底待处理 CSV', 'success');
    } catch (e) {
      showToast(e.message || '导出失败', 'error');
    }
  }

  function filteredItems() {
    const items = data().items || [];
    if (warningFilter() === 'all') return items;
    return items.filter(i => i.warning_level === warningFilter());
  }

  function openDetail(id) {
    navigate(`/orders/${id}`);
  }

  return (
    <div>
      <div class="page-header">
        <div>
          <h2 class="page-title">月底集中处理队列</h2>
          <div class="page-subtitle">
            酒店集团月底队列 · 责任人 / 截止时间 / 预警等级 / 会议订单状态 一体化串联
          </div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card danger">
          <div class="stat-label">🚨 紧急（24小时内/已逾期）</div>
          <div class="stat-value">{data().by_warning?.danger || 0}</div>
          <div class="stat-extra">需立即处理</div>
        </div>
        <div class="stat-card warn">
          <div class="stat-label">⚠️ 预警（24-48小时内）</div>
          <div class="stat-value">{data().by_warning?.warn || 0}</div>
          <div class="stat-extra">请尽快跟进</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">✅ 正常（48小时以上）</div>
          <div class="stat-value">{data().by_warning?.normal || 0}</div>
          <div class="stat-extra">按计划办理</div>
        </div>
        <div class="stat-card purple">
          <div class="stat-label">📋 总计待处理</div>
          <div class="stat-value">{data().total || 0}</div>
          <div class="stat-extra">含所有未归档订单</div>
        </div>
      </div>

      <div class="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <label class="checkbox">
            <input type="checkbox" checked={onlyMy()} onChange={e => { setOnlyMy(e.target.checked); setTimeout(load, 0); }} />
            只看 <strong>我的角色</strong> 负责的订单
          </label>
          <div style={{ width: 1, height: 24, background: '#e8e8e8' }} />
          <div class="tabs" style={{ margin: 0, border: 'none' }}>
            <div
              class={`tab-item ${warningFilter() === 'all' ? 'active' : ''}`}
              onClick={() => setWarningFilter('all')}
            >全部 ({data().total || 0})</div>
            <div
              class={`tab-item ${warningFilter() === 'danger' ? 'active' : ''}`}
              onClick={() => setWarningFilter('danger')}
              style={{ color: warningFilter() === 'danger' ? '#cf1322' : undefined }}
            >🚨 紧急 ({data().by_warning?.danger || 0})</div>
            <div
              class={`tab-item ${warningFilter() === 'warn' ? 'active' : ''}`}
              onClick={() => setWarningFilter('warn')}
              style={{ color: warningFilter() === 'warn' ? '#d46b08' : undefined }}
            >⚠️ 预警 ({data().by_warning?.warn || 0})</div>
            <div
              class={`tab-item ${warningFilter() === 'normal' ? 'active' : ''}`}
              onClick={() => setWarningFilter('normal')}
            >✅ 正常 ({data().by_warning?.normal || 0})</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div class="tabs" style={{ margin: 0, border: 'none' }}>
            <div
              class={`tab-item ${viewMode() === 'card' ? 'active' : ''}`}
              onClick={() => setViewMode('card')}
            >卡片视图</div>
            <div
              class={`tab-item ${viewMode() === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
            >列表视图</div>
          </div>
          <button onClick={doExport}>📤 导出</button>
          <button class="primary" onClick={load}>🔄 刷新</button>
        </div>
      </div>

      <Show when={filteredItems().length === 0 && !loading()}>
        <div class="card"><div class="empty-state">🎉 没有待处理事项，真棒！</div></div>
      </Show>

      <Show when={viewMode() === 'card'}>
        <div class="queue-grid">
          <For each={filteredItems()}>
            {item => (
              <div
                class={`queue-card ${
                  item.warning_level === 'danger' ? 'danger' :
                  item.warning_level === 'warn' ? 'warn' : ''
                }`}
                style={{ cursor: 'pointer' }}
                onClick={() => openDetail(item.id)}
              >
                <div class="queue-card-header">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div class="queue-order-no">{item.order_no}</div>
                    <div class="queue-title">
                      {item.title}
                      <span style={{ marginLeft: 8, display: 'inline-block' }}>
                        <WarningBadge level={item.warning_level} />
                      </span>
                    </div>
                  </div>
                  <div style={{ flexShrink: 0, textAlign: 'right' }}>
                    <StatusBadge status={item.status} />
                  </div>
                </div>
                <div class="queue-info">
                  <div class="queue-info-label">处理环节</div>
                  <div class="queue-info-value"><RoleBadge role={item.current_handler_role} /></div>
                  <div class="queue-info-label">责任人</div>
                  <div class="queue-info-value">
                    <strong>{item.responsible_name}</strong>
                    <span style={{ color: '#8c8c8c', marginLeft: 6, fontSize: 11 }}>
                      · {item.responsible_role}
                    </span>
                  </div>
                  <div class="queue-info-label">会议日期</div>
                  <div class="queue-info-value">{item.meeting_date || '-'} · {item.venue || '-'}</div>
                  <div class="queue-info-label">异常类型</div>
                  <div class="queue-info-value">
                    {item.exception_type ? <ExceptionBadge type={item.exception_type} /> : <span style={{ color: '#8c8c8c' }}>无</span>}
                  </div>
                </div>
                <Show when={item.exception_reason}>
                  <div style={{
                    marginTop: 10, padding: 8,
                    background: item.warning_level === 'danger' ? '#fff1f0' : '#fff7e6',
                    borderRadius: 4,
                    fontSize: 11, color: item.warning_level === 'danger' ? '#a8071a' : '#d46b08',
                    lineHeight: 1.5,
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                  }}
                    title={item.exception_reason}
                  >
                    ⚠️ {item.exception_reason}
                  </div>
                </Show>
                <div class="queue-footer">
                  <div>
                    <div style={{ fontSize: 11, color: '#8c8c8c' }}>截止时间：{item.deadline_text}</div>
                    <div class={`queue-remaining ${
                      item.warning_level === 'danger' ? 'danger' :
                      item.warning_level === 'warn' ? 'warn' : ''
                    }`}>
                      ⏱️ {item.remaining}
                    </div>
                  </div>
                  <button class="small primary" onClick={(e) => { e.stopPropagation(); openDetail(item.id); }}>
                    立即办理 →
                  </button>
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>

      <Show when={viewMode() === 'table'}>
        <div class="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead>
              <tr>
                <th>订单号</th>
                <th>会议标题</th>
                <th>状态</th>
                <th>处理环节</th>
                <th>责任角色</th>
                <th>责任人</th>
                <th>异常</th>
                <th>预警等级</th>
                <th>截止时间</th>
                <th>剩余时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <For each={filteredItems()}>
                {item => (
                  <tr
                    style={{
                      background: item.warning_level === 'danger' ? '#fffbfb' :
                                  item.warning_level === 'warn' ? '#fffdf5' : undefined,
                      cursor: 'pointer'
                    }}
                    onClick={() => openDetail(item.id)}
                  >
                    <td style={{ fontFamily: 'SFMono-Regular, Consolas, monospace', fontSize: 12 }}>
                      {item.order_no}
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{item.title}</div>
                      <div style={{ color: '#8c8c8c', fontSize: 11, marginTop: 2 }}>
                        {item.meeting_date} · {item.venue}
                      </div>
                    </td>
                    <td><StatusBadge status={item.status} /></td>
                    <td><RoleBadge role={item.current_handler_role} /></td>
                    <td>{item.responsible_role}</td>
                    <td><strong>{item.responsible_name}</strong></td>
                    <td>{item.exception_type ? <ExceptionBadge type={item.exception_type} /> : '-'}</td>
                    <td><WarningBadge level={item.warning_level} /></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{item.deadline_text}</td>
                    <td>
                      <span class={`queue-remaining ${
                        item.warning_level === 'danger' ? 'danger' :
                        item.warning_level === 'warn' ? 'warn' : ''
                      }`}>
                        {item.remaining}
                      </span>
                    </td>
                    <td>
                      <button class="small primary" onClick={(e) => { e.stopPropagation(); openDetail(item.id); }}>办理</button>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </Show>

      <div class="card" style={{ marginTop: 20 }}>
        <div class="card-title"><span>📖 队列排序规则 & 字段说明</span></div>
        <table>
          <thead>
            <tr>
              <th>字段</th><th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>排序优先级</td>
              <td>紧急（danger） → 预警（warn） → 正常（normal），同等级按截止时间升序排列，保证最先到期的排在最前</td>
            </tr>
            <tr>
              <td>责任角色 / 责任人</td>
              <td>前厅接待（创建人） / 客房主管（被指派人或签收池） / 值班经理（集团复核池）</td>
            </tr>
            <tr>
              <td>预警等级</td>
              <td>正常（剩余 &gt; 24h） / 预警（0~24h） / 紧急（已逾期 或 剩余 &lt; 0h）</td>
            </tr>
            <tr>
              <td>异常类型入库</td>
              <td>缺材料 / 逾期 / 退回 / 并发冲突，异常原因持久化保存于后端（非前端状态）</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
