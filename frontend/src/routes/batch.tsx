import { component$, useVisibleTask$, useStore } from '@builder.io/qwik';
import { Link, useNavigate } from '@builder.io/qwik-city';
import {
  api,
  subStatusLabels,
  subStatusColors,
  warningLevelColors,
  evidenceLabels,
  anomalyTypeLabels,
} from '~/lib/api';
import { Layout } from '~/components/Layout';

interface Store {
  tasks: any[];
  selectedTasks: Array<{ id: string; version: number }>;
  selectAll: boolean;
  loading: boolean;
  processing: boolean;
  result: {
    success_count: number;
    failure_count: number;
    successes: any[];
    failures: any[];
    failures_by_type: Record<string, any[]>;
  } | null;
  remark: string;
}

export default component$(() => {
  const nav = useNavigate();
  const user = api.auth.getCurrentUser();
  const store = useStore<Store>({
    tasks: [],
    selectedTasks: [],
    selectAll: false,
    loading: true,
    processing: false,
    result: null,
    remark: '',
  });

  const canBatchProcess = user?.role === 'operations_manager';

  const loadTasks = async () => {
    store.loading = true;
    store.result = null;
    store.selectedTasks = [];
    store.selectAll = false;
    try {
      const res = await api.tasks.list('pending_verification');
      if (res.code === 0 && res.data) {
        store.tasks = res.data;
      }
    } catch (e) {
      console.error('Failed to load tasks:', e);
    } finally {
      store.loading = false;
    }
  };

  useVisibleTask$(() => {
    if (!api.auth.getToken()) {
      nav('/login');
      return;
    }
    loadTasks();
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

  const getSelectedIds = () => store.selectedTasks.map((t) => t.id);

  const handleSelectAll = () => {
    if (store.selectAll) {
      store.selectedTasks = [];
      store.selectAll = false;
    } else {
      store.selectedTasks = store.tasks
        .filter((t) => canProcessTask(t))
        .map((t) => ({ id: t.id, version: t.version }));
      store.selectAll = store.selectedTasks.length > 0;
    }
  };

  const handleSelect = (task: any) => {
    const index = getSelectedIds().indexOf(task.id);
    if (index > -1) {
      store.selectedTasks.splice(index, 1);
    } else {
      store.selectedTasks.push({ id: task.id, version: task.version });
    }
    store.selectAll = getSelectedIds().length === store.tasks.filter((t) => t.sub_status !== 'overdue').length;
  };

  const isSelected = (taskId: string) => getSelectedIds().includes(taskId);

  const handleBatchProcess = async () => {
    if (store.selectedTasks.length === 0) {
      alert('请先选择要处理的任务');
      return;
    }

    store.processing = true;
    store.result = null;

    try {
      const res = await api.tasks.batchProcess({
        items: store.selectedTasks.map((t) => ({ id: t.id, version: t.version })),
        remark: store.remark || undefined,
      });

      if (res.code === 0 && res.data) {
        store.result = res.data;
        if (store.result.failure_count === 0) {
          alert(`批量处理成功，共处理 ${store.result.success_count} 条任务`);
        } else {
          alert(`批量处理完成：成功 ${store.result.success_count} 条，失败 ${store.result.failure_count} 条`);
        }
        loadTasks();
      } else {
        alert(res.message || '批量处理失败');
      }
    } catch (e) {
      alert('网络错误，请稍后重试');
    } finally {
      store.processing = false;
    }
  };

  const isDisabled = (task: any) => task.sub_status === 'overdue';

  const canProcessTask = (task: any) => task.ophthalmologist_processed && task.sub_status === 'normal';

  const failureGroups = store.result
    ? store.result.failures.reduce((groups: Record<string, any[]>, failure) => {
        const key = failure.cause_type;
        if (!groups[key]) groups[key] = [];
        groups[key].push(failure);
        return groups;
      }, {})
    : {};

  if (!user) {
    return null;
  }

  return (
    <Layout>
      <div>
        <div class="page-title">月底批量处理</div>

        {store.result && store.result.failure_count > 0 && (
          <div class="card mb-4">
            <div class="card-header bg-red-50">
              <h3 class="font-bold text-red-600">
                批量处理结果：成功 {store.result.success_count} 条，失败 {store.result.failure_count} 条
              </h3>
            </div>
            <div class="card-body">
              {Object.entries(failureGroups).map(([reasonType, failures]) => (
                <div key={reasonType} class="mb-4">
                  <div class="font-medium mb-2 text-red-600">
                    {anomalyTypeLabels[reasonType as keyof typeof anomalyTypeLabels] || reasonType}
                    <span class="text-gray-500 font-normal ml-2">({failures.length} 条)</span>
                  </div>
                  <div class="space-y-1">
                    {failures.map((failure: any) => (
                      <div key={failure.id} class="flex items-center gap-2 p-2 bg-red-50 rounded">
                        <Link href={`/tasks/${failure.id}`} class="text-blue-600 hover:underline">
                          {failure.task_no}
                        </Link>
                        <span class="text-gray-500">·</span>
                        <span class="text-gray-600">{failure.patient_name}</span>
                        <span class="text-gray-500">·</span>
                        <span class="text-red-600">{failure.cause_detail}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div class="card mb-4">
          <div class="card-body flex items-center justify-between">
            <div class="flex items-center gap-4">
              <label class="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={store.selectAll}
                  onChange$={handleSelectAll}
                />
                <span class="font-medium">全选（仅医生已处理且状态正常）</span>
              </label>
              <span class="text-gray-500">
                已选择 {store.selectedTasks.length} / {store.tasks.filter((t) => canProcessTask(t)).length} 条可处理
              </span>
            </div>
            <div class="flex items-center gap-4">
              <input
                type="text"
                placeholder="备注（可选）"
                style="width:300px"
                value={store.remark}
                onInput$={(e) => (store.remark = (e.target as HTMLInputElement).value)}
              />
              <button
                class="btn btn-primary"
                onClick$={handleBatchProcess}
                disabled={!canBatchProcess || store.selectedTasks.length === 0 || store.processing}
              >
                {store.processing ? '处理中...' : '批量复核通过'}
              </button>
              <button class="btn btn-outline" onClick$={loadTasks}>
                刷新
              </button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-body p-0">
            {store.loading ? (
              <div class="p-8 text-center text-gray-500">加载中...</div>
            ) : store.tasks.length === 0 ? (
              <div class="p-8 text-center text-gray-500">暂无待核验任务</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th style="width:50px">选择</th>
                    <th>任务编号</th>
                    <th>患者</th>
                    <th>手术类型</th>
                    <th>子状态</th>
                    <th>当前处理人</th>
                    <th>医生已处理</th>
                    <th>截止时间</th>
                    <th>预警</th>
                    <th>异常</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {store.tasks.map((task) => (
                    <tr key={task.id} class={getRowClass(task)}>
                      <td>
                        <input
                          type="checkbox"
                          checked={isSelected(task.id)}
                          disabled={isDisabled(task) || !canProcessTask(task)}
                          onChange$={() => handleSelect(task)}
                        />
                      </td>
                      <td class="font-medium">{task.task_no}</td>
                      <td>{task.patient_name}</td>
                      <td>{task.surgery_type}</td>
                      <td>
                        <span class={`badge ${subStatusColors[task.sub_status]}`}>
                          {subStatusLabels[task.sub_status]}
                        </span>
                      </td>
                      <td>{task.current_handler_name || '-'}</td>
                      <td>
                        {task.ophthalmologist_processed ? (
                          <div>
                            <div class="text-green-600 font-medium">✓ 已处理</div>
                            {task.ophthalmologist_processed_at && (
                              <div class="text-xs text-gray-500">{formatDate(task.ophthalmologist_processed_at)}</div>
                            )}
                          </div>
                        ) : (
                          <span class="text-gray-400">待处理</span>
                        )}
                      </td>
                      <td>{formatDate(task.deadline_at)}</td>
                      <td>
                        <span class={`badge ${warningLevelColors[task.warning_level]}`}>
                          {task.is_overdue ? '🔴 逾期' : task.is_approaching ? '🟡 临期' : '🟢 正常'}
                        </span>
                      </td>
                      <td>
                        {task.is_overdue && (
                          <div class="text-red-600 text-sm">
                            <Link href={`/tasks/${task.id}#anomalies`} class="text-red-600 hover:underline">
                              逾期单据无法批量处理 →
                            </Link>
                          </div>
                        )}
                        {task.missing_evidence.length > 0 && (
                          <div class="text-red-600 text-sm">
                            <Link href={`/tasks/${task.id}#anomalies`} class="text-red-600 hover:underline">
                              缺：{task.missing_evidence.map((e: string) => evidenceLabels[e] || e).join('、')} →
                            </Link>
                          </div>
                        )}
                        {task.sub_status === 'returned_for_correction' && (
                          <div class="text-yellow-600 text-sm">
                            <Link href={`/tasks/${task.id}#anomalies`} class="text-yellow-600 hover:underline">
                              退回补正 →
                            </Link>
                          </div>
                        )}
                        {task.sub_status === 'status_conflict' && (
                          <div class="text-purple-600 text-sm">
                            <Link href={`/tasks/${task.id}#anomalies`} class="text-purple-600 hover:underline">
                              状态冲突 →
                            </Link>
                          </div>
                        )}
                      </td>
                      <td>
                        <Link href={`/tasks/${task.id}`} class="btn btn-outline btn-sm">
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

        <div class="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <div class="font-medium text-yellow-700 mb-2">⚠️ 批量处理说明</div>
          <ul class="text-sm text-yellow-600 space-y-1">
            <li>• <strong>逾期单据</strong>：不能被勾选，无法整批放行，需先手动处理</li>
            <li>• <strong>材料不齐</strong>：批量处理时自动拦截，记录异常原因，停原队列</li>
            <li>• <strong>退回补正</strong>：批量处理时自动拦截，需验光师先补齐材料</li>
            <li>• <strong>状态冲突</strong>：批量处理时自动跳过，版本号不匹配需刷新后重试</li>
            <li>• 所有操作均会记录审计轨迹和异常原因，可在任务详情页查看</li>
          </ul>
        </div>
      </div>
    </Layout>
  );
});
