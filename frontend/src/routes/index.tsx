import { component$, useSignal, useVisibleTask$ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { Link } from '@builder.io/qwik-city';
import { api, getUser, ROLE_MAP, ROLE_BADGE_CLASS, STATUS_MAP } from '../utils/api';

export default component$(() => {
  const stats = useSignal<any>(null);
  const loading = useSignal(true);
  const user = useSignal<any>(null);

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async () => {
    user.value = getUser();
    try {
      stats.value = await api.getStats();
    } catch (e) {
      console.error(e);
    } finally {
      loading.value = false;
    }
  });

  const statusCards = [
    { key: 'pending_dispatch', label: '待派发', icon: '📨', bg: '#f9a825' },
    { key: 'processing', label: '处理中', icon: '⚙️', bg: '#1a73e8' },
    { key: 'pending_review', label: '待审核', icon: '📝', bg: '#7b1fa2' },
    { key: 'returned', label: '待补正', icon: '↩️', bg: '#e65100' },
    { key: 'overdue', label: '已逾期', icon: '🔴', bg: '#c62828' },
    { key: 'closed', label: '已关闭', icon: '✅', bg: '#2e7d32' },
  ];

  return (
    <div>
      <div class="page-header">
        <h1>仪表盘</h1>
        {user.value && (
          <div style="display: flex; align-items: center; gap: 8px;">
            <span>当前用户：</span>
            <strong>{user.value.username || user.value.name}</strong>
            <span class={`role-badge ${ROLE_BADGE_CLASS[user.value.role] || ''}`}>
              {ROLE_MAP[user.value.role] || user.value.role}
            </span>
          </div>
        )}
      </div>

      {loading.value && <div class="loading">加载中</div>}

      {stats.value && (
        <>
          <div class="stats-grid">
            {statusCards.map((card) => (
              <div key={card.key} class="stat-card">
                <div class="stat-icon" style={`background: ${card.bg};`}>{card.icon}</div>
                <div class="stat-info">
                  <h3>{stats.value.status_counts?.[card.key] ?? 0}</h3>
                  <p>{card.label}</p>
                </div>
              </div>
            ))}
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px;">
            <div class="card">
              <div class="card-header">当前处理人分布</div>
              <div class="card-body">
                {stats.value.handler_counts && Object.keys(stats.value.handler_counts).length > 0 ? (
                  <div class="handler-grid">
                    {Object.entries(stats.value.handler_counts).map(([handlerId, count]: [string, any]) => (
                      <div key={handlerId} class="handler-card">
                        <div class="handler-avatar">{handlerId.charAt(0).toUpperCase()}</div>
                        <div class="handler-info">
                          <div class="handler-name">{handlerId}</div>
                          <div class="handler-count">{count} 个申请</div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div class="empty-state"><p>暂无处理人数据</p></div>
                )}
              </div>
            </div>

            <div class="card">
              <div class="card-header">快速入口</div>
              <div class="card-body">
                <div style="display: flex; flex-direction: column; gap: 12px;">
                  <Link href="/applications?status=pending_dispatch" class="btn btn-primary" style="justify-content: flex-start;">
                    📨 查看待派发申请
                  </Link>
                  <Link href="/applications?status=processing" class="btn btn-secondary" style="justify-content: flex-start;">
                    ⚙️ 查看处理中申请
                  </Link>
                  <Link href="/warnings" class="btn btn-secondary" style="justify-content: flex-start;">
                    ⚠️ 查看预警队列
                  </Link>
                  <Link href="/exceptions" class="btn btn-secondary" style="justify-content: flex-start;">
                    🔍 查看异常日志
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              概览
              <span style="font-size: 13px; color: var(--text-secondary); font-weight: 400;">
                共 {stats.value.total ?? 0} 个申请
              </span>
            </div>
            <div class="card-body">
              <div style="display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 20px;">
                {statusCards.map((card) => {
                  const count = stats.value.status_counts?.[card.key] ?? 0;
                  const total = stats.value.total || 1;
                  const pct = Math.round((count / total) * 100);
                  return (
                    <div key={card.key} style="flex: 1; min-width: 120px; text-align: center;">
                      <div style="font-size: 20px; font-weight: 700; color: var(--status-${card.key});">
                        {count}
                      </div>
                      <div style="font-size: 13px; color: var(--text-secondary);">
                        {card.key === 'returned' ? card.label : (STATUS_MAP[card.key] || card.label)}
                      </div>
                      <div style="margin-top: 4px; height: 4px; background: #e0e4e8; border-radius: 2px; overflow: hidden;">
                        <div style={`height: 100%; width: ${pct}%; background: var(--status-${card.key}); border-radius: 2px;`}></div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style="padding-top: 16px; border-top: 1px solid var(--border);">
                <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                  <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 14px; color: var(--text-secondary);">总补正次数：</span>
                    <span class="correction-badge correction-badge-orange" style="font-size: 14px; padding: 4px 12px;">
                      {stats.value.total_correction_count ?? 0} 次
                    </span>
                  </div>
                  {(stats.value.status_counts?.returned ?? 0) > 0 && (
                    <div style="display: flex; align-items: center; gap: 8px;">
                      <span style="font-size: 14px; color: var(--text-secondary);">待补正申请：</span>
                      <Link
                        href="/applications?status=returned"
                        class="correction-badge correction-badge-orange"
                        style="font-size: 14px; padding: 4px 12px; text-decoration: none;"
                      >
                        {stats.value.status_counts.returned} 个 →
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: '仪表盘 - 燃气开户系统',
};
