import { component$, useSignal, useVisibleTask$ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { Link } from '@builder.io/qwik-city';
import { api } from '../../utils/api';

export default component$(() => {
  const exceptions = useSignal<any[]>([]);
  const loading = useSignal(true);
  const error = useSignal('');

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async () => {
    try {
      exceptions.value = await api.getExceptions();
    } catch (e: any) {
      error.value = e.message || '加载失败';
    } finally {
      loading.value = false;
    }
  });

  const typeLabels: Record<string, string> = {
    overdue: '逾期异常',
    missing_materials: '资料缺失',
    system_error: '系统错误',
    manual_override: '人工干预',
    data_inconsistency: '数据不一致',
  };

  return (
    <div>
      <div class="page-header">
        <h1>异常日志</h1>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}

      {loading.value && <div class="loading">加载中</div>}

      {!loading.value && exceptions.value.length === 0 && (
        <div class="card">
          <div class="card-body">
            <div class="empty-state"><p>暂无异常日志</p></div>
          </div>
        </div>
      )}

      {!loading.value && exceptions.value.length > 0 && (
        <div class="card">
          <div class="card-header">
            异常记录
            <span style="font-size: 13px; color: var(--text-secondary); font-weight: 400;">
              共 {exceptions.value.length} 条
            </span>
          </div>
          <div class="card-body" style="padding: 0;">
            <div class="table-container">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>异常类型</th>
                    <th>原因</th>
                    <th>关联申请</th>
                    <th>操作人</th>
                    <th>创建时间</th>
                  </tr>
                </thead>
                <tbody>
                  {exceptions.value.map((ex) => (
                    <tr key={ex.id}>
                      <td>{ex.id}</td>
                      <td>
                        <span class="status-badge status-overdue">
                          {typeLabels[ex.type] || ex.type}
                        </span>
                      </td>
                      <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        {ex.reason || '-'}
                      </td>
                      <td>
                        {ex.application_id ? (
                          <Link href={`/applications/${ex.application_id}`} class="btn btn-primary btn-sm">
                            查看 {ex.application_id}
                          </Link>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>{ex.operator_id || '-'}</td>
                      <td>{ex.created_at || '-'}</td>
                    </tr>
                  ))}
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
  title: '异常日志 - 燃气开户系统',
};
