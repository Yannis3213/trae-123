import { component$, useClientEffect$, useStore } from '@builder.io/qwik';
import { Link, useNavigate } from '@builder.io/qwik-city';
import {
  api,
  statusLabels,
  subStatusLabels,
  subStatusColors,
  warningLevelColors,
  roleLabels,
} from '~/lib/api';
import { Layout } from '~/components/Layout';

interface Store {
  stats: {
    total_tasks: number;
    pending_verification: number;
    verification_failed: number;
    verification_completed: number;
    overdue_count: number;
    missing_materials_count: number;
  } | null;
  queue: any[];
  preopSummaries: any[];
  surgerySummaries: any[];
  postopSummaries: any[];
  loading: boolean;
}

export default component$(() => {
  const nav = useNavigate();
  const user = api.auth.getCurrentUser();
  const store = useStore<Store>({
    stats: null,
    queue: [],
    preopSummaries: [],
    surgerySummaries: [],
    postopSummaries: [],
    loading: true,
  });

  useClientEffect$(async () => {
    if (!api.auth.getToken()) {
      nav('/login');
      return;
    }

    try {
      const [statsRes, queueRes, preopRes, surgeryRes, postopRes] = await Promise.all([
        api.stats.summary(),
        api.tasks.queue(),
        api.summaries.preoperative(),
        api.summaries.surgery(),
        api.summaries.postoperative(),
      ]);

      if (statsRes.code === 0 && statsRes.data) {
        store.stats = statsRes.data;
      }
      if (queueRes.code === 0 && queueRes.data) {
        store.queue = queueRes.data;
      }
      if (preopRes.code === 0 && preopRes.data) {
        store.preopSummaries = preopRes.data;
      }
      if (surgeryRes.code === 0 && surgeryRes.data) {
        store.surgerySummaries = surgeryRes.data;
      }
      if (postopRes.code === 0 && postopRes.data) {
        store.postopSummaries = postopRes.data;
      }
    } catch (e) {
      console.error('Failed to load data:', e);
    } finally {
      store.loading = false;
    }
  });

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getRowClass = (task: any) => {
    if (task.is_overdue) return 'row-overdue';
    if (task.warning_level === 'urgent') return 'row-urgent';
    return '';
  };

  if (!user) {
    return null;
  }

  return (
    <Layout>
      <div>
        <div class="page-title">工作台</div>

        {store.stats && (
          <div class="grid grid-cols-4 gap-4 mb-6">
            <div class="stat-card">
              <div class="stat-value">{store.stats.total_tasks}</div>
              <div class="stat-label">全部随访任务</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color:#f59e0b">{store.stats.pending_verification}</div>
              <div class="stat-label">待核验</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color:#ef4444">{store.stats.verification_failed}</div>
              <div class="stat-label">核验失败</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color:#10b981">{store.stats.verification_completed}</div>
              <div class="stat-label">核验完成</div>
            </div>
          </div>
        )}

        <div class="grid grid-cols-3 gap-4 mb-6">
          <div class="stat-card">
            <div class="flex items-center gap-2">
              <span style="font-size:24px">🔴</span>
              <div>
                <div class="stat-value" style="font-size:20px">{store.stats?.overdue_count || 0}</div>
                <div class="stat-label">逾期单据</div>
              </div>
            </div>
          </div>
          <div class="stat-card">
            <div class="flex items-center gap-2">
              <span style="font-size:24px">📋</span>
              <div>
                <div class="stat-value" style="font-size:20px">{store.stats?.missing_materials_count || 0}</div>
                <div class="stat-label">材料不齐</div>
              </div>
            </div>
          </div>
          <div class="stat-card">
            <div class="flex items-center gap-2">
              <span style="font-size:24px">👤</span>
              <div>
                <div class="stat-value" style="font-size:20px">{roleLabels[user.role]}</div>
                <div class="stat-label">{user.real_name}</div>
              </div>
            </div>
          </div>
        </div>

        <div class="home-layout">
          <div class="card">
            <div class="card-header flex justify-between items-center">
              <h2 class="font-bold" style="font-size:16px">随访任务队列</h2>
              <Link href="/tasks" class="btn btn-outline btn-sm">
                查看全部
              </Link>
            </div>
            <div class="card-body p-0">
              {store.loading ? (
                <div class="p-8 text-center text-gray-500">加载中...</div>
              ) : store.queue.length === 0 ? (
                <div class="p-8 text-center text-gray-500">暂无待处理任务</div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>任务编号</th>
                      <th>患者</th>
                      <th>手术类型</th>
                      <th>状态</th>
                      <th>当前处理人</th>
                      <th>截止时间</th>
                      <th>预警</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.queue.slice(0, 10).map((task) => (
                      <tr key={task.id} class={getRowClass(task)}>
                        <td class="font-medium">{task.task_no}</td>
                        <td>{task.patient_name}</td>
                        <td>{task.surgery_type}</td>
                        <td>
                          <span class={`badge ${subStatusColors[task.sub_status]}`}>
                            {subStatusLabels[task.sub_status]}
                          </span>
                        </td>
                        <td>{task.current_handler_name || '-'}</td>
                        <td>{formatDate(task.deadline_at)}</td>
                        <td>
                          <span class={`badge ${warningLevelColors[task.warning_level]}`}>
                            {task.is_overdue ? '逾期' : task.is_approaching ? '临期' : '正常'}
                          </span>
                        </td>
                        <td>
                          <Link href={`/tasks/${task.id}`} class="btn btn-primary btn-sm">
                            详情
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div class="flex flex-col gap-4">
            <div class="card">
              <div class="card-header">
                <h2 class="font-bold" style="font-size:16px">📋 术前评估</h2>
              </div>
              <div class="card-body p-4">
                {store.preopSummaries.length === 0 ? (
                  <div class="text-center text-gray-500 text-sm">暂无数据</div>
                ) : (
                  store.preopSummaries.map((item) => (
                    <div
                      key={item.id}
                      class="summary-card"
                      onClick$={() => nav(`/preoperative/${item.id}`)}
                    >
                      <div class="summary-card-title">
                        {item.task_no} · {item.patient_name}
                      </div>
                      <div class="summary-card-content truncate">{item.summary}</div>
                      <div class="summary-card-footer">
                        <span class={`badge ${subStatusColors[item.status] || 'bg-gray-100 text-gray-800'}`}>
                          {statusLabels[item.status] || item.status}
                        </span>
                        <span class="text-gray-500">{formatDate(item.date)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h2 class="font-bold" style="font-size:16px">🏥 手术排程</h2>
              </div>
              <div class="card-body p-4">
                {store.surgerySummaries.length === 0 ? (
                  <div class="text-center text-gray-500 text-sm">暂无数据</div>
                ) : (
                  store.surgerySummaries.map((item) => (
                    <div
                      key={item.id}
                      class="summary-card"
                      onClick$={() => nav(`/surgery/${item.id}`)}
                    >
                      <div class="summary-card-title">
                        {item.task_no} · {item.patient_name}
                      </div>
                      <div class="summary-card-content truncate">{item.summary}</div>
                      <div class="summary-card-footer">
                        <span class={`badge ${subStatusColors[item.status] || 'bg-gray-100 text-gray-800'}`}>
                          {statusLabels[item.status] || item.status}
                        </span>
                        <span class="text-gray-500">{formatDate(item.date)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h2 class="font-bold" style="font-size:16px">👁️ 术后随访</h2>
              </div>
              <div class="card-body p-4">
                {store.postopSummaries.length === 0 ? (
                  <div class="text-center text-gray-500 text-sm">暂无数据</div>
                ) : (
                  store.postopSummaries.map((item) => (
                    <div
                      key={item.id}
                      class="summary-card"
                      onClick$={() => nav(`/postoperative/${item.id}`)}
                    >
                      <div class="summary-card-title">
                        {item.task_no} · {item.patient_name}
                      </div>
                      <div class="summary-card-content truncate">{item.summary}</div>
                      <div class="summary-card-footer">
                        <span class={`badge ${subStatusColors[item.status] || 'bg-gray-100 text-gray-800'}`}>
                          {statusLabels[item.status] || item.status}
                        </span>
                        <span class="text-gray-500">{formatDate(item.date)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
});
