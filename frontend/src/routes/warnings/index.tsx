import { component$, useSignal, useVisibleTask$ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { Link } from '@builder.io/qwik-city';
import { api, STATUS_MAP } from '../../utils/api';

export default component$(() => {
  const warnings = useSignal<any[]>([]);
  const loading = useSignal(true);
  const error = useSignal('');

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async () => {
    try {
      warnings.value = await api.getWarnings();
    } catch (e: any) {
      error.value = e.message || '加载失败';
    } finally {
      loading.value = false;
    }
  });

  const getWarningLevel = (daysRemaining: number) => {
    if (daysRemaining <= 0) return 'overdue';
    if (daysRemaining <= 3) return 'approaching';
    return 'normal';
  };

  const getWarningLevelText = (level: string) => {
    if (level === 'overdue') return '已逾期';
    if (level === 'approaching') return '即将到期';
    return '正常';
  };

  return (
    <div>
      <div class="page-header">
        <h1>预警队列</h1>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}

      {loading.value && <div class="loading">加载中</div>}

      {!loading.value && warnings.value.length === 0 && (
        <div class="card">
          <div class="card-body">
            <div class="empty-state"><p>暂无预警信息</p></div>
          </div>
        </div>
      )}

      {!loading.value && warnings.value.length > 0 && (
        <div class="card">
          <div class="card-header">
            预警列表
            <span style="font-size: 13px; color: var(--text-secondary); font-weight: 400;">
              共 {warnings.value.length} 条
            </span>
          </div>
          <div class="card-body" style="padding: 0;">
            <div class="table-container">
              <table>
                <thead>
                  <tr>
                    <th>申请ID</th>
                    <th>申请人</th>
                    <th>状态</th>
                    <th>预警级别</th>
                    <th>剩余天数</th>
                    <th>处理人</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {warnings.value.map((w, idx) => {
                    const level = w.warning_level || getWarningLevel(w.days_remaining);
                    return (
                      <tr key={idx}>
                        <td>{w.application?.id || w.application_id || '-'}</td>
                        <td>{w.application?.applicant_name || '-'}</td>
                        <td>
                          <span class={`status-badge status-${w.application?.status || ''}`}>
                            {STATUS_MAP[w.application?.status] || w.application?.status || '-'}
                          </span>
                        </td>
                        <td>
                          <span class={`warning-${level}`}>
                            <span class={`warning-dot ${level}`}></span>
                            {getWarningLevelText(level)}
                          </span>
                        </td>
                        <td>
                          <span class={`warning-${level}`}>
                            {w.days_remaining != null
                              ? w.days_remaining <= 0
                                ? `逾期 ${Math.abs(w.days_remaining)} 天`
                                : `${w.days_remaining} 天`
                              : '-'}
                          </span>
                        </td>
                        <td>{w.handler_name || w.application?.current_handler_id || '-'}</td>
                        <td>
                          <Link
                            href={`/applications/${w.application?.id || w.application_id}`}
                            class="btn btn-primary btn-sm"
                          >
                            查看
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: '预警队列 - 燃气开户系统',
};
