import { component$, useClientEffect$, useStore } from '@builder.io/qwik';
import { Link, useNavigate } from '@builder.io/qwik-city';
import {
  api,
  statusLabels,
  subStatusLabels,
  subStatusColors,
  warningLevelColors,
  evidenceLabels,
} from '~/lib/api';
import { Layout } from '~/components/Layout';

interface Store {
  tasks: any[];
  loading: boolean;
  statusFilter: string;
  keyword: string;
  showCreateModal: boolean;
  createForm: {
    patient_name: string;
    patient_id_card: string;
    phone: string;
    surgery_type: string;
    surgery_date: string;
    deadline_at: string;
    evidence_json: Record<string, boolean>;
  };
}

export default component$(() => {
  const nav = useNavigate();
  const user = api.auth.getCurrentUser();
  const store = useStore<Store>({
    tasks: [],
    loading: true,
    statusFilter: '',
    keyword: '',
    showCreateModal: false,
    createForm: {
      patient_name: '',
      patient_id_card: '',
      phone: '',
      surgery_type: '',
      surgery_date: '',
      deadline_at: '',
      evidence_json: {
        patient_id_card: false,
        informed_consent: false,
        medical_history: false,
        optometry_report: false,
      },
    },
  });

  const loadTasks = async () => {
    store.loading = true;
    try {
      const res = await api.tasks.list(store.statusFilter || undefined, store.keyword || undefined);
      if (res.code === 0 && res.data) {
        store.tasks = res.data;
      }
    } catch (e) {
      console.error('Failed to load tasks:', e);
    } finally {
      store.loading = false;
    }
  };

  useClientEffect$(() => {
    if (!api.auth.getToken()) {
      nav('/login');
      return;
    }
    loadTasks();
  });

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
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

  const canCreate = user?.role === 'optometrist' || user?.role === 'operations_manager';

  const handleCreate = async () => {
    const form = store.createForm;
    if (!form.patient_name || !form.patient_id_card || !form.phone || !form.surgery_type || !form.deadline_at) {
      alert('请填写完整信息');
      return;
    }

    try {
      const res = await api.tasks.create({
        patient_name: form.patient_name,
        patient_id_card: form.patient_id_card,
        phone: form.phone,
        surgery_type: form.surgery_type,
        surgery_date: form.surgery_date || undefined,
        deadline_at: new Date(form.deadline_at).toISOString(),
        evidence_json: form.evidence_json,
      });

      if (res.code === 0) {
        store.showCreateModal = false;
        store.createForm = {
          patient_name: '',
          patient_id_card: '',
          phone: '',
          surgery_type: '',
          surgery_date: '',
          deadline_at: '',
          evidence_json: {
            patient_id_card: false,
            informed_consent: false,
            medical_history: false,
            optometry_report: false,
          },
        };
        loadTasks();
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('创建失败，请重试');
    }
  };

  const handleQuickAction = async (task: any, action: string) => {
    const reason = action === 'reject' ? prompt('请输入退回原因：') : undefined;
    if (action === 'reject' && !reason) return;

    const remark = action === 'process' || action === 'verify' ? prompt('请输入备注（可选）：') || undefined : undefined;

    try {
      let res;
      if (action === 'process') {
        res = await api.tasks.process(task.id, { version: task.version, remark });
      } else if (action === 'verify') {
        res = await api.tasks.verify(task.id, { version: task.version, remark });
      } else if (action === 'reject') {
        res = await api.tasks.reject(task.id, { version: task.version, reason: reason! });
      } else {
        return;
      }

      if (res.code === 0) {
        loadTasks();
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('操作失败，请重试');
    }
  };

  const canProcess = user?.role === 'ophthalmologist';
  const canVerify = user?.role === 'operations_manager';
  const canReject = user?.role === 'ophthalmologist';

  if (!user) {
    return null;
  }

  return (
    <Layout>
      <div>
        <div class="flex justify-between items-center mb-6">
          <h1 class="page-title" style="margin:0">随访任务列表</h1>
          {canCreate && (
            <button class="btn btn-primary" onClick$={() => (store.showCreateModal = true)}>
              + 新建随访任务
            </button>
          )}
        </div>

        <div class="card mb-4">
          <div class="card-body flex gap-4 items-center">
            <div style="width:200px">
              <select
                value={store.statusFilter}
                onChange$={(e) => {
                  store.statusFilter = (e.target as HTMLSelectElement).value;
                  loadTasks();
                }}
              >
                <option value="">全部状态</option>
                {Object.entries(statusLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div style="flex:1">
              <input
                type="text"
                placeholder="搜索患者姓名、任务编号、电话..."
                value={store.keyword}
                onInput$={(e) => (store.keyword = (e.target as HTMLInputElement).value)}
                onKeyUp$={(e) => {
                  if (e.key === 'Enter') {
                    loadTasks();
                  }
                }}
              />
            </div>
            <button class="btn btn-outline" onClick$={loadTasks}>
              搜索
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-body p-0">
            {store.loading ? (
              <div class="p-8 text-center text-gray-500">加载中...</div>
            ) : store.tasks.length === 0 ? (
              <div class="p-8 text-center text-gray-500">暂无数据</div>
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
                    <th>异常</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {store.tasks.map((task) => (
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
                          {task.is_overdue ? '🔴 逾期' : task.is_approaching ? '🟡 临期' : '🟢 正常'}
                        </span>
                      </td>
                      <td>
                        {task.missing_evidence.length > 0 && (
                          <div class="text-red-600 text-sm">
                            缺：{task.missing_evidence.map((e: string) => evidenceLabels[e] || e).join('、')}
                          </div>
                        )}
                        {task.sub_status === 'returned_for_correction' && (
                          <div class="text-yellow-600 text-sm">退回补正</div>
                        )}
                        {task.sub_status === 'status_conflict' && (
                          <div class="text-purple-600 text-sm">状态冲突</div>
                        )}
                      </td>
                      <td>
                        <div class="flex gap-2">
                          <Link href={`/tasks/${task.id}`} class="btn btn-outline btn-sm">
                            详情
                          </Link>
                          {canProcess && task.status === 'pending_verification' && task.sub_status !== 'overdue' && task.sub_status !== 'status_conflict' && (
                            <button class="btn btn-success btn-sm" onClick$={() => handleQuickAction(task, 'process')}>
                              办理
                            </button>
                          )}
                          {canVerify && task.status === 'pending_verification' && task.sub_status === 'normal' && task.current_handler_name && (
                            <button class="btn btn-primary btn-sm" onClick$={() => handleQuickAction(task, 'verify')}>
                              复核
                            </button>
                          )}
                          {canReject && task.status === 'pending_verification' && task.sub_status !== 'overdue' && (
                            <button class="btn btn-warning btn-sm" onClick$={() => handleQuickAction(task, 'reject')}>
                              退回
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {store.showCreateModal && (
        <div class="modal-overlay" onClick$={() => (store.showCreateModal = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">新建随访任务</h3>
              <button class="modal-close" onClick$={() => (store.showCreateModal = false)}>
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label>患者姓名 *</label>
                <input
                  type="text"
                  value={store.createForm.patient_name}
                  onInput$={(e) => (store.createForm.patient_name = (e.target as HTMLInputElement).value)}
                  placeholder="请输入患者姓名"
                />
              </div>
              <div class="form-group">
                <label>身份证号 *</label>
                <input
                  type="text"
                  value={store.createForm.patient_id_card}
                  onInput$={(e) => (store.createForm.patient_id_card = (e.target as HTMLInputElement).value)}
                  placeholder="请输入身份证号"
                />
              </div>
              <div class="form-group">
                <label>联系电话 *</label>
                <input
                  type="text"
                  value={store.createForm.phone}
                  onInput$={(e) => (store.createForm.phone = (e.target as HTMLInputElement).value)}
                  placeholder="请输入联系电话"
                />
              </div>
              <div class="form-group">
                <label>手术类型 *</label>
                <select
                  value={store.createForm.surgery_type}
                  onChange$={(e) => (store.createForm.surgery_type = (e.target as HTMLSelectElement).value)}
                >
                  <option value="">请选择手术类型</option>
                  <option value="白内障超声乳化术">白内障超声乳化术</option>
                  <option value="LASIK准分子激光手术">LASIK准分子激光手术</option>
                  <option value="青光眼手术">青光眼手术</option>
                  <option value="ICL晶体植入术">ICL晶体植入术</option>
                  <option value="视网膜脱离修复术">视网膜脱离修复术</option>
                  <option value="斜视矫正术">斜视矫正术</option>
                  <option value="玻璃体切割术">玻璃体切割术</option>
                </select>
              </div>
              <div class="form-group">
                <label>手术日期</label>
                <input
                  type="date"
                  value={store.createForm.surgery_date}
                  onInput$={(e) => (store.createForm.surgery_date = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label>截止时间 *</label>
                <input
                  type="datetime-local"
                  value={store.createForm.deadline_at}
                  onInput$={(e) => (store.createForm.deadline_at = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label>材料清单</label>
                <div class="flex flex-col gap-2">
                  {Object.entries(store.createForm.evidence_json).map(([key, value]) => (
                    <label key={key} class="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={value}
                        onChange$={(e) => {
                          store.createForm.evidence_json[key] = (e.target as HTMLInputElement).checked;
                        }}
                      />
                      {evidenceLabels[key] || key}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-outline" onClick$={() => (store.showCreateModal = false)}>
                取消
              </button>
              <button class="btn btn-primary" onClick$={handleCreate}>
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
});
