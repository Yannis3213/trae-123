import { component$, useVisibleTask$, useStore } from '@builder.io/qwik';
import { useLocation, useNavigate } from '@builder.io/qwik-city';
import {
  api,
  statusLabels,
  subStatusLabels,
  subStatusColors,
  warningLevelColors,
  evidenceLabels,
  anomalyTypeLabels,
  roleLabels,
} from '~/lib/api';
import { Layout } from '~/components/Layout';

interface Store {
  task: any;
  attachments: any[];
  logs: any[];
  anomalies: any[];
  missing_evidence: string[];
  attachment_count: number;
  is_overdue: boolean;
  is_approaching: boolean;
  warning_level: string;
  loading: boolean;
  activeTab: string;
  showEvidenceModal: boolean;
  evidenceForm: Record<string, boolean>;
  showProcessModal: boolean;
  processForm: { remark: string };
  showRejectModal: boolean;
  rejectForm: { reason: string };
  showVerifyModal: boolean;
  verifyForm: { remark: string };
}

export default component$(() => {
  const loc = useLocation();
  const nav = useNavigate();
  const taskId = loc.params.id;
  const user = api.auth.getCurrentUser();
  const store = useStore<Store>({
    task: null,
    attachments: [],
    logs: [],
    anomalies: [],
    missing_evidence: [],
    attachment_count: 0,
    is_overdue: false,
    is_approaching: false,
    warning_level: 'normal',
    loading: true,
    activeTab: 'basic',
    showEvidenceModal: false,
    evidenceForm: {},
    showProcessModal: false,
    processForm: { remark: '' },
    showRejectModal: false,
    rejectForm: { reason: '' },
    showVerifyModal: false,
    verifyForm: { remark: '' },
  });

  const loadTask = async () => {
    store.loading = true;
    try {
      const taskRes = await api.tasks.get(taskId);

      if (taskRes.code === 0 && taskRes.data) {
        store.task = taskRes.data.task;
        store.evidenceForm = { ...taskRes.data.task.evidence_json };
        store.attachments = taskRes.data.attachments;
        store.logs = taskRes.data.logs;
        store.anomalies = taskRes.data.anomaly_causes;
        store.missing_evidence = taskRes.data.missing_evidence;
        store.attachment_count = taskRes.data.attachment_count;
        store.is_overdue = taskRes.data.is_overdue;
        store.is_approaching = taskRes.data.is_approaching;
        store.warning_level = taskRes.data.warning_level;
      }
    } catch (e) {
      console.error('Failed to load task:', e);
    } finally {
      store.loading = false;
    }
  };

  useVisibleTask$(() => {
    if (!api.auth.getToken()) {
      nav('/login');
      return;
    }
    loadTask();

    const hash = window.location.hash.replace('#', '');
    if (hash && ['basic', 'attachments', 'logs', 'anomalies'].includes(hash)) {
      store.activeTab = hash;
    }

    const handleHashChange = () => {
      const newHash = window.location.hash.replace('#', '');
      if (newHash && ['basic', 'attachments', 'logs', 'anomalies'].includes(newHash)) {
        store.activeTab = newHash;
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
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

  const canUpdateEvidence = user?.role === 'optometrist';
  const canProcess = user?.role === 'ophthalmologist';
  const canVerify = user?.role === 'operations_manager';
  const canReject = user?.role === 'ophthalmologist';

  const handleUpdateEvidence = async () => {
    if (!store.task) return;

    try {
      const res = await api.tasks.updateEvidence(taskId, {
        version: store.task.version,
        evidence_json: store.evidenceForm,
        remark: '验光师补正材料',
      });

      if (res.code === 0) {
        store.showEvidenceModal = false;
        loadTask();
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('操作失败，请重试');
    }
  };

  const handleProcess = async () => {
    if (!store.task) return;

    try {
      const res = await api.tasks.process(taskId, {
        version: store.task.version,
        remark: store.processForm.remark || undefined,
      });

      if (res.code === 0) {
        store.showProcessModal = false;
        store.processForm = { remark: '' };
        loadTask();
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('操作失败，请重试');
    }
  };

  const handleReject = async () => {
    if (!store.task || !store.rejectForm.reason) return;

    try {
      const res = await api.tasks.reject(taskId, {
        version: store.task.version,
        reason: store.rejectForm.reason,
      });

      if (res.code === 0) {
        store.showRejectModal = false;
        store.rejectForm = { reason: '' };
        loadTask();
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('操作失败，请重试');
    }
  };

  const handleVerify = async () => {
    if (!store.task) return;

    try {
      const res = await api.tasks.verify(taskId, {
        version: store.task.version,
        remark: store.verifyForm.remark || undefined,
      });

      if (res.code === 0) {
        store.showVerifyModal = false;
        store.verifyForm = { remark: '' };
        loadTask();
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('操作失败，请重试');
    }
  };

  const tabs = [
    { key: 'basic', label: '基本信息' },
    { key: 'attachments', label: '材料附件' },
    { key: 'logs', label: '处理轨迹' },
    { key: 'anomalies', label: '异常原因' },
  ];

  if (!user) {
    return null;
  }

  if (store.loading) {
    return (
      <Layout>
        <div class="p-8 text-center text-gray-500">加载中...</div>
      </Layout>
    );
  }

  if (!store.task) {
    return (
      <Layout>
        <div class="p-8 text-center text-gray-500">任务不存在</div>
      </Layout>
    );
  }

  const task = store.task;

  return (
    <Layout>
      <div>
        <div class="flex justify-between items-start mb-6">
          <div>
            <div class="flex items-center gap-3 mb-2">
              <h1 class="page-title" style="margin:0">{task.task_no}</h1>
              <span class={`badge ${subStatusColors[task.sub_status]}`} style="font-size:14px">
                {subStatusLabels[task.sub_status]}
              </span>
              <span class={`badge ${warningLevelColors[store.warning_level]}`} style="font-size:14px">
                {store.is_overdue ? '🔴 逾期' : store.is_approaching ? '🟡 临期' : '🟢 正常'}
              </span>
            </div>
            <div class="text-gray-500">
              {task.patient_name} · {task.surgery_type}
            </div>
          </div>
          <div class="flex gap-2">
            {canUpdateEvidence && task.status !== 'verification_completed' && (
              <button class="btn btn-primary" onClick$={() => (store.showEvidenceModal = true)}>
                补正材料
              </button>
            )}
            {canProcess && task.status === 'pending_verification' && task.sub_status !== 'overdue' && task.sub_status !== 'status_conflict' && (
              <button class="btn btn-success" onClick$={() => (store.showProcessModal = true)}>
                办理
              </button>
            )}
            {canVerify && task.status === 'pending_verification' && task.sub_status === 'normal' && task.ophthalmologist_processed && (
              <button class="btn btn-primary" onClick$={() => (store.showVerifyModal = true)}>
                复核通过
              </button>
            )}
            {canReject && task.status === 'pending_verification' && task.sub_status !== 'overdue' && (
              <button class="btn btn-warning" onClick$={() => (store.showRejectModal = true)}>
                退回补正
              </button>
            )}
          </div>
        </div>

        <div class="card mb-4">
          <div class="card-body p-4 flex items-center gap-6">
            <div class="flex items-center gap-2">
              <span class="text-gray-500">当前状态：</span>
              <span class={`badge ${subStatusColors[task.sub_status]}`}>
                {statusLabels[task.status]} · {subStatusLabels[task.sub_status]}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-gray-500">当前处理人：</span>
              <span class="font-medium">{task.current_handler_name || '待分配'}</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-gray-500">版本号：</span>
              <span class="font-mono text-blue-600">v{task.version}</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-gray-500">截止时间：</span>
              <span class={store.is_overdue ? 'text-red-600 font-medium' : ''}>
                {formatDate(task.deadline_at)}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-gray-500">缺失材料：</span>
              {store.missing_evidence.length > 0 ? (
                <span class="text-red-600">{store.missing_evidence.map((m) => evidenceLabels[m] || m).join('、')}</span>
              ) : (
                <span class="text-green-600">齐全</span>
              )}
            </div>
            <div class="flex items-center gap-2">
              <span class="text-gray-500">附件数：</span>
              <span>{store.attachment_count}</span>
            </div>
            {task.ophthalmologist_processed && task.ophthalmologist_processed_at && (
              <div class="flex items-center gap-2">
                <span class="text-gray-500">医生已处理：</span>
                <span class="text-green-600">✓ {formatDate(task.ophthalmologist_processed_at)}</span>
              </div>
            )}
          </div>
        </div>

        <div class="card">
          <div class="card-header border-b">
            <div class="flex gap-4">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  class={`tab-btn ${store.activeTab === tab.key ? 'active' : ''}`}
                  onClick$={() => (store.activeTab = tab.key)}
                >
                  {tab.label}
                  {tab.key === 'anomalies' && store.anomalies.length > 0 && (
                    <span class="badge ml-1" style="background:#ef4444;color:white;font-size:10px">
                      {store.anomalies.length}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <div class="card-body">
            {store.activeTab === 'basic' && (
              <div class="grid grid-cols-2 gap-6">
                <div>
                  <h3 class="font-bold mb-4 text-gray-700">患者信息</h3>
                  <div class="space-y-3">
                    <div class="flex">
                      <span class="text-gray-500 w-24">患者姓名：</span>
                      <span class="font-medium">{task.patient_name}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-24">身份证号：</span>
                      <span class="font-mono">{task.patient_id_card}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-24">联系电话：</span>
                      <span class="font-mono">{task.phone}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-bold mb-4 text-gray-700">手术信息</h3>
                  <div class="space-y-3">
                    <div class="flex">
                      <span class="text-gray-500 w-24">手术类型：</span>
                      <span>{task.surgery_type}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-24">手术日期：</span>
                      <span>{task.surgery_date ? formatDate(task.surgery_date) : '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-24">主刀医生：</span>
                      <span>{task.surgeon_name || '-'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-bold mb-4 text-gray-700">任务信息</h3>
                  <div class="space-y-3">
                    <div class="flex">
                      <span class="text-gray-500 w-24">创建时间：</span>
                      <span>{formatDate(task.created_at)}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-24">创建人：</span>
                      <span>{task.creator_name}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-24">更新时间：</span>
                      <span>{formatDate(task.updated_at)}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-bold mb-4 text-gray-700">材料清单</h3>
                  <div class="space-y-2">
                    {Object.entries(task.evidence_json || {}).map(([key, value]) => (
                      <div key={key} class="flex items-center gap-2">
                        <span
                          class={`inline-block w-4 h-4 rounded-full ${value ? 'bg-green-500' : 'bg-red-500'}`}
                        />
                        <span>{evidenceLabels[key] || key}</span>
                      </div>
                    ))}
                    {task.missing_evidence && task.missing_evidence.length > 0 && (
                      <div class="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600">
                        <div class="font-medium mb-1">缺少材料：</div>
                        {task.missing_evidence.map((e: string) => (
                          <div key={e} class="text-sm">• {evidenceLabels[e] || e}</div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {store.activeTab === 'attachments' && (
              <div>
                {store.attachments.length === 0 ? (
                  <div class="p-8 text-center text-gray-500">暂无附件</div>
                ) : (
                  <div class="grid grid-cols-3 gap-4">
                    {store.attachments.map((att) => (
                      <div key={att.id} class="p-4 border rounded-lg">
                        <div class="font-medium mb-2">{att.file_name}</div>
                        <div class="text-sm text-gray-500">{att.file_type}</div>
                        <div class="text-xs text-gray-400 mt-1">
                          {att.file_size ? `${(att.file_size / 1024).toFixed(1)}KB` : ''} · {formatDate(att.uploaded_at)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {store.activeTab === 'logs' && (
              <div>
                {store.logs.length === 0 ? (
                  <div class="p-8 text-center text-gray-500">暂无处理轨迹</div>
                ) : (
                  <div class="timeline">
                    {store.logs.map((log, index) => (
                      <div key={log.id} class="timeline-item">
                        <div class="timeline-dot" />
                        <div class="timeline-content">
                          <div class="flex justify-between items-start mb-1">
                            <div class="font-medium">
                              {log.operator_name || '系统'}
                              <span class="text-gray-500 font-normal ml-2">
                                {roleLabels[log.operator_role as keyof typeof roleLabels] || ''}
                              </span>
                            </div>
                            <div class="text-sm text-gray-500">{formatDate(log.created_at)}</div>
                          </div>
                          <div class="text-sm mb-1">
                            <span class={`badge ${subStatusColors[log.new_sub_status] || 'bg-gray-100 text-gray-800'}`} style="font-size:10px">
                              {subStatusLabels[log.new_sub_status as keyof typeof subStatusLabels] || log.new_sub_status}
                            </span>
                            <span class="mx-2">→</span>
                            {log.version && <span>版本 {log.version}</span>}
                          </div>
                          <div class="text-sm text-gray-600">{log.action}</div>
                          {log.remark && (
                            <div class="text-sm text-gray-500 mt-2 bg-gray-50 p-2 rounded">
                              备注：{log.remark}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {store.activeTab === 'anomalies' && (
              <div>
                {store.anomalies.length === 0 ? (
                  <div class="p-8 text-center text-gray-500">暂无异常记录</div>
                ) : (
                  <div class="space-y-4">
                    {store.anomalies.map((anomaly) => (
                      <div key={anomaly.id} class="p-4 border border-red-200 bg-red-50 rounded-lg">
                        <div class="flex justify-between items-start mb-2">
                          <div>
                            <span class="badge" style="background:#ef4444;color:white">
                              {anomalyTypeLabels[anomaly.cause_type as keyof typeof anomalyTypeLabels] || anomaly.cause_type}
                            </span>
                            {anomaly.version && (
                              <span class="ml-2 text-gray-600">版本 {anomaly.version}</span>
                            )}
                          </div>
                          <div class="text-sm text-gray-500">{formatDate(anomaly.reported_at)}</div>
                        </div>
                        <div class="font-medium mb-1">{anomalyTypeLabels[anomaly.cause_type as keyof typeof anomalyTypeLabels] || anomaly.cause_type}</div>
                        <div class="text-sm text-gray-600 mb-2">{anomaly.cause_detail}</div>
                        <div class="text-sm text-gray-500">
                          记录人：{anomaly.reported_by_name || '未知'}
                          {anomaly.processed_by_name && (
                            <span class="ml-4">处理人：{anomaly.processed_by_name}</span>
                          )}
                        </div>
                        {anomaly.resolution && (
                          <div class="mt-2 p-2 bg-white rounded border text-sm text-gray-600">
                            处理结果：{anomaly.resolution}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {store.showEvidenceModal && (
        <div class="modal-overlay" onClick$={() => (store.showEvidenceModal = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">补正材料</h3>
              <button class="modal-close" onClick$={() => (store.showEvidenceModal = false)}>
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label>材料清单</label>
                <div class="flex flex-col gap-2">
                  {Object.entries(store.evidenceForm).map(([key, value]) => (
                    <label key={key} class="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={value}
                        onChange$={(e) => {
                          store.evidenceForm[key] = (e.target as HTMLInputElement).checked;
                        }}
                      />
                      {evidenceLabels[key] || key}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-outline" onClick$={() => (store.showEvidenceModal = false)}>
                取消
              </button>
              <button class="btn btn-primary" onClick$={handleUpdateEvidence}>
                保存
              </button>
            </div>
          </div>
        </div>
      )}

      {store.showProcessModal && (
        <div class="modal-overlay" onClick$={() => (store.showProcessModal = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">眼科医生办理</h3>
              <button class="modal-close" onClick$={() => (store.showProcessModal = false)}>
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label>备注（可选）</label>
                <textarea
                  rows={3}
                  placeholder="请输入办理备注..."
                  value={store.processForm.remark}
                  onInput$={(e) => (store.processForm.remark = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-outline" onClick$={() => (store.showProcessModal = false)}>
                取消
              </button>
              <button class="btn btn-success" onClick$={handleProcess}>
                确认办理
              </button>
            </div>
          </div>
        </div>
      )}

      {store.showVerifyModal && (
        <div class="modal-overlay" onClick$={() => (store.showVerifyModal = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">运营主管复核通过</h3>
              <button class="modal-close" onClick$={() => (store.showVerifyModal = false)}>
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="alert alert-success mb-4">
                复核后任务状态将变更为「核验完成」
              </div>
              <div class="form-group">
                <label>备注（可选）</label>
                <textarea
                  rows={3}
                  placeholder="请输入复核备注..."
                  value={store.verifyForm.remark}
                  onInput$={(e) => (store.verifyForm.remark = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-outline" onClick$={() => (store.showVerifyModal = false)}>
                取消
              </button>
              <button class="btn btn-primary" onClick$={handleVerify}>
                确认复核通过
              </button>
            </div>
          </div>
        </div>
      )}

      {store.showRejectModal && (
        <div class="modal-overlay" onClick$={() => (store.showRejectModal = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">退回补正</h3>
              <button class="modal-close" onClick$={() => (store.showRejectModal = false)}>
                ×
              </button>
            </div>
            <div class="modal-body">
              <div class="alert alert-warning mb-4">
                退回后任务状态将变更为「退回补正」，需验光师重新补齐材料
              </div>
              <div class="form-group">
                <label>退回原因 *</label>
                <textarea
                  rows={3}
                  placeholder="请输入退回原因..."
                  value={store.rejectForm.reason}
                  onInput$={(e) => (store.rejectForm.reason = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-outline" onClick$={() => (store.showRejectModal = false)}>
                取消
              </button>
              <button class="btn btn-warning" onClick$={handleReject} disabled={!store.rejectForm.reason}>
                确认退回
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
});
