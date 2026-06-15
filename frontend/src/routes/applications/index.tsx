import { component$, useSignal, useVisibleTask$, $ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { useLocation, Link } from '@builder.io/qwik-city';
import { api, STATUS_MAP, getUser } from '../../utils/api';

export default component$(() => {
  const location = useLocation();
  const applications = useSignal<any[]>([]);
  const loading = useSignal(true);
  const error = useSignal('');
  const statusFilter = useSignal('');
  const handlerFilter = useSignal('');
  const selectedId = useSignal<string | null>(null);
  const evidence = useSignal<any>(null);
  const user = useSignal<any>(null);

  const loadApplications = $(async () => {
    loading.value = true;
    error.value = '';
    try {
      const params: any = {};
      if (statusFilter.value) params.status = statusFilter.value;
      if (handlerFilter.value) params.current_handler_id = handlerFilter.value;
      applications.value = await api.getApplications(params);
    } catch (e: any) {
      error.value = e.message || '加载失败';
    } finally {
      loading.value = false;
    }
  });

  const selectApplication = $(async (app: any) => {
    selectedId.value = app.id;
    try {
      evidence.value = await api.getEvidence(app.id);
    } catch {
      evidence.value = null;
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async () => {
    user.value = getUser();
    const params = new URL(location.url.href).searchParams;
    const statusParam = params.get('status') || '';
    statusFilter.value = statusParam;
    await loadApplications();
  });

  const evidenceLabels: Record<string, string> = {
    gas_opening: '燃气开户',
    document_verification: '资料核验',
    ignition_appointment: '点火预约',
  };

  return (
    <div>
      <div class="page-header">
        <h1>申请队列</h1>
        {user.value?.role === 'customer_service' && (
          <Link href="/applications/new" class="btn btn-primary">
            ➕ 新建申请
          </Link>
        )}
      </div>

      <div class="filter-bar">
        <select
          class="form-control"
          value={statusFilter.value}
          onChange$={(e) => {
            statusFilter.value = (e.target as HTMLSelectElement).value;
            loadApplications();
          }}
        >
          <option value="">全部状态</option>
          <option value="pending_dispatch">待派发</option>
          <option value="processing">处理中</option>
          <option value="closed">已关闭</option>
        </select>
        <input
          type="text"
          class="form-control"
          placeholder="处理人ID筛选"
          value={handlerFilter.value}
          onInput$={(e) => (handlerFilter.value = (e.target as HTMLInputElement).value)}
          onKeyDown$={(e) => {
            if (e.key === 'Enter') loadApplications();
          }}
        />
        <button class="btn btn-primary btn-sm" onClick$={loadApplications}>
          搜索
        </button>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}

      <div class="two-col">
        <div class="card">
          <div class="card-header">
            申请列表
            <span style="font-size: 13px; color: var(--text-secondary); font-weight: 400;">
              共 {applications.value.length} 条
            </span>
          </div>
          <div class="card-body" style="padding: 0;">
            {loading.value && <div class="loading">加载中</div>}
            {!loading.value && applications.value.length === 0 && (
              <div class="empty-state"><p>暂无申请数据</p></div>
            )}
            {!loading.value && applications.value.length > 0 && (
              <div class="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>申请人</th>
                      <th>电话</th>
                      <th>地址</th>
                      <th>燃气类型</th>
                      <th>状态</th>
                      <th>补正次数</th>
                      <th>当前处理人</th>
                      <th>截止日期</th>
                      <th>版本</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applications.value.map((app) => (
                      <tr
                        key={app.id}
                        style={selectedId.value === app.id ? 'background: var(--primary-light);' : ''}
                        onClick$={() => selectApplication(app)}
                      >
                        <td>{app.id}</td>
                        <td>{app.applicant_name}</td>
                        <td>{app.applicant_phone}</td>
                        <td style="max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                          {app.address}
                        </td>
                        <td>{app.gas_type}</td>
                        <td>
                          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                            <span class={`status-badge status-${app.status}`}>
                              {STATUS_MAP[app.status] || app.status}
                            </span>
                            {app.correction_count > 0 && (app.status === 'returned' || app.status === 'pending_dispatch') && (
                              <span
                                class={`correction-badge correction-badge-sm ${app.status === 'returned' ? 'correction-badge-orange' : 'correction-badge-blue'}`}
                                title={`补正次数: ${app.correction_count}`}
                              >
                                补正×{app.correction_count}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          {app.correction_count > 0 ? (
                            <span
                              class={`correction-badge correction-badge-sm ${app.status === 'returned' ? 'correction-badge-orange' : 'correction-badge-blue'}`}
                            >
                              {app.correction_count} 次
                            </span>
                          ) : (
                            <span style="color: var(--text-light);">0</span>
                          )}
                        </td>
                        <td>{app.current_handler_name || app.current_handler_id || '-'}</td>
                        <td>{app.deadline || '-'}</td>
                        <td>v{app.version ?? 1}</td>
                        <td>
                          <Link
                            href={`/applications/${app.id}`}
                            class="btn btn-primary btn-sm"
                            onClick$={(e) => e.stopPropagation()}
                          >
                            详情
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div class="card">
          <div class="card-header">凭证摘要</div>
          <div class="card-body">
            {!selectedId.value && (
              <div class="empty-state"><p>点击左侧申请行查看凭证</p></div>
            )}
            {selectedId.value && !evidence.value && (
              <div class="loading">加载中</div>
            )}
            {selectedId.value && evidence.value && (
              <div style="display: flex; flex-direction: column; gap: 16px;">
                {Object.entries(evidenceLabels).map(([key, label]) => {
                  const items = evidence.value.evidence?.[key] || [];
                  return (
                    <div key={key} class="evidence-card">
                      <h4>{label}</h4>
                      {items.length > 0 ? (
                        items.map((item: any, idx: number) => (
                          <div key={idx} class="evidence-item present">
                            ✓ {item.file_name}
                          </div>
                        ))
                      ) : (
                        <div class="evidence-item missing">✗ 暂无凭证</div>
                      )}
                    </div>
                  );
                })}
                {evidence.value.missing_types && evidence.value.missing_types.length > 0 && (
                  <div class="alert alert-warning">
                    缺少类型：{evidence.value.missing_types.map((t: string) => evidenceLabels[t] || t).join('、')}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

export const head: DocumentHead = {
  title: '申请队列 - 燃气开户系统',
};
