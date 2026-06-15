import { Component, createSignal, onMount } from 'solid-js';
import { A, useParams, useNavigate } from '@solidjs/router';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { StatusBadge } from '../../components/StatusBadge';
import { MODULE_MAP, STATUS_MAP, EXCEPTION_TYPE_MAP, getRoleText, getModuleText } from '../../lib/status';
import type { CreditApplication, Attachment, ProcessingRecord, AuditNote, ExceptionReason } from '../../types';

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
  const [remark, setRemark] = createSignal('');
  const [showRemarkModal, setShowRemarkModal] = createSignal(false);
  const [currentAction, setCurrentAction] = createSignal('');
  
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
  
  function openActionModal(action: string) {
    setCurrentAction(action);
    setRemark('');
    setShowRemarkModal(true);
  }
  
  async function confirmAction() {
    if (!application()) return;
    
    setActionLoading(currentAction());
    try {
      const version = application()!.version;
      const body = { version, remark: remark() };
      
      let endpoint = '';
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
          break;
        case 'mark_abnormal':
          endpoint = `/applications/${params.id}/mark-abnormal`;
          break;
        case 'recheck':
          endpoint = `/applications/${params.id}/recheck`;
          break;
        case 'reject':
          endpoint = `/applications/${params.id}/reject`;
          break;
        default:
          return;
      }
      
      await api.post(endpoint, body);
      setShowRemarkModal(false);
      loadData();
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
        actions.push({ key: 'recheck', label: '处理异常', type: 'primary' });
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
  
  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-4">
          <A href="/applications" class="text-gray-400 hover:text-gray-600">
            ← 返回列表
          </A>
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
            <div class="flex justify-between">
              <span class="text-gray-500">申请单号</span>
              <span class="font-mono text-gray-900">{app.application_no}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">商家名称</span>
              <span class="text-gray-900 font-medium">{app.merchant_name}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">授信额度</span>
              <span class="text-gray-900">¥{app.credit_limit?.toLocaleString() || '0'}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">账期天数</span>
              <span class="text-gray-900">{app.account_period_days}天</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">当前模块</span>
              <span class="text-gray-900">{app.moduleText || '-'}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">当前处理人</span>
              <span class="text-gray-900">{app.current_handler || '-'}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">创建人</span>
              <span class="text-gray-900">{app.created_by}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">来源</span>
              <span class="text-gray-900">{app.source === 'ONLINE' ? '线上创建' : '离线导入'}</span>
            </div>
            {app.offline_ledger_no && (
              <div class="flex justify-between">
                <span class="text-gray-500">离线台账号</span>
                <span class="text-gray-900 font-mono">{app.offline_ledger_no}</span>
              </div>
            )}
            <div class="flex justify-between">
              <span class="text-gray-500">版本号</span>
              <span class="text-gray-900">v{app.version}</span>
            </div>
          </div>
        </div>
        
        <div class="bg-white rounded-xl border border-gray-200 p-5 col-span-2">
          <div class="flex border-b border-gray-200 mb-4">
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
          
          <div class="space-y-4">
            <div>
              <h4 class="text-sm font-medium text-gray-700 mb-3">证据材料</h4>
              {moduleAttachments().length === 0 ? (
                <div class="text-center py-6 text-gray-400 text-sm bg-gray-50 rounded-lg">
                  暂无证据材料
                </div>
              ) : (
                <div class="grid grid-cols-2 gap-2">
                  {moduleAttachments().map(att => (
                    <div key={att.id} class="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                      <span class="text-2xl">📄</span>
                      <div class="flex-1 min-w-0">
                        <div class="text-sm font-medium text-gray-900 truncate">{att.file_name}</div>
                        <div class="text-xs text-gray-500">{att.uploaded_by} · {new Date(att.uploaded_at).toLocaleDateString()}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
      
      {exceptions().length > 0 && (
        <div class="bg-red-50 border border-red-200 rounded-xl p-5">
          <h3 class="font-semibold text-red-800 mb-3 flex items-center gap-2">
            <span>⚠️</span>
            异常记录
          </h3>
          <div class="space-y-2">
            {exceptions().map(ex => (
              <div key={ex.id} class="bg-white rounded-lg p-3 border border-red-100">
                <div class="flex items-center justify-between">
                  <div>
                    <span class="text-sm font-medium text-red-700">{EXCEPTION_TYPE_MAP[ex.reason_type] || ex.reason_type}</span>
                    <span class="text-xs text-red-500 ml-2">· {getModuleText(ex.module_type)}</span>
                  </div>
                  <span class={`text-xs px-2 py-0.5 rounded-full ${
                    ex.status === 'OPEN' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'
                  }`}>
                    {ex.status === 'OPEN' ? '未解决' : '已解决'}
                  </span>
                </div>
                <p class="text-sm text-gray-600 mt-1">{ex.description}</p>
                <p class="text-xs text-gray-400 mt-2">报告人：{ex.reported_by} · {new Date(ex.created_at).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      
      <div class="grid grid-cols-2 gap-4">
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <h3 class="font-semibold text-gray-900 mb-4">处理记录</h3>
          <div class="space-y-4">
            {records().length === 0 ? (
              <div class="text-center py-8 text-gray-400 text-sm">暂无处理记录</div>
            ) : (
              records().map((record, index) => (
                <div key={record.id} class="relative pl-6">
                  {index < records().length - 1 && (
                    <div class="absolute left-2 top-3 bottom-0 w-0.5 bg-gray-200"></div>
                  )}
                  <div class="absolute left-0 top-1.5 w-4 h-4 rounded-full bg-blue-500 border-2 border-white"></div>
                  <div class="pb-4">
                    <div class="flex items-center gap-2">
                      <span class="text-sm font-medium text-gray-900">{record.action_text || record.action}</span>
                      {record.to_status && <StatusBadge status={record.to_status} size="sm" />}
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
              ))
            )}
          </div>
        </div>
        
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <h3 class="font-semibold text-gray-900 mb-4">审计备注</h3>
          <div class="space-y-3">
            {auditNotes().length === 0 ? (
              <div class="text-center py-8 text-gray-400 text-sm">暂无审计备注</div>
            ) : (
              auditNotes().map(note => (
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
              ))
            )}
          </div>
          
          {app.audit_remark && (
            <div class="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div class="text-sm font-medium text-yellow-800 mb-1">退回补正说明</div>
              <p class="text-sm text-yellow-700">{app.audit_remark}</p>
            </div>
          )}
        </div>
      </div>
      
      {showRemarkModal() && (
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div class="bg-white rounded-2xl p-6 w-full max-w-md">
            <h3 class="text-lg font-semibold text-gray-900 mb-4">
              {(() => {
                const actionMap: Record<string, string> = {
                  submit: '提交申请',
                  process_account_period: '办理账期授信',
                  process_limit_review: '办理额度审核',
                  submit_for_review: '提交复核',
                  confirm_effective: '生效确认',
                  archive: '归档',
                  return_correction: '退回补正',
                  mark_abnormal: '标记异常',
                  recheck: '复查异常',
                  reject: '驳回'
                };
                return actionMap[currentAction()] || '确认操作';
              })()}
            </h3>
            <div class="space-y-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">备注说明</label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark(e.target.value)}
                  class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                  rows={4}
                  placeholder="请输入备注说明（选填）"
                />
              </div>
              
              {(currentAction() === 'mark_abnormal') && (
                <div class="p-3 bg-yellow-50 rounded-lg text-sm text-yellow-700">
                  ⚠️ 标记异常后，申请将进入异常状态，需要复查后才能继续流程
                </div>
              )}
              
              {(currentAction() === 'return_correction' || currentAction() === 'reject') && (
                <div class="p-3 bg-red-50 rounded-lg text-sm text-red-700">
                  ⚠️ 此操作会将申请退回，登记员需要补正后重新提交
                </div>
              )}
            </div>
            <div class="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setShowRemarkModal(false)}
                class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors"
              >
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
      )}
    </div>
  );
};

export default ApplicationDetail;
