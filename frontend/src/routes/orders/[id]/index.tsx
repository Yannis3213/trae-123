import { component$, useSignal, useVisibleTask$, $ } from '@builder.io/qwik';
import { useNavigate, useLocation } from '@builder.io/qwik-city';
import { useAuth } from '../../../stores/auth-store';
import { apiGet, apiPut } from '../../../utils/api';
import { STATUS_LABELS, STATUS_COLORS, type OrderStatus } from '../../../utils/constants';

interface OrderDetail {
  id: string;
  orderNo: string;
  projectName: string;
  hazardDescription: string;
  status: OrderStatus;
  dueDate: string;
  assigneeName: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  evidence: string[];
  correctionNote: string;
  exceptionReason: string;
}

interface OperationLogDTO {
  id: string;
  orderId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  action: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  detail: string;
  exceptionReason: string;
  createdAt: string;
}

interface AuditTrailDTO {
  id: string;
  orderId: string;
  action: string;
  actorRole: string;
  actorName: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  remark: string;
  exceptionReason?: string;
  createdAt: string;
}

const ROLE_BADGE_COLORS: Record<string, string> = {
  clerk: 'bg-blue-100 text-blue-800',
  supervisor: 'bg-amber-100 text-amber-800',
  manager: 'bg-green-100 text-green-800',
};

const ROLE_BADGE_LABELS: Record<string, string> = {
  clerk: '登记员',
  supervisor: '审核主管',
  manager: '复核负责人',
};

const TAB_CONFIG = [
  { key: 'rectification', label: '隐患整改', roles: ['clerk'], fromStatus: ['pending', 'failed'] },
  { key: 'inspection', label: '复查销项', roles: ['supervisor'], fromStatus: ['inspecting'] },
  { key: 'review', label: '复核归档', roles: ['manager'], fromStatus: ['completed'] },
  { key: 'confirmation', label: '业主签认', roles: ['manager'], fromStatus: ['completed'] },
] as const;

type TabKey = (typeof TAB_CONFIG)[number]['key'];

