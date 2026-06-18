import { component$, $, useSignal, useTask$ } from '@builder.io/qwik';
import { routeLoader$, useNavigate, Form, routeAction$ } from '@builder.io/qwik-city';
import { api } from '~/api';
import {
  RentReturnApplication,
  User,
  Stats,
  STATUS_LABELS,
  PRIORITY_LABELS,
  EXCEPTION_LABELS,
  STATUS_COLORS,
  PRIORITY_COLORS,
  EXCEPTION_COLORS,
  isOverdueByDeadline,
} from '~/types';
import AppHeader, { getAuthToken, getAuthUser, useAuthUser } from '~/components/app-header';

export const useListLoader = routeLoader$(async ({ cookie, url }) => {
  const token = getAuthToken(cookie);
  const user = getAuthUser(cookie);
  if (!token) return { applications: [], users: [], stats: null as Stats | null, user };

  const params: Record<string, string> = {};
  for (const [k, v] of url.searchParams.entries()) {
    if (v) params[k] = v;
  }

  const [applications, users, stats] = await Promise.all([
    api.getApplications(token, params),
    api.getUsers(token),
    api.getStats(token),
  ]);
  return { applications, users, stats, user };
});

export const useBatchCloseAction = routeAction$(async (data, { cookie }) => {
  const token = getAuthToken(cookie);
  if (!token) return { success: false, error: '未登录' };
  const ids = String(data.ids).split(',').filter(Boolean).map(Number);
  try {
    const result = await api.batchClose(token, ids);
    return { success: true, result };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
});

export default component$(() => {
  const loader = useListLoader();
  const user = useAuthUser();
  const nav = useNavigate();
  const batchAction = useBatchCloseAction();

  const selected = useSignal<Set<number>>(new Set());
  const statusFilter = useSignal('');
  const priorityFilter = useSignal('');
  const exceptionFilter = useSignal('');
  const handlerFilter = useSignal('');
  const deadlineFrom = useSignal('');
  const deadlineTo = useSignal('');
  const keyword = useSignal('');

  useTask$(({ track }) => {
    track(() => batchAction.value);
    if (batchAction.value?.success) {
      selected.value = new Set();
    }
  });

  const toggleSelect$ = $((id: number) => {
    const next = new Set(selected.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selected.value = next;
  });

  const toggleSelectAll$ = $(() => {
    const all = loader.value.applications as RentReturnApplication[];
    const today = new Date().toISOString().split('T')[0];
    const closeable = all.filter(a => a.status !== 'closed' && !isOverdueByDeadline(a, today)).map(a => a.id);
    const allSelected = closeable.every(id => selected.value.has(id));
    if (allSelected) {
      selected.value = new Set();
    } else {
      selected.value = new Set(closeable);
    }
  });

  const applyFilter$ = $(async () => {
    const params = new URLSearchParams();
    if (statusFilter.value) params.set('status', statusFilter.value);
    if (priorityFilter.value) params.set('priority', priorityFilter.value);
    if (exceptionFilter.value) params.set('exceptionType', exceptionFilter.value);
    if (handlerFilter.value) params.set('handlerId', handlerFilter.value);
    if (deadlineFrom.value) params.set('deadlineFrom', deadlineFrom.value);
    if (deadlineTo.value) params.set('deadlineTo', deadlineTo.value);
    if (keyword.value) params.set('keyword', keyword.value);
    await nav(`/applications?${params.toString()}`);
  });

  const resetFilter$ = $(async () => {
    statusFilter.value = '';
    priorityFilter.value = '';
    exceptionFilter.value = '';
    handlerFilter.value = '';
    deadlineFrom.value = '';
    deadlineTo.value = '';
    keyword.value = '';
    await nav('/applications');
  });

  const goDetail$ = $((id: number) => nav(`/applications/${id}`));
  const today = new Date().toISOString().split('T')[0];

  const stats = loader.value.stats as Stats | null;
  const users = loader.value.users as User[];
  const apps = loader.value.applications as RentReturnApplication[];
  const maintenanceUsers = users.filter(u => u.role === 'maintenance_staff');

  return (
    <div>
      <AppHeader />
      <div class="page-container">
        <div class="page-header">
          <h1>月底集中处理退租申请</h1>
          <div class="user-info">
            <span>今日：{today}</span>
            {user.value?.role === 'rental_staff' && (
              <button class="btn btn-primary" onClick$={() => nav('/applications/new')}>
                + 新建退租申请
              </button>
            )}
          </div>
        </div>

        {stats && (
          <div class="stats-grid">
            <div class="stat-card primary">
              <div class="stat-label">申请总数</div>
              <div class="stat-value">{stats.total}</div>
            </div>
            <div class="stat-card warning">
              <div class="stat-label">待派发</div>
              <div class="stat-value">{stats.byStatus.pending_dispatch}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">处理中</div>
              <div class="stat-value" style={{ color: STATUS_COLORS.processing }}>{stats.byStatus.processing}</div>
            </div>
            <div class="stat-card success">
              <div class="stat-label">已关闭</div>
              <div class="stat-value">{stats.byStatus.closed}</div>
            </div>
            <div class="stat-card danger">
              <div class="stat-label">逾期未办</div>
              <div class="stat-value">{stats.overdueCount}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">缺证据</div>
              <div class="stat-value" style={{ color: EXCEPTION_COLORS.missing_evidence }}>
                {stats.byException.missing_evidence}
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">退回补正</div>
              <div class="stat-value" style={{ color: EXCEPTION_COLORS.returned_for_correction }}>
                {stats.byException.returned_for_correction}
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-label">我的待办</div>
              <div class="stat-value" style={{ color: '#722ed1' }}>{stats.myTasks}</div>
            </div>
          </div>
        )}

        <div class="filter-bar">
          <div class="form-row">
            <label>状态</label>
            <select bind:value={statusFilter}>
              <option value="">全部</option>
              <option value="pending_dispatch">待派发</option>
              <option value="processing">处理中</option>
              <option value="closed">已关闭</option>
            </select>
          </div>
          <div class="form-row">
            <label>优先级</label>
            <select bind:value={priorityFilter}>
              <option value="">全部</option>
              <option value="low">低</option>
              <option value="medium">中</option>
              <option value="high">高</option>
              <option value="urgent">紧急</option>
            </select>
          </div>
          <div class="form-row">
            <label>异常类型</label>
            <select bind:value={exceptionFilter}>
              <option value="">全部</option>
              <option value="normal">顺利</option>
              <option value="missing_evidence">缺证据</option>
              <option value="overdue">逾期</option>
              <option value="returned_for_correction">退回补正</option>
              <option value="status_conflict">状态冲突</option>
            </select>
          </div>
          <div class="form-row">
            <label>责任维修员</label>
            <select bind:value={handlerFilter}>
              <option value="">全部</option>
              {maintenanceUsers.map(u => (
                <option key={u.id} value={u.id}>{u.realName}</option>
              ))}
            </select>
          </div>
          <div class="form-row">
            <label>截止日期从</label>
            <input type="date" bind:value={deadlineFrom} />
          </div>
          <div class="form-row">
            <label>截止日期至</label>
            <input type="date" bind:value={deadlineTo} />
          </div>
          <div class="form-row">
            <label>关键词</label>
            <input type="text" bind:value={keyword} placeholder="租客/房间/单号" />
          </div>
          <div class="actions">
            <button class="btn btn-primary" onClick$={applyFilter$}>筛选</button>
            <button class="btn" onClick$={resetFilter$}>重置</button>
          </div>
        </div>

        {selected.value.size > 0 && user.value?.role === 'store_manager' && (
          <div class="batch-bar">
            <div class="selected-count">
              已选择 <b>{selected.value.size}</b> 项（逾期单据不会被批量关闭）
            </div>
            <Form action={batchAction}>
              <input type="hidden" name="ids" value={Array.from(selected.value).join(',')} />
              <button type="submit" class="btn btn-success">批量复核关闭</button>
            </Form>
          </div>
        )}

        {batchAction.value?.success && (
          <div class="alert alert-success">
            <div style={{ fontWeight: 600, marginBottom: '6px' }}>
              批量关闭完成（批次号：
              <span style={{ fontFamily: 'monospace', color: '#1890ff' }}>
                {batchAction.value.result.batchNo}
              </span>
              ，共 {batchAction.value.result.total} 笔）
              <button
                class="btn btn-sm btn-link"
                style={{ marginLeft: '12px' }}
                onClick$={() => window.location.href = `/batch/${batchAction.value.result.batchId}`}
              >
                查看批次详情 →
              </button>
            </div>
            <div>✅ 成功：{batchAction.value.result.success.length} 项</div>
            {batchAction.value.result.skipped?.length > 0 && (
              <div style={{ marginTop: '4px' }}>
                ⚠️ 自动跳过（逾期单据）：{batchAction.value.result.skipped.length} 项
                <ul style={{ marginTop: '4px', paddingLeft: '20px' }}>
                  {batchAction.value.result.skipped.slice(0, 5).map((f: any) => (
                    <li>{f.applicationNo || `#${f.id}`}：{f.reason}</li>
                  ))}
                  {batchAction.value.result.skipped.length > 5 && (
                    <li>... 等共 {batchAction.value.result.skipped.length} 项</li>
                  )}
                </ul>
              </div>
            )}
            {batchAction.value.result.failed?.length > 0 && (
              <div style={{ marginTop: '4px' }}>
                ❌ 失败：{batchAction.value.result.failed.length} 项
                <ul style={{ marginTop: '4px', paddingLeft: '20px' }}>
                  {batchAction.value.result.failed.slice(0, 5).map((f: any) => (
                    <li>{f.applicationNo || `#${f.id}`}：{f.reason}</li>
                  ))}
                </ul>
              </div>
            )}
            <div style={{ fontSize: '12px', marginTop: '8px', color: '#8c8c8c' }}>
              注：逾期单据不会被批量关闭，需逐条处理异常后再关闭。所有操作已写入日志，可在批次台账中追溯。
            </div>
          </div>
        )}
        {batchAction.value && !batchAction.value.success && (
          <div class="alert alert-error">{batchAction.value.error}</div>
        )}

        <div class="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead>
              <tr>
                {user.value?.role === 'store_manager' && (
                  <th style={{ width: '44px' }}>
                    <input type="checkbox" onChange$={toggleSelectAll$} />
                  </th>
                )}
                <th>申请单号</th>
                <th>租客信息</th>
                <th>房间</th>
                <th>预约退租日</th>
                <th>截止日期</th>
                <th>状态</th>
                <th>优先级</th>
                <th>异常</th>
                <th>责任人</th>
                <th>押金/扣款</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {apps.length === 0 && (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '40px', color: '#8c8c8c' }}>
                    暂无退租申请数据
                  </td>
                </tr>
              )}
              {apps.map(app => {
                const isOverdue = isOverdueByDeadline(app, today);
                const canSelect = app.status !== 'closed' && !isOverdue && user.value?.role === 'store_manager';
                return (
                  <tr key={app.id} style={{ background: isOverdue ? '#fff1f0' : undefined }}>
                    {user.value?.role === 'store_manager' && (
                      <td>
                        <input
                          type="checkbox"
                          disabled={!canSelect}
                          checked={selected.value.has(app.id)}
                          onChange$={() => toggleSelect$(app.id)}
                        />
                      </td>
                    )}
                    <td>
                      <a href={`/applications/${app.id}`} style={{ fontWeight: 600 }}>{app.applicationNo}</a>
                    </td>
                    <td>
                      <div>{app.tenantName}</div>
                      <div style={{ fontSize: '12px', color: '#8c8c8c' }}>{app.tenantPhone}</div>
                    </td>
                    <td>{app.roomNo}</td>
                    <td>{app.scheduledReturnDate}</td>
                    <td style={{ color: isOverdue ? '#f5222d' : undefined, fontWeight: isOverdue ? 600 : undefined }}>
                      {app.deadline}
                      {isOverdue && <div style={{ fontSize: '12px' }}>已逾期</div>}
                    </td>
                    <td>
                      <span class="tag" style={{ color: STATUS_COLORS[app.status], borderColor: STATUS_COLORS[app.status], background: STATUS_COLORS[app.status] + '15' }}>
                        {STATUS_LABELS[app.status]}
                      </span>
                    </td>
                    <td>
                      <span class="tag" style={{ color: PRIORITY_COLORS[app.priority], borderColor: PRIORITY_COLORS[app.priority], background: PRIORITY_COLORS[app.priority] + '15' }}>
                        {PRIORITY_LABELS[app.priority]}
                      </span>
                    </td>
                    <td>
                      <span class="tag" style={{ color: EXCEPTION_COLORS[app.exceptionType], borderColor: EXCEPTION_COLORS[app.exceptionType], background: EXCEPTION_COLORS[app.exceptionType] + '15' }}>
                        {EXCEPTION_LABELS[app.exceptionType]}
                      </span>
                      {app.exceptionReason && (
                        <div style={{ fontSize: '11px', color: '#8c8c8c', marginTop: '4px', maxWidth: '180px' }}>
                          {app.exceptionReason}
                        </div>
                      )}
                    </td>
                    <td>
                      <div>维修：{app.handler?.realName || '—'}</div>
                      <div style={{ fontSize: '12px', color: '#8c8c8c' }}>创建：{app.creator?.realName || '—'}</div>
                    </td>
                    <td>
                      <div>押金：¥{Number(app.depositAmount).toFixed(2)}</div>
                      <div style={{ fontSize: '12px', color: app.deductionAmount > 0 ? '#f5222d' : '#8c8c8c' }}>
                        扣款：¥{Number(app.deductionAmount).toFixed(2)}
                      </div>
                    </td>
                    <td>
                      <button class="btn btn-sm" onClick$={() => goDetail$(app.id)}>查看/处理</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
});
