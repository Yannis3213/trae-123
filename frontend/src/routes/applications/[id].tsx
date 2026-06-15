import { Component, createSignal, onMount, Show, For } from 'solid-js';
import { A, useParams, useNavigate } from '@solidjs/router';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { StatusBadge } from '../../components/StatusBadge';
import { MODULE_MAP, STATUS_MAP, EXCEPTION_TYPE_MAP, getRoleText, getModuleText } from '../../lib/status';
import type { CreditApplication, Attachment, ProcessingRecord, AuditNote, ExceptionReason } from '../../types';

const EXCEPTION_TYPES_FOR_RETURN = [
  { key: 'MISSING_MATERIAL', label: '材料缺失' },
  { key: 'EVIDENCE_MISSING', label: '证据不足' },
  { key: 'INFORMATION_ERROR', label: '信息有误' },
  { key: 'INCONSISTENT_DATA', label: '数据不一致' },
  { key: 'EXPIRED_DOCUMENT', label: '证件过期' },
  { key: 'OTHER', label: '其他异常' }
];

const ABNORMAL_REASON_TYPES = [
  { key: 'MISSING_MATERIAL', label: '材料缺失' },
  { key: 'OVERTIME', label: '超时未处理' },
  { key: 'EXPIRED', label: '逾期' },
  { key: 'STATUS_CONFLICT', label: '状态冲突' },
  { key: 'EVIDENCE_MISSING', label: '证据缺失' },
  { key: 'DUPLICATE_SUBMIT', label: '重复提交' },
  { key: 'OTHER', label: '其他问题' }
];

const MODULE_OPTIONS = [
  { key: 'account_period', label: '放账期授信' },
  { key: 'limit_review', label: '额度审核' },
  { key: 'effective_confirmation', label: '生效确认' }
];

const EVIDENCE_TYPE_OPTIONS: Record<string, { key: string; label: string }[]> = {
  account_period: [
    { key: 'BUSINESS_LICENSE', label: '营业执照' },
    { key: 'TAX_CERTIFICATE', label: '税务登记证' },
    { key: 'FINANCIAL_REPORT', label: '财务报表' },
    { key: 'OTHER', label: '其他材料' }
  ],
  limit_review: [
    { key: 'CREDIT_REPORT', label: '征信报告' },
    { key: 'RISK_ASSESSMENT', label: '风险评估表' },
    { key: 'APPROVAL_DOC', label: '审批文件' },
    { key: 'OTHER', label: '其他材料' }
  ],
  effective_confirmation: [
    { key: 'CONTRACT', label: '合同文件' },
    { key: 'APPROVAL_FORM', label: '审批单' },
    { key: 'SIGNATURE_PAGE', label: '签字页' },
    { key: 'OTHER', label: '其他材料' }
  ]
};