export default component$(() => {
  const loc = useLocation();
  const id = loc.params.id;
  const nav = useNavigate();
  const auth = useAuth();

  const order = useSignal<OrderDetail | null>(null);
  const operationLogs = useSignal<OperationLogDTO[]>([]);
  const auditTrails = useSignal<AuditTrailDTO[]>([]);
  const loading = useSignal(true);
  const error = useSignal('');
  const activeTab = useSignal<TabKey>('rectification');
  const submitting = useSignal(false);
  const submitError = useSignal('');
  const submitSuccess = useSignal('');

  const evidenceInput = useSignal('');
  const correctionNoteInput = useSignal('');
  const exceptionReasonInput = useSignal('');

  const inspectPassed = useSignal<boolean | null>(null);
  const inspectExceptionReason = useSignal('');

  const reviewArchived = useSignal<boolean | null>(null);
  const reviewEvidence = useSignal('');
  const reviewExceptionReason = useSignal('');
  const reviewRemark = useSignal('');

  const confirmApproved = useSignal<boolean | null>(null);
  const confirmEvidence = useSignal('');
  const confirmExceptionReason = useSignal('');
  const confirmRemark = useSignal('');

  const loadOrder = $(async () => {
    try {
      const res = await apiGet<OrderDetail>(`/orders/${id}`, auth.token);
      order.value = res.data;
      evidenceInput.value = res.data.evidence?.join(', ') || '';
      correctionNoteInput.value = res.data.correctionNote || '';
      exceptionReasonInput.value = res.data.exceptionReason || '';
      reviewEvidence.value = res.data.evidence?.join(', ') || '';
      confirmEvidence.value = res.data.evidence?.join(', ') || '';
    } catch (e: any) {
      error.value = e.message || '加载工单失败';
    }
  });

  const loadLogs = $(async () => {
    try {
      const res = await apiGet<{ operationLogs: OperationLogDTO[]; auditTrails: AuditTrailDTO[] }>(`/orders/${id}/logs`, auth.token);
      operationLogs.value = res.data.operationLogs || [];
      auditTrails.value = res.data.auditTrails || [];
    } catch (_e) {}
  });

  const loadData = $(async () => {
    loading.value = true;
    error.value = '';
    await Promise.all([loadOrder(), loadLogs()]);
    loading.value = false;
  });

  useVisibleTask$(() => {
    loadData();
  });

  useVisibleTask$(() => {
    const role = auth.role;
    const status = order.value?.status;
    if (role === 'clerk') {
      activeTab.value = 'rectification';
    } else if (role === 'supervisor') {
      activeTab.value = 'inspection';
    } else if (role === 'manager' && status === 'completed') {
      activeTab.value = 'review';
    } else if (role === 'manager') {
      activeTab.value = 'confirmation';
    }
  });

  const handleSubmitRectification = $(async () => {
    if (!order.value) return;
    submitting.value = true;
    submitError.value = '';
    submitSuccess.value = '';
    try {
      const evidence = evidenceInput.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiPut(`/orders/${order.value.id}/correct`, auth.token, {
        evidence,
        correctionNote: correctionNoteInput.value,
        exceptionReason: exceptionReasonInput.value,
        version: order.value.version,
      });
      submitSuccess.value = '整改提交成功';
      await loadData();
    } catch (e: any) {
      submitError.value = e.message || '提交失败';
    } finally {
      submitting.value = false;
    }
  });

  const handleSubmitInspection = $(async () => {
    if (!order.value || inspectPassed.value === null) return;
    submitting.value = true;
    submitError.value = '';
    submitSuccess.value = '';
    try {
      await apiPut(`/orders/${order.value.id}/inspect`, auth.token, {
        passed: inspectPassed.value,
        exceptionReason: inspectExceptionReason.value,
        version: order.value.version,
      });
      submitSuccess.value = '复查提交成功';
      await loadData();
    } catch (e: any) {
      submitError.value = e.message || '提交失败';
    } finally {
      submitting.value = false;
    }
  });

  const handleSubmitReview = $(async () => {
    if (!order.value || reviewArchived.value === null) return;
    submitting.value = true;
    submitError.value = '';
    submitSuccess.value = '';
    try {
      const evidence = reviewEvidence.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiPut(`/orders/${order.value.id}/review`, auth.token, {
        archived: reviewArchived.value,
        remark: reviewRemark.value,
        evidence,
        exceptionReason: reviewExceptionReason.value,
        version: order.value.version,
      });
      submitSuccess.value = reviewArchived.value ? '复核归档成功' : '已退回核验中';
      await loadData();
    } catch (e: any) {
      submitError.value = e.message || '提交失败';
    } finally {
      submitting.value = false;
    }
  });

  const handleSubmitConfirmation = $(async () => {
    if (!order.value || confirmApproved.value === null) return;
    submitting.value = true;
    submitError.value = '';
    submitSuccess.value = '';
    try {
      const evidence = confirmEvidence.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiPut(`/orders/${order.value.id}/confirm`, auth.token, {
        confirmed: confirmApproved.value,
        remark: confirmRemark.value,
        evidence,
        exceptionReason: confirmExceptionReason.value,
        version: order.value.version,
      });
      submitSuccess.value = confirmApproved.value ? '业主签认成功' : '业主已退回';
      await loadData();
    } catch (e: any) {
      submitError.value = e.message || '提交失败';
    } finally {
      submitting.value = false;
    }
  });

  const formatTime = (ts: string) => {
    if (!ts) return '-';
    const d = new Date(ts);
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const allowedTabs = TAB_CONFIG.filter((t) => auth.role && (t.roles as readonly string[]).includes(auth.role));

  if (loading.value) {
    return (
      <div class="flex items-center justify-center min-h-[60vh]">
        <div class="flex flex-col items-center gap-3">
          <div class="w-10 h-10 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
          <p class="text-slate-500 text-sm">加载中...</p>
        </div>
      </div>
    );
  }

  if (error.value) {
    return (
      <div class="flex items-center justify-center min-h-[60vh]">
        <div class="bg-red-50 border border-red-200 rounded-xl p-8 max-w-md text-center">
          <p class="text-red-600 text-lg font-medium mb-2">加载失败</p>
          <p class="text-red-500 text-sm mb-4">{error.value}</p>
          <button
            onClick$={loadData}
            class="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition-colors"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }

  if (!order.value) return null;

  return (
    <div class="p-6 max-w-5xl mx-auto space-y-6">
      <div class="flex items-center gap-4">
        <button
          onClick$={() => nav('/orders')}
          class="flex items-center gap-1.5 text-slate-500 hover:text-slate-800 transition-colors text-sm"
        >
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
          </svg>
          返回列表
        </button>
        <div class="flex-1" />
        <span class={`px-3 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[order.value.status]}`}>
          {STATUS_LABELS[order.value.status]}
        </span>
      </div>

      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-6 py-4 border-b border-slate-200 flex items-center gap-3">
          <h1 class="text-xl font-bold text-slate-800">{order.value.orderNo}</h1>
        </div>
        <div class="p-6">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
            <div>
              <p class="text-xs text-slate-500 mb-1">项目名称</p>
              <p class="text-sm font-medium text-slate-800">{order.value.projectName}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500 mb-1">隐患描述</p>
              <p class="text-sm font-medium text-slate-800">{order.value.hazardDescription}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500 mb-1">整改期限</p>
              <p class="text-sm font-medium text-slate-800">{order.value.dueDate ? formatTime(order.value.dueDate) : '-'}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500 mb-1">整改负责人</p>
              <p class="text-sm font-medium text-slate-800">{order.value.assigneeName || '-'}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500 mb-1">版本号</p>
              <p class="text-sm font-medium font-mono text-slate-800">v{order.value.version}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500 mb-1">创建时间</p>
              <p class="text-sm font-medium text-slate-800">{formatTime(order.value.createdAt)}</p>
            </div>
            <div>
              <p class="text-xs text-slate-500 mb-1">更新时间</p>
              <p class="text-sm font-medium text-slate-800">{formatTime(order.value.updatedAt)}</p>
            </div>
            {order.value.evidence && order.value.evidence.length > 0 && (
              <div>
                <p class="text-xs text-slate-500 mb-1">现有证据</p>
                <p class="text-sm font-medium text-slate-800">{order.value.evidence.join(', ')}</p>
              </div>
            )}
            {order.value.exceptionReason && (
              <div>
                <p class="text-xs text-slate-500 mb-1">异常原因</p>
                <p class="text-sm font-medium text-red-600">{order.value.exceptionReason}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {allowedTabs.length > 0 && (
        <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div class="flex border-b border-slate-200">
            {allowedTabs.map((tab) => (
              <button
                key={tab.key}
                onClick$={() => {
                  activeTab.value = tab.key;
                  submitError.value = '';
                  submitSuccess.value = '';
                }}
                class={`px-6 py-3 text-sm font-medium transition-colors relative ${
                  activeTab.value === tab.key
                    ? 'text-amber-600'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
                {activeTab.value === tab.key && (
                  <div class="absolute bottom-0 left-0 right-0 h-0.5 bg-amber-600" />
                )}
              </button>
            ))}
          </div>

          <div class="p-6">
            {submitSuccess.value && (
              <div class="mb-4 px-4 py-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
                {submitSuccess.value}
              </div>
            )}
            {submitError.value && (
              <div class="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                {submitError.value}
              </div>
            )}

            {activeTab.value === 'rectification' && (
              <div class="space-y-5">
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-1.5">
                    整改证据 <span class="text-slate-400 font-normal text-xs">(逗号分隔)</span>
                  </label>
                  <input
                    type="text"
                    value={evidenceInput.value}
                    onInput$={(e) => (evidenceInput.value = (e.target as HTMLInputElement).value)}
                    placeholder="证据1, 证据2, 证据3"
                    class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-1.5">整改说明</label>
                  <textarea
                    value={correctionNoteInput.value}
                    onInput$={(e) => (correctionNoteInput.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入整改说明..."
                    rows={3}
                    class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-y"
                  />
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-1.5">异常原因</label>
                  <textarea
                    value={exceptionReasonInput.value}
                    onInput$={(e) => (exceptionReasonInput.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder="如有异常请输入原因..."
                    rows={2}
                    class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-y"
                  />
                </div>
                <div class="pt-2">
                  <button
                    onClick$={handleSubmitRectification}
                    disabled={submitting.value}
                    class="px-6 py-2.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting.value ? '提交中...' : '提交整改'}
                  </button>
                </div>
              </div>
            )}

            {activeTab.value === 'inspection' && (
              <div class="space-y-5">
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-2">复查结果</label>
                  <div class="flex gap-3">
                    <button
                      onClick$={() => (inspectPassed.value = true)}
                      class={`flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                        inspectPassed.value === true
                          ? 'bg-green-50 border-green-400 text-green-700 ring-2 ring-green-200'
                          : 'border-slate-300 text-slate-500 hover:border-green-300'
                      }`}
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                      合格
                    </button>
                    <button
                      onClick$={() => (inspectPassed.value = false)}
                      class={`flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                        inspectPassed.value === false
                          ? 'bg-red-50 border-red-400 text-red-700 ring-2 ring-red-200'
                          : 'border-slate-300 text-slate-500 hover:border-red-300'
                      }`}
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      不合格
                    </button>
                  </div>
                </div>
                {inspectPassed.value === false && (
                  <div>
                    <label class="block text-sm font-medium text-slate-800 mb-1.5">异常原因</label>
                    <textarea
                      value={inspectExceptionReason.value}
                      onInput$={(e) => (inspectExceptionReason.value = (e.target as HTMLTextAreaElement).value)}
                      placeholder="请输入不合格原因..."
                      rows={3}
                      class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-y"
                    />
                  </div>
                )}
                <div class="pt-2">
                  <button
                    onClick$={handleSubmitInspection}
                    disabled={submitting.value || inspectPassed.value === null}
                    class="px-6 py-2.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting.value ? '提交中...' : '提交复查'}
                  </button>
                </div>
              </div>
            )}

            {activeTab.value === 'review' && (
              <div class="space-y-5">
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-2">复核结果</label>
                  <div class="flex gap-3">
                    <button
                      onClick$={() => (reviewArchived.value = true)}
                      class={`flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                        reviewArchived.value === true
                          ? 'bg-green-50 border-green-400 text-green-700 ring-2 ring-green-200'
                          : 'border-slate-300 text-slate-500 hover:border-green-300'
                      }`}
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                      归档
                    </button>
                    <button
                      onClick$={() => (reviewArchived.value = false)}
                      class={`flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                        reviewArchived.value === false
                          ? 'bg-red-50 border-red-400 text-red-700 ring-2 ring-red-200'
                          : 'border-slate-300 text-slate-500 hover:border-red-300'
                      }`}
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      退回
                    </button>
                  </div>
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-1.5">
                    证据 <span class="text-slate-400 font-normal text-xs">(逗号分隔，可追加)</span>
                  </label>
                  <input
                    type="text"
                    value={reviewEvidence.value}
                    onInput$={(e) => (reviewEvidence.value = (e.target as HTMLInputElement).value)}
                    placeholder="证据1, 证据2, 证据3"
                    class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                  />
                </div>
                {reviewArchived.value === false && (
                  <div>
                    <label class="block text-sm font-medium text-slate-800 mb-1.5">
                      异常原因 <span class="text-red-500">*</span>
                    </label>
                    <textarea
                      value={reviewExceptionReason.value}
                      onInput$={(e) => (reviewExceptionReason.value = (e.target as HTMLTextAreaElement).value)}
                      placeholder="请输入退回原因..."
                      rows={3}
                      class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-y"
                    />
                  </div>
                )}
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-1.5">备注</label>
                  <textarea
                    value={reviewRemark.value}
                    onInput$={(e) => (reviewRemark.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入备注说明..."
                    rows={2}
                    class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-y"
                  />
                </div>
                <div class="pt-2">
                  <button
                    onClick$={handleSubmitReview}
                    disabled={submitting.value || reviewArchived.value === null || (reviewArchived.value === false && !reviewExceptionReason.value.trim())}
                    class="px-6 py-2.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting.value ? '提交中...' : '提交复核'}
                  </button>
                </div>
              </div>
            )}

            {activeTab.value === 'confirmation' && (
              <div class="space-y-5">
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-2">签认结果</label>
                  <div class="flex gap-3">
                    <button
                      onClick$={() => (confirmApproved.value = true)}
                      class={`flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                        confirmApproved.value === true
                          ? 'bg-green-50 border-green-400 text-green-700 ring-2 ring-green-200'
                          : 'border-slate-300 text-slate-500 hover:border-green-300'
                      }`}
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                      签认通过
                    </button>
                    <button
                      onClick$={() => (confirmApproved.value = false)}
                      class={`flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                        confirmApproved.value === false
                          ? 'bg-red-50 border-red-400 text-red-700 ring-2 ring-red-200'
                          : 'border-slate-300 text-slate-500 hover:border-red-300'
                      }`}
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      驳回
                    </button>
                  </div>
                </div>
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-1.5">
                    证据 <span class="text-slate-400 font-normal text-xs">(逗号分隔，可追加)</span>
                  </label>
                  <input
                    type="text"
                    value={confirmEvidence.value}
                    onInput$={(e) => (confirmEvidence.value = (e.target as HTMLInputElement).value)}
                    placeholder="证据1, 证据2, 证据3"
                    class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                  />
                </div>
                {confirmApproved.value === false && (
                  <div>
                    <label class="block text-sm font-medium text-slate-800 mb-1.5">
                      异常原因 <span class="text-red-500">*</span>
                    </label>
                    <textarea
                      value={confirmExceptionReason.value}
                      onInput$={(e) => (confirmExceptionReason.value = (e.target as HTMLTextAreaElement).value)}
                      placeholder="请输入驳回原因..."
                      rows={3}
                      class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-y"
                    />
                  </div>
                )}
                <div>
                  <label class="block text-sm font-medium text-slate-800 mb-1.5">备注</label>
                  <textarea
                    value={confirmRemark.value}
                    onInput$={(e) => (confirmRemark.value = (e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入备注说明..."
                    rows={3}
                    class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-y"
                  />
                </div>
                <div class="pt-2">
                  <button
                    onClick$={handleSubmitConfirmation}
                    disabled={submitting.value || confirmApproved.value === null || (confirmApproved.value === false && !confirmExceptionReason.value.trim())}
                    class="px-6 py-2.5 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting.value ? '提交中...' : '提交签认'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-6 py-4 border-b border-slate-200">
          <h2 class="text-base font-semibold text-slate-800">操作日志</h2>
        </div>
        <div class="p-6">
          {operationLogs.value.length === 0 ? (
            <p class="text-sm text-slate-500 text-center py-6">暂无操作记录</p>
          ) : (
            <div class="relative pl-6">
              <div class="absolute left-[7px] top-2 bottom-2 w-px bg-slate-200" />
              {operationLogs.value.map((log) => (
                <div key={log.id} class="relative pb-6 last:pb-0">
                  <div class="absolute left-[-20px] top-1 w-3.5 h-3.5 rounded-full border-2 border-amber-600 bg-white" />
                  <div class="space-y-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="text-xs text-slate-500">{formatTime(log.createdAt)}</span>
                      <span class="text-sm font-medium text-slate-800">{log.operatorName}</span>
                      <span class={`px-2 py-0.5 rounded-full text-xs font-medium ${ROLE_BADGE_COLORS[log.operatorRole] || 'bg-gray-100 text-gray-600'}`}>
                        {ROLE_BADGE_LABELS[log.operatorRole] || log.operatorRole}
                      </span>
                      <span class="text-sm text-slate-800">{log.action}</span>
                    </div>
                    <div class="flex items-center gap-2 text-xs">
                      <span class={`px-2 py-0.5 rounded ${STATUS_COLORS[log.fromStatus]}`}>{STATUS_LABELS[log.fromStatus]}</span>
                      <svg class="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                      </svg>
                      <span class={`px-2 py-0.5 rounded ${STATUS_COLORS[log.toStatus]}`}>{STATUS_LABELS[log.toStatus]}</span>
                    </div>
                    {log.detail && (
                      <p class="text-sm text-slate-500">{log.detail}</p>
                    )}
                    {log.exceptionReason && (
                      <p class="text-sm text-red-600">
                        异常原因: {log.exceptionReason}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div class="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div class="px-6 py-4 border-b border-slate-200">
          <h2 class="text-base font-semibold text-slate-800">审计追踪</h2>
        </div>
        <div class="p-6">
          {auditTrails.value.length === 0 ? (
            <p class="text-sm text-slate-500 text-center py-6">暂无审计记录</p>
          ) : (
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-slate-200">
                    <th class="text-left py-2 px-3 text-slate-500 font-medium">时间</th>
                    <th class="text-left py-2 px-3 text-slate-500 font-medium">操作人</th>
                    <th class="text-left py-2 px-3 text-slate-500 font-medium">操作</th>
                    <th class="text-left py-2 px-3 text-slate-500 font-medium">状态变更</th>
                    <th class="text-left py-2 px-3 text-slate-500 font-medium">详情</th>
                  </tr>
                </thead>
                <tbody>
                  {auditTrails.value.map((trail) => (
                    <tr key={trail.id} class="border-b border-slate-200 last:border-0">
                      <td class="py-2 px-3 whitespace-nowrap text-slate-500">{formatTime(trail.createdAt)}</td>
                      <td class="py-2 px-3">
                        <div class="flex items-center gap-2">
                          <span class="text-slate-800">{trail.actorName}</span>
                          <span class={`px-1.5 py-0.5 rounded-full text-xs ${ROLE_BADGE_COLORS[trail.actorRole] || 'bg-gray-100 text-gray-600'}`}>
                            {ROLE_BADGE_LABELS[trail.actorRole] || trail.actorRole}
                          </span>
                        </div>
                      </td>
                      <td class="py-2 px-3 text-slate-800">{trail.action}</td>
                      <td class="py-2 px-3">
                        <div class="flex items-center gap-1.5">
                          <span class={`px-1.5 py-0.5 rounded text-xs ${STATUS_COLORS[trail.fromStatus]}`}>{STATUS_LABELS[trail.fromStatus]}</span>
                          <span class="text-slate-400">→</span>
                          <span class={`px-1.5 py-0.5 rounded text-xs ${STATUS_COLORS[trail.toStatus]}`}>{STATUS_LABELS[trail.toStatus]}</span>
                        </div>
                      </td>
                      <td class="py-2 px-3 text-slate-500 max-w-xs truncate">{trail.remark || '-'}{trail.exceptionReason ? <span class="block text-xs text-red-500">异常: {trail.exceptionReason}</span> : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