const ApplicationDetail: Component = () => {
  const params = useParams();
  const navigate = useNavigate();
  const auth = useAuth();

  const [application, setApplication] = createSignal<CreditApplication | null>(null);
  const [attachments, setAttachments] = createSignal<Attachment[]>([]);
  const [records, setRecords] = createSignal<ProcessingRecord[]>([]);
  const [exceptions, setExceptions] = createSignal<ExceptionReason[]>([]);
  const [auditNotes, setAuditNotes] = createSignal<AuditNote[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [activeTab, setActiveTab] = createSignal('account_period');
  const [actionLoading, setActionLoading] = createSignal('');
  const [currentAction, setCurrentAction] = createSignal('');

  const [showUploadModal, setShowUploadModal] = createSignal(false);
  const [uploadModule, setUploadModule] = createSignal('account_period');
  const [uploadEvidenceType, setUploadEvidenceType] = createSignal('BUSINESS_LICENSE');
  const [uploadFileName, setUploadFileName] = createSignal('');
  const [uploadFileUrl, setUploadFileUrl] = createSignal('');
  const [uploadLoading, setUploadLoading] = createSignal(false);

  const [remark, setRemark] = createSignal('');
  const [returnReason, setReturnReason] = createSignal('');
  const [returnExceptionTypes, setReturnExceptionTypes] = createSignal<string[]>(['MISSING_MATERIAL']);

  const [abnormalModuleType, setAbnormalModuleType] = createSignal('account_period');
  const [abnormalReasonType, setAbnormalReasonType] = createSignal('STATUS_CONFLICT');
  const [abnormalDescription, setAbnormalDescription] = createSignal('');

  const [resolveExceptionId, setResolveExceptionId] = createSignal<number | null>(null);
  const [resolveReasonType, setResolveReasonType] = createSignal('');
  const [resolveDescription, setResolveDescription] = createSignal('');
  const [resolveNote, setResolveNote] = createSignal('');
  const [resolveAutoRecheck, setResolveAutoRecheck] = createSignal(true);

  const [rejectReason, setRejectReason] = createSignal('');

  async function loadData() {
    setLoading(true);
    try {
      const result = await api.get<{
        application: CreditApplication;
        attachments: Attachment[];
        records: ProcessingRecord[];
        exceptions: ExceptionReason[];
        auditNotes: AuditNote[];
      }>(`/applications/${params.id}`);

      setApplication(result.application);
      setAttachments(result.attachments);
      setRecords(result.records);
      setExceptions(result.exceptions);
      setAuditNotes(result.auditNotes);

      if (result.application.current_module) {
        setActiveTab(result.application.current_module);
      }
    } catch (e: any) {
      alert(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }

  onMount(() => {
    if (auth.user()) {
      loadData();
    }
  });

  function openUploadModal() {
    setUploadModule(activeTab());
    const firstType = EVIDENCE_TYPE_OPTIONS[activeTab()]?.[0]?.key || 'OTHER';
    setUploadEvidenceType(firstType);
    setUploadFileName('');
    setUploadFileUrl('');
    setShowUploadModal(true);
  }

  async function handleUpload() {
    if (!application() || !uploadFileName().trim()) {
      alert('请填写文件名');
      return;
    }

    setUploadLoading(true);
    try {
      await api.post(`/applications/${params.id}/attachments`, {
        module_type: uploadModule(),
        evidence_type: uploadEvidenceType(),
        file_name: uploadFileName().trim(),
        file_url: uploadFileUrl().trim() || undefined,
        version: application()!.version
      });
      setShowUploadModal(false);
      alert('证据上传成功');
      loadData();
    } catch (e: any) {
      alert(e.message || '上传失败');
    } finally {
      setUploadLoading(false);
    }
  }

  function openActionModal(action: string) {
    setCurrentAction(action);
    setRemark('');
    setReturnReason('');
    setReturnExceptionTypes(['MISSING_MATERIAL']);
    setAbnormalModuleType(application()?.current_module || 'account_period');
    setAbnormalReasonType('STATUS_CONFLICT');
    setAbnormalDescription('');
    setResolveExceptionId(null);
    setResolveReasonType('');
    setResolveDescription('');
    setResolveNote('');
    setResolveAutoRecheck(true);
    setRejectReason('');
  }

  function toggleReturnExceptionType(type: string) {
    setReturnExceptionTypes(types =>
      types.includes(type) ? types.filter(t => t !== type) : [...types, type]
    );
  }

  function openResolveModal(ex: ExceptionReason) {
    setCurrentAction('resolve_exception');
    setResolveExceptionId(ex.id);
    setResolveReasonType(ex.reason_type);
    setResolveDescription(ex.description);
    setResolveNote('');
    setResolveAutoRecheck(true);
  }

  async function confirmAction() {
    if (!application()) return;

    setActionLoading(currentAction());
    try {
      const version = application()!.version;
      let endpoint = '';
      let body: any = { version, remark: remark() };

      switch (currentAction()) {
        case 'submit':
          endpoint = `/applications/${params.id}/submit`;
          break;
        case 'process_account_period':
          endpoint = `/applications/${params.id}/process-account-period`;
          break;
        case 'process_limit_review':
          endpoint = `/applications/${params.id}/process-limit-review`;
          break;
        case 'submit_for_review':
          endpoint = `/applications/${params.id}/submit-for-review`;
          break;
        case 'confirm_effective':
          endpoint = `/applications/${params.id}/confirm-effective`;
          break;
        case 'archive':
          endpoint = `/applications/${params.id}/archive`;
          break;
        case 'return_correction':
          endpoint = `/applications/${params.id}/return-correction`;
          if (!returnReason().trim()) {
            alert('请填写退回补正原因');
            return;
          }
          if (returnExceptionTypes().length === 0) {
            alert('请至少选择一种异常类型');
            return;
          }
          body = { ...body, reason: returnReason().trim(), exception_types: returnExceptionTypes() };
          break;
        case 'mark_abnormal':
          endpoint = `/applications/${params.id}/mark-abnormal`;
          if (!abnormalDescription().trim()) {
            alert('请填写异常原因说明');
            return;
          }
          body = {
            version,
            reason: abnormalDescription().trim(),
            reason_type: abnormalReasonType(),
            module_type: abnormalModuleType(),
            remark: remark()
          };
          break;
        case 'recheck':
          endpoint = `/applications/${params.id}/recheck`;
          const openExIds = exceptions().filter(e => e.status === 'OPEN').map(e => e.id);
          if (openExIds.length > 0) body.exception_ids = openExIds;
          break;
        case 'reject':
          endpoint = `/applications/${params.id}/reject`;
          if (!rejectReason().trim() && !remark().trim()) {
            alert('请填写驳回原因');
            return;
          }
          body = { version, reason: rejectReason().trim() || remark().trim(), remark: remark() };
          break;
        case 'resolve_exception':
          endpoint = `/applications/${params.id}/resolve-exception`;
          if (!resolveExceptionId()) {
            alert('请选择要处理的异常');
            return;
          }
          if (!resolveNote().trim()) {
            alert('请填写处理说明');
            return;
          }
          body = {
            version,
            exception_id: resolveExceptionId(),
            reason_type: resolveReasonType(),
            description: resolveDescription(),
            resolution: resolveNote().trim(),
            auto_recheck: resolveAutoRecheck()
          };
          break;
        default:
          return;
      }

      await api.post(endpoint, body);
      setCurrentAction('');
      loadData();
      alert('操作成功');
    } catch (e: any) {
      alert(e.message || '操作失败');
    } finally {
      setActionLoading('');
    }
  }

  function getAvailableActions(): { key: string; label: string; type: 'primary' | 'danger' | 'default' }[] {
    if (!application()) return [];

    const status = application()!.status;
    const role = auth.user()?.role;
    const actions: { key: string; label: string; type: 'primary' | 'danger' | 'default' }[] = [];

    if (role === 'credit_clerk') {
      if (status === 'DRAFT') {
        actions.push({ key: 'submit', label: '提交申请', type: 'primary' });
      }
      if (status === 'PENDING_CORRECTION') {
        actions.push({ key: 'submit', label: '重新提交', type: 'primary' });
      }
    }

    if (role === 'credit_supervisor') {
      if (status === 'PENDING_CONFIRMATION') {
        actions.push({ key: 'process_account_period', label: '办理账期授信', type: 'primary' });
        actions.push({ key: 'return_correction', label: '退回补正', type: 'danger' });
        actions.push({ key: 'mark_abnormal', label: '标记异常', type: 'danger' });
      }
      if (status === 'ACCOUNT_PERIOD_PROCESSING') {
        actions.push({ key: 'process_limit_review', label: '办理额度审核', type: 'primary' });
        actions.push({ key: 'return_correction', label: '退回补正', type: 'danger' });
        actions.push({ key: 'mark_abnormal', label: '标记异常', type: 'danger' });
      }
      if (status === 'LIMIT_REVIEW_PROCESSING') {
        actions.push({ key: 'submit_for_review', label: '提交复核', type: 'primary' });
        actions.push({ key: 'return_correction', label: '退回补正', type: 'danger' });
        actions.push({ key: 'mark_abnormal', label: '标记异常', type: 'danger' });
      }
    }

    if (role === 'platform_reviewer') {
      if (status === 'PENDING_REVIEW' || status === 'RECHECKED') {
        actions.push({ key: 'confirm_effective', label: '生效确认', type: 'primary' });
        actions.push({ key: 'return_correction', label: '退回补正', type: 'danger' });
        actions.push({ key: 'reject', label: '驳回', type: 'danger' });
      }
      if (status === 'EFFECTIVE_CONFIRMATION') {
        actions.push({ key: 'archive', label: '归档', type: 'primary' });
      }
      if (status === 'ABNORMAL') {
        actions.push({ key: 'recheck', label: '复查异常', type: 'primary' });
      }
    }

    if (role === 'merchant_operations') {
      if (status === 'ABNORMAL') {
        actions.push({ key: 'recheck', label: '复查异常', type: 'primary' });
      }
    }

    return actions;
  }

  const tabs = [
    { key: 'account_period', label: '放账期授信', icon: '📅' },
    { key: 'limit_review', label: '额度审核', icon: '💰' },
    { key: 'effective_confirmation', label: '生效确认', icon: '✅' }
  ];

  const moduleAttachments = () => {
    return attachments().filter(a => a.module_type === activeTab());
  };

  const canUpload = () => {
    if (!application()) return false;
    const role = auth.user()?.role;
    const terminal = ['EFFECTIVE', 'REJECTED'].includes(application()!.status);
    if (terminal) return false;
    if (role === 'platform_investment') return false;
    if (role === 'credit_clerk' && application()!.created_by !== auth.user()?.username) return false;
    return true;
  };

  if (loading()) {
    return (
      <div class="flex items-center justify-center py-20">
        <div class="text-gray-400">加载中...</div>
      </div>
    );
  }

  if (!application()) {
    return (
      <div class="text-center py-20">
        <div class="text-gray-400 mb-4">申请不存在</div>
        <A href="/applications" class="text-blue-600 hover:text-blue-700">返回列表</A>
      </div>
    );
  }

  const app = application()!;
  const actions = getAvailableActions();
  const openExceptions = () => exceptions().filter(e => e.status === 'OPEN');

  const evidenceLabel = (mt: string, et: string) => {
    const opts = EVIDENCE_TYPE_OPTIONS[mt] || [];
    const found = opts.find(o => o.key === et);
    return found ? found.label : et;
  };

  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-4">
          <A href="/applications" class="text-gray-400 hover:text-gray-600">← 返回列表</A>
          <div>
            <h2 class="text-xl font-bold text-gray-900">{app.merchant_name}</h2>
            <p class="text-sm text-gray-500">{app.application_no}</p>
          </div>
          <StatusBadge status={app.status} />
        </div>
        <div class="flex gap-2">
          {actions.map(action => (
            <button
              key={action.key}
              onClick={() => openActionModal(action.key)}
              class={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                action.type === 'primary'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : action.type === 'danger'
                  ? 'bg-red-50 text-red-600 hover:bg-red-100 border border-red-200'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      <div class="grid grid-cols-3 gap-4">
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <h3 class="font-semibold text-gray-900 mb-4">基本信息</h3>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between"><span class="text-gray-500">申请单号</span><span class="font-mono text-gray-900">{app.application_no}</span></div>
            <div class="flex justify-between"><span class="text-gray-500">商家名称</span><span class="text-gray-900 font-medium">{app.merchant_name}</span></div>
            <div class="flex justify-between"><span class="text-gray-500">授信额度</span><span class="text-gray-900">¥{app.credit_limit?.toLocaleString() || '0'}</span></div>
            <div class="flex justify-between"><span class="text-gray-500">账期天数</span><span class="text-gray-900">{app.account_period_days}天</span></div>
            <div class="flex justify-between"><span class="text-gray-500">当前模块</span><span class="text-gray-900">{app.moduleText || '-'}</span></div>
            <div class="flex justify-between"><span class="text-gray-500">当前处理人</span><span class="text-gray-900">{app.current_handler || (app.current_handler_role ? getRoleText(app.current_handler_role) + '角色' : '-')}</span></div>
            <div class="flex justify-between"><span class="text-gray-500">创建人</span><span class="text-gray-900">{app.created_by}</span></div>
            <div class="flex justify-between"><span class="text-gray-500">来源</span><span class="text-gray-900">{app.source === 'ONLINE' ? '线上创建' : '离线导入'}</span></div>
            {app.offline_ledger_no && (
              <div class="flex justify-between"><span class="text-gray-500">离线台账号</span><span class="text-gray-900 font-mono">{app.offline_ledger_no}</span></div>
            )}
            <div class="flex justify-between"><span class="text-gray-500">版本号</span><span class="text-gray-900">v{app.version}</span></div>
            {app.abnormal_reason && (
              <div class="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                <div class="text-xs font-medium text-red-700 mb-1">异常原因</div>
                <p class="text-sm text-red-600">{app.abnormal_reason}</p>
              </div>
            )}
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 p-5 col-span-2">
          <div class="flex items-center justify-between border-b border-gray-200 mb-4">
            <div class="flex">
              {tabs.map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  class={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                    activeTab() === tab.key
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <span>{tab.icon}</span>
                  {tab.label}
                </button>
              ))}
            </div>
            <Show when={canUpload()}>
              <button
                onClick={openUploadModal}
                class="px-3 py-1.5 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
              >
                + 上传证据
              </button>
            </Show>
          </div>

          <div class="space-y-4">
            <div>
              <div class="flex items-center justify-between mb-3">
                <h4 class="text-sm font-medium text-gray-700">证据材料</h4>
                <span class="text-xs text-gray-500">共 {moduleAttachments().length} 份</span>
              </div>
              {moduleAttachments().length === 0 ? (
                <div class="text-center py-6 text-gray-400 text-sm bg-gray-50 rounded-lg">
                  暂无证据材料
                </div>
              ) : (
                <div class="grid grid-cols-2 gap-2">
                  <For each={moduleAttachments()}>
                    {(att: any) => (
                      <div key={att.id} class="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                        <span class="text-2xl">📄</span>
                        <div class="flex-1 min-w-0">
                          <div class="text-sm font-medium text-gray-900 truncate">{att.file_name}</div>
                          <div class="text-xs text-gray-500">
                            <span class="inline-block px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded mr-1">
                              {evidenceLabel(att.module_type, att.evidence_type)}
                            </span>
                            {att.uploaded_by} · {new Date(att.uploaded_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              )}
            </div>

            <div class="grid grid-cols-2 gap-3">
              <For each={EVIDENCE_TYPE_OPTIONS[activeTab()] || []}>
                {(evType) => {
                  const count = moduleAttachments().filter(a => a.evidence_type === evType.key).length;
                  return (
                    <div class={`p-3 rounded-lg border ${count > 0 ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-100'}`}>
                      <div class="flex items-center justify-between">
                        <span class="text-sm font-medium text-gray-700">{evType.label}</span>
                        <span class={`text-xs px-2 py-0.5 rounded-full ${count > 0 ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-500'}`}>
                          {count} 份
                        </span>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>

            <div>
              <h4 class="text-sm font-medium text-gray-700 mb-2">模块状态</h4>
              <div class="p-3 bg-blue-50 rounded-lg text-sm text-blue-700">
                {getModuleText(activeTab())}：当前处于 <span class="font-medium">{app.status_text}</span> 状态
              </div>
            </div>
          </div>
        </div>
      </div>

      <Show when={exceptions().length > 0}>
        <div class="bg-red-50 border border-red-200 rounded-xl p-5">
          <h3 class="font-semibold text-red-800 mb-3 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span>⚠️</span>
              异常记录
              <span class="text-xs font-normal bg-red-100 text-red-600 px-2 py-0.5 rounded-full">
                未解决 {openExceptions().length} / 共 {exceptions().length}
              </span>
            </div>
          </h3>
          <div class="space-y-2">
            <For each={exceptions()}>
              {(ex) => (
                <div key={ex.id} class="bg-white rounded-lg p-3 border border-red-100">
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-sm font-medium text-red-700">
                          {EXCEPTION_TYPE_MAP[ex.reason_type] || ex.reason_type}
                        </span>
                        <span class="text-xs text-red-500">· {getModuleText(ex.module_type)}</span>
                        <span class={`text-xs px-2 py-0.5 rounded-full ${
                          ex.status === 'OPEN' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'
                        }`}>
                          {ex.status === 'OPEN' ? '未解决' : '已解决'}
                        </span>
                      </div>
                      <p class="text-sm text-gray-600 mt-1">{ex.description}</p>
                      {(ex as any).resolution_note && (
                        <p class="text-sm text-green-700 mt-1 bg-green-50 p-2 rounded">
                          处理说明：{(ex as any).resolution_note}
                          {(ex as any).resolved_by && <span class="text-xs text-gray-500 ml-2">— {(ex as any).resolved_by}</span>}
                        </p>
                      )}
                      <p class="text-xs text-gray-400 mt-2">
                        报告人：{ex.reported_by} · {new Date(ex.created_at).toLocaleString()}
                        {ex.resolved_at && <span class="ml-2">· 解决时间：{new Date(ex.resolved_at).toLocaleString()}</span>}
                      </p>
                    </div>
                    <Show when={
                      ex.status === 'OPEN' &&
                      app.status === 'ABNORMAL' &&
                      ['merchant_operations', 'platform_reviewer'].includes(auth.user()?.role || '')
                    }>
                      <button
                        onClick={() => openResolveModal(ex)}
                        class="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 whitespace-nowrap"
                      >
                        处理异常
                      </button>
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>

      <div class="grid grid-cols-2 gap-4">
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <h3 class="font-semibold text-gray-900 mb-4">处理记录</h3>
          <div class="space-y-4">
            {records().length === 0 ? (
              <div class="text-center py-8 text-gray-400 text-sm">暂无处理记录</div>
            ) : (
              <For each={records()}>
                {(record, index) => (
                  <div key={record.id} class="relative pl-6">
                    <Show when={index() < records().length - 1}>
                      <div class="absolute left-2 top-3 bottom-0 w-0.5 bg-gray-200"></div>
                    </Show>
                    <div class="absolute left-0 top-1.5 w-4 h-4 rounded-full bg-blue-500 border-2 border-white"></div>
                    <div class="pb-4">
                      <div class="flex items-center gap-2">
                        <span class="text-sm font-medium text-gray-900">{record.action_text || record.action}</span>
                        {record.to_status && <StatusBadge status={record.to_status} size="sm" />}
                        {record.module_type && (
                          <span class="text-xs px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">
                            {getModuleText(record.module_type)}
                          </span>
                        )}
                      </div>
                      <p class="text-sm text-gray-600 mt-1">{record.remark || '-'}</p>
                      <div class="flex items-center gap-3 mt-1 text-xs text-gray-400">
                        <span>{record.handler}</span>
                        <span>·</span>
                        <span>{getRoleText(record.handler_role)}</span>
                        <span>·</span>
                        <span>{new Date(record.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                )}
              </For>
            )}
          </div>
        </div>

        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <h3 class="font-semibold text-gray-900 mb-4">审计备注</h3>
          <div class="space-y-3">
            {auditNotes().length === 0 ? (
              <div class="text-center py-8 text-gray-400 text-sm">暂无审计备注</div>
            ) : (
              <For each={auditNotes()}>
                {(note) => (
                  <div key={note.id} class="p-3 bg-gray-50 rounded-lg">
                    <div class="flex items-center justify-between">
                      <span class="text-sm font-medium text-gray-700">{note.action}</span>
                      <span class="text-xs text-gray-400">{new Date(note.created_at).toLocaleString()}</span>
                    </div>
                    <p class="text-sm text-gray-600 mt-1">{note.detail || '-'}</p>
                    <div class="text-xs text-gray-400 mt-1">
                      {note.operator} · {getRoleText(note.operator_role)}
                    </div>
                  </div>
                )}
              </For>
            )}
          </div>

          <Show when={app.audit_remark}>
            <div class="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div class="text-sm font-medium text-yellow-800 mb-1">退回补正说明</div>
              <p class="text-sm text-yellow-700">{app.audit_remark}</p>
            </div>
          </Show>
        </div>
      </div>

      <Show when={showUploadModal()}>
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-lg">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-semibold text-gray-900">📤 上传证据材料</h3>
              <button onClick={() => setShowUploadModal(false)} class="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">所属模块 <span class="text-red-500">*</span></label>
                <select
                  value={uploadModule()}
                  onChange={(e) => {
                    setUploadModule(e.target.value);
                    const first = EVIDENCE_TYPE_OPTIONS[e.target.value]?.[0]?.key || 'OTHER';
                    setUploadEvidenceType(first);
                  }}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <For each={MODULE_OPTIONS}>
                    {(opt) => <option value={opt.key}>{opt.label}</option>}
                  </For>
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">证据类型 <span class="text-red-500">*</span></label>
                <select
                  value={uploadEvidenceType()}
                  onChange={(e) => setUploadEvidenceType(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <For each={EVIDENCE_TYPE_OPTIONS[uploadModule()] || []}>
                    {(opt) => <option value={opt.key}>{opt.label}</option>}
                  </For>
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">文件名称 <span class="text-red-500">*</span></label>
                <input
                  type="text"
                  value={uploadFileName()}
                  onInput={(e) => setUploadFileName(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  placeholder="请输入文件名称，例如：营业执照_正本.pdf"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">文件链接（选填）</label>
                <input
                  type="text"
                  value={uploadFileUrl()}
                  onInput={(e) => setUploadFileUrl(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  placeholder="https://... 或 /uploads/...（留空则系统自动生成）"
                />
              </div>
              <div class="p-3 bg-blue-50 text-sm text-blue-700 rounded-lg">
                <div class="font-medium mb-1">ℹ️ 提示</div>
                <ul class="list-disc list-inside text-xs space-y-0.5 text-blue-600">
                  <li>当前版本 v{app.version}，上传会自动做乐观锁校验</li>
                  <li>证据类型决定办理时的材料完整性校验</li>
                  <li>上传后会生成审计记录，永久可追溯</li>
                </ul>
              </div>
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button onClick={() => setShowUploadModal(false)} class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors">
                取消
              </button>
              <button
                onClick={handleUpload}
                disabled={uploadLoading() || !uploadFileName().trim()}
                class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {uploadLoading() ? '上传中...' : '确认上传'}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={currentAction() === 'return_correction'}>
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">🔙 退回补正</h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">异常类型（可多选） <span class="text-red-500">*</span></label>
                <div class="grid grid-cols-2 gap-2">
                  <For each={EXCEPTION_TYPES_FOR_RETURN}>
                    {(type) => (
                      <label class={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        returnExceptionTypes().includes(type.key)
                          ? 'bg-red-50 border-red-300 text-red-700'
                          : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                      }`}>
                        <input
                          type="checkbox"
                          checked={returnExceptionTypes().includes(type.key)}
                          onChange={() => toggleReturnExceptionType(type.key)}
                          class="rounded"
                        />
                        <span class="text-sm">{type.label}</span>
                      </label>
                    )}
                  </For>
                </div>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">退回原因 <span class="text-red-500">*</span></label>
                <textarea
                  value={returnReason()}
                  onInput={(e) => setReturnReason(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none resize-none"
                  rows={3}
                  placeholder="请详细说明需要补正的具体内容，例如：缺少近3个月财务报表；营业执照已过期..."
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">补充说明（选填）</label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-gray-500 outline-none resize-none"
                  rows={2}
                  placeholder="其他需要说明的信息"
                />
              </div>
              <div class="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                <div class="font-medium mb-1">⚠️ 重要提示</div>
                <ul class="list-disc list-inside text-xs space-y-0.5 text-red-600">
                  <li>退回后申请状态变为「待补正」，需由登记员补正后重新提交</li>
                  <li>每种异常类型都会记录到异常表中，便于后续统计分析</li>
                  <li>请务必填写具体原因，方便登记员快速定位问题</li>
                </ul>
              </div>
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button onClick={() => setCurrentAction('')} class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors">
                取消
              </button>
              <button
                onClick={confirmAction}
                disabled={actionLoading() === currentAction() || !returnReason().trim() || returnExceptionTypes().length === 0}
                class="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {actionLoading() === currentAction() ? '处理中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={currentAction() === 'mark_abnormal'}>
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-lg">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">⚠️ 标记异常</h3>
            <div class="space-y-4">
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">所属模块</label>
                  <select
                    value={abnormalModuleType()}
                    onChange={(e) => setAbnormalModuleType(e.target.value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-yellow-500 outline-none"
                  >
                    <For each={MODULE_OPTIONS}>
                      {(opt) => <option value={opt.key}>{opt.label}</option>}
                    </For>
                  </select>
                </div>
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">异常类型 <span class="text-red-500">*</span></label>
                  <select
                    value={abnormalReasonType()}
                    onChange={(e) => setAbnormalReasonType(e.target.value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-yellow-500 outline-none"
                  >
                    <For each={ABNORMAL_REASON_TYPES}>
                      {(opt) => <option value={opt.key}>{opt.label}</option>}
                    </For>
                  </select>
                </div>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">异常原因说明 <span class="text-red-500">*</span></label>
                <textarea
                  value={abnormalDescription()}
                  onInput={(e) => setAbnormalDescription(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-yellow-500 outline-none resize-none"
                  rows={4}
                  placeholder="请详细描述异常情况，例如：商家营业执照显示已注销；资料涉嫌伪造；客户投诉存在合同纠纷..."
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">备注（选填）</label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-gray-500 outline-none resize-none"
                  rows={2}
                  placeholder="其他说明信息"
                />
              </div>
              <div class="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-800">
                <div class="font-medium mb-1">⚠️ 标记异常后</div>
                <ul class="list-disc list-inside text-xs space-y-0.5 text-yellow-700">
                  <li>申请状态变为「异常」，当前处理角色自动转至商家运营</li>
                  <li>同时会保留当前状态供复查后智能回溯流转</li>
                  <li>需由商家运营或复核负责人处理/复查后才能继续</li>
                </ul>
              </div>
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button onClick={() => setCurrentAction('')} class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors">
                取消
              </button>
              <button
                onClick={confirmAction}
                disabled={actionLoading() === currentAction() || !abnormalDescription().trim()}
                class="px-4 py-2 bg-yellow-600 text-white rounded-lg text-sm hover:bg-yellow-700 transition-colors disabled:opacity-50"
              >
                {actionLoading() === currentAction() ? '处理中...' : '确认标记'}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={currentAction() === 'resolve_exception'}>
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">🛠️ 处理异常 #{resolveExceptionId()}</h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">异常类型</label>
                <select
                  value={resolveReasonType()}
                  onChange={(e) => setResolveReasonType(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <For each={ABNORMAL_REASON_TYPES}>
                    {(opt) => <option value={opt.key}>{opt.label}</option>}
                  </For>
                </select>
                <p class="text-xs text-gray-500 mt-1">如发现之前类型标定有误可在此修正</p>
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">异常描述</label>
                <textarea
                  value={resolveDescription()}
                  onInput={(e) => setResolveDescription(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                  rows={3}
                  placeholder="补充或修正异常描述"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  处理说明 <span class="text-red-500">*</span>
                </label>
                <textarea
                  value={resolveNote()}
                  onInput={(e) => setResolveNote(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                  rows={4}
                  placeholder="请说明已采取的处理措施和结论，例如：联系商家重新提交了有效期内的营业执照；核实资料无误已解除异常..."
                />
              </div>
              <label class="flex items-start gap-2 p-3 bg-blue-50 rounded-lg cursor-pointer">
                <input
                  type="checkbox"
                  checked={resolveAutoRecheck()}
                  onChange={(e) => setResolveAutoRecheck(e.target.checked)}
                  class="mt-0.5 rounded"
                />
                <div>
                  <div class="text-sm font-medium text-blue-800">处理后自动复查并流转回业务环节</div>
                  <div class="text-xs text-blue-600 mt-0.5">
                    勾选后：所有未解决异常将一并标记为已解决，申请流转到「已复查」状态并根据前序状态分配给对应处理角色；否则仅标记本条异常为已解决，申请仍保持在异常状态。
                  </div>
                </div>
              </label>
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button onClick={() => setCurrentAction('')} class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors">
                取消
              </button>
              <button
                onClick={confirmAction}
                disabled={actionLoading() === currentAction() || !resolveNote().trim()}
                class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {actionLoading() === currentAction() ? '处理中...' : '确认处理'}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={currentAction() === 'reject'}>
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-md">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">🚫 驳回申请</h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">驳回原因 <span class="text-red-500">*</span></label>
                <textarea
                  value={rejectReason()}
                  onInput={(e) => setRejectReason(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-gray-500 outline-none resize-none"
                  rows={4}
                  placeholder="请填写驳回原因"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">备注（选填）</label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gray-500 focus:border-gray-500 outline-none resize-none"
                  rows={2}
                  placeholder="其他说明"
                />
              </div>
              <div class="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                驳回为终态操作，不可逆转
              </div>
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button onClick={() => setCurrentAction('')} class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors">
                取消
              </button>
              <button
                onClick={confirmAction}
                disabled={actionLoading() === currentAction() || (!rejectReason().trim() && !remark().trim())}
                class="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {actionLoading() === currentAction() ? '处理中...' : '确认驳回'}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={
        currentAction() &&
        !['return_correction', 'mark_abnormal', 'resolve_exception', 'reject'].includes(currentAction())
      }>
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-md">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">
              {(() => {
                const map: Record<string, string> = {
                  submit: '📝 提交申请',
                  process_account_period: '📅 办理账期授信',
                  process_limit_review: '💰 办理额度审核',
                  submit_for_review: '🔍 提交复核',
                  confirm_effective: '✅ 生效确认',
                  archive: '📦 归档',
                  recheck: '🔄 复查异常'
                };
                return map[currentAction()] || '确认操作';
              })()}
            </h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">
                  备注说明
                  {currentAction() === 'recheck' && <span class="text-red-500 ml-1">（复查建议必填）</span>}
                </label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                  rows={4}
                  placeholder="请输入备注说明..."
                />
              </div>
              <div class="p-3 bg-blue-50 rounded-lg text-xs text-blue-700">
                <div>当前版本：<span class="font-mono font-semibold">v{app.version}</span></div>
                <div class="mt-0.5">系统会进行乐观锁版本校验，防止并发冲突</div>
              </div>
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button onClick={() => setCurrentAction('')} class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors">
                取消
              </button>
              <button
                onClick={confirmAction}
                disabled={actionLoading() === currentAction()}
                class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {actionLoading() === currentAction() ? '处理中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default ApplicationDetail;
