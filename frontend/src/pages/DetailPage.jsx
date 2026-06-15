import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import useStore from '../store';
import * as api from '../api';

const STATUS_MAP = {
  pending_review: { label: '待确认', color: 'bg-blue-100 text-blue-800' },
  credit_checking: { label: '征信核查中', color: 'bg-purple-100 text-purple-800' },
  abnormal: { label: '异常', color: 'bg-red-100 text-red-800' },
  reviewed: { label: '已复查', color: 'bg-green-100 text-green-800' },
  returned: { label: '退回补正', color: 'bg-orange-100 text-orange-800' },
  pending_confirm: { label: '待确认放款', color: 'bg-teal-100 text-teal-800' },
  disbursed: { label: '已放款', color: 'bg-emerald-100 text-emerald-800' },
};

const TABS = [
  { key: 'loan', label: '贷款进件' },
  { key: 'credit', label: '征信核查' },
  { key: 'disbursement', label: '放款确认' },
];

const ATTACHMENT_TYPES = [
  '身份证明',
  '收入证明',
  '银行流水',
  '房产证',
  '营业执照',
  '征信报告',
  '补充材料',
  '其他',
];

function getActions(role, status) {
  const actions = [];
  if (role === 'supervisor' && status === 'pending_review') {
    actions.push({ label: '审核通过', target: 'credit_checking', type: 'primary' });
    actions.push({ label: '标记异常', target: 'abnormal', type: 'danger', needReason: true });
  }
  if (role === 'supervisor' && status === 'credit_checking') {
    actions.push({ label: '核查完成', target: 'pending_confirm', type: 'primary' });
    actions.push({ label: '标记异常', target: 'abnormal', type: 'danger', needReason: true });
  }
  if (role === 'president' && status === 'pending_confirm') {
    actions.push({ label: '确认放款', target: 'disbursed', type: 'primary' });
    actions.push({ label: '标记异常', target: 'abnormal', type: 'danger', needReason: true });
  }
  if (role === 'president' && status === 'abnormal') {
    actions.push({ label: '退回补正', target: 'returned', type: 'warning', needReason: true });
    actions.push({ label: '恢复复查', target: 'reviewed', type: 'primary' });
  }
  if (role === 'manager' && status === 'returned') {
    actions.push({ label: '提交补正', target: 'pending_review', type: 'primary' });
  }
  return actions;
}

export default function DetailPage({ id }) {
  const { currentUser, selectedApp, fetchApplication, updateStatus, uploadAttachment, updateEvidence } = useStore();
  const [activeTab, setActiveTab] = useState('loan');
  const [abnormalReason, setAbnormalReason] = useState('');
  const [showReasonInput, setShowReasonInput] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadForm, setUploadForm] = useState({ name: '', type: '补充材料', content: '' });
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');

  useEffect(() => {
    if (id) {
      fetchApplication(id);
    }
  }, [id]);

  useEffect(() => {
    if (selectedApp && activeTab) {
      api.getEvidence(selectedApp.id, activeTab).then(setEvidence).catch(() => setEvidence(null));
    }
  }, [selectedApp, activeTab]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab && TABS.some((t) => t.key === tab)) {
      setActiveTab(tab);
    }
  }, []);

  if (!selectedApp) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7fafc]">
        <div className="text-gray-400">加载中...</div>
      </div>
    );
  }

  const app = selectedApp;
  const role = currentUser?.role || 'manager';
  const statusInfo = STATUS_MAP[app.status] || { label: app.status, color: 'bg-gray-100 text-gray-800' };
  const actions = getActions(role, app.status);
  const isReturned = app.status === 'returned';
  const attachments = app.attachments || [];

  const handleAction = async (action) => {
    if (action.needReason && !showReasonInput) {
      setShowReasonInput(true);
      setPendingAction(action);
      return;
    }

    setLoading(true);
    setErrMsg('');
    try {
      const payload = { status: action.target, version: app.version };
      if (action.needReason || action.target === 'abnormal' || action.target === 'returned') {
        payload.abnormal_reason = abnormalReason;
      }
      await updateStatus(app.id, payload);
      setShowReasonInput(false);
      setAbnormalReason('');
      setPendingAction(null);
    } catch (err) {
      setErrMsg(err.message || '操作失败');
    }
    setLoading(false);
  };

  const handleEvidenceSave = async () => {
    if (!evidence) return;
    setLoading(true);
    setErrMsg('');
    try {
      await updateEvidence(app.id, activeTab, evidence);
      setEvidence(null);
    } catch (err) {
      setErrMsg(err.message || '保存失败');
    }
    setLoading(false);
  };

  const handleUpload = async () => {
    setUploadErr('');
    if (!uploadForm.name.trim()) {
      setUploadErr('请输入附件名称');
      return;
    }
    setUploadLoading(true);
    try {
      await uploadAttachment(app.id, {
        name: uploadForm.name.trim(),
        type: uploadForm.type,
        content: uploadForm.content,
      });
      setShowUploadModal(false);
      setUploadForm({ name: '', type: '补充材料', content: '' });
    } catch (err) {
      setUploadErr(err.message || '上传失败');
    }
    setUploadLoading(false);
  };

  const el = app.evidence_loan;
  const ec = app.evidence_credit;
  const ed = app.evidence_disbursement;

  const renderLoanEntry = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">客户信息</label>
          <textarea
            value={evidence?.customer_info || (el ? (typeof el.customer_info === 'string' ? el.customer_info : JSON.stringify(el.customer_info, null, 2)) : '')}
            onInput={(e) => setEvidence({ ...evidence, customer_info: e.target.value })}
            rows={4}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d] font-mono"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">贷款金额</label>
          <input
            type="number"
            value={evidence?.loan_amount ?? el?.loan_amount ?? ''}
            onInput={(e) => setEvidence({ ...evidence, loan_amount: Number(e.target.value) })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
          <label className="block text-sm font-medium text-gray-600 mb-1 mt-3">贷款期限(月)</label>
          <input
            type="number"
            value={evidence?.loan_term ?? el?.loan_term ?? ''}
            onInput={(e) => setEvidence({ ...evidence, loan_term: Number(e.target.value) })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-600 mb-1">材料清单</label>
          <textarea
            value={evidence?.material_checklist || (el ? (Array.isArray(el.material_checklist) ? el.material_checklist.join(', ') : el.material_checklist) : '')}
            onInput={(e) => setEvidence({ ...evidence, material_checklist: e.target.value })}
            rows={2}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-600 mb-1">材料是否齐全</label>
          <select
            value={evidence?.materials_complete ?? el?.materials_complete ?? 0}
            onChange={(e) => setEvidence({ ...evidence, materials_complete: Number(e.target.value) })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          >
            <option value={0}>材料不完整</option>
            <option value={1}>材料齐全</option>
          </select>
        </div>
      </div>
    </div>
  );

  const renderCreditCheck = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">征信评分</label>
          <input
            type="number"
            value={evidence?.credit_score ?? ec?.credit_score ?? ''}
            onInput={(e) => setEvidence({ ...evidence, credit_score: Number(e.target.value) })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">核查结果</label>
          <select
            value={evidence?.check_result ?? ec?.check_result ?? ''}
            onChange={(e) => setEvidence({ ...evidence, check_result: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          >
            <option value="">请选择</option>
            <option value="通过">通过</option>
            <option value="未通过">未通过</option>
            <option value="有条件通过">有条件通过</option>
          </select>
        </div>
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-600 mb-1">征信报告摘要</label>
          <textarea
            value={evidence?.credit_report ?? ec?.credit_report ?? ''}
            onInput={(e) => setEvidence({ ...evidence, credit_report: e.target.value })}
            rows={3}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">异常标记</label>
          <select
            value={evidence?.abnormal_mark ?? ec?.abnormal_mark ?? 0}
            onChange={(e) => setEvidence({ ...evidence, abnormal_mark: Number(e.target.value) })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          >
            <option value={0}>正常</option>
            <option value={1}>异常</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-600 mb-1">异常原因</label>
          <input
            type="text"
            value={evidence?.abnormal_reason ?? ec?.abnormal_reason ?? ''}
            onInput={(e) => setEvidence({ ...evidence, abnormal_reason: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
        </div>
      </div>
    </div>
  );

  const renderDisbursement = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-600 mb-1">放款条件</label>
          <textarea
            value={evidence?.disbursement_conditions ?? (ed ? (Array.isArray(ed.disbursement_conditions) ? ed.disbursement_conditions.join('\n') : ed.disbursement_conditions) : '')}
            onInput={(e) => setEvidence({ ...evidence, disbursement_conditions: e.target.value })}
            rows={3}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-600 mb-1">审批意见</label>
          <textarea
            value={evidence?.approval_opinion ?? ed?.approval_opinion ?? ''}
            onInput={(e) => setEvidence({ ...evidence, approval_opinion: e.target.value })}
            rows={2}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-600 mb-1">放款确认</label>
          <select
            value={evidence?.confirmed ?? ed?.confirmed ?? 0}
            onChange={(e) => setEvidence({ ...evidence, confirmed: Number(e.target.value) })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
          >
            <option value={0}>未确认</option>
            <option value={1}>已确认</option>
          </select>
        </div>
      </div>
    </div>
  );

  const renderTabContent = () => {
    switch (activeTab) {
      case 'loan':
        return renderLoanEntry();
      case 'credit':
        return renderCreditCheck();
      case 'disbursement':
        return renderDisbursement();
      default:
        return null;
    }
  };

  const processRecords = app.process_records || [];

  return (
    <div className="min-h-screen flex flex-col bg-[#f7fafc]">
      <div className="bg-[#1a365d] text-white px-6 py-3 flex items-center gap-4">
        <button
          onClick={() => route('/')}
          className="flex items-center gap-1 text-sm hover:text-[#d69e2e] transition-colors"
        >
          ← 返回列表
        </button>
        <div className="h-4 w-px bg-gray-500" />
        <h1 className="text-sm" style={{ color: '#d69e2e' }}>申请详情</h1>
      </div>

      <div className="flex-1 p-6 overflow-auto">
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h2 className="text-xl font-bold text-gray-900">{app.applicant_name}</h2>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusInfo.color}`}>
                {statusInfo.label}
              </span>
              {app.abnormal_reason && (
                <span className="text-xs text-[#e53e3e]">异常原因：{app.abnormal_reason}</span>
              )}
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold text-[#1a365d]">¥{Number(app.loan_amount).toLocaleString()}</p>
              <p className="text-xs text-gray-400">到期日：{app.due_date || '-'} | 版本：v{app.version}</p>
              <p className="text-xs text-gray-400">当前处理人：{app.current_handler || '-'}</p>
            </div>
          </div>
        </div>

        {errMsg && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-4 text-sm text-[#e53e3e]">
            {errMsg}
          </div>
        )}

        {isReturned && role === 'manager' && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-orange-800 mb-1">📋 补正材料区</h4>
                <p className="text-xs text-orange-600">退回原因：{app.abnormal_reason || '未填写'}</p>
              </div>
              <button
                onClick={() => setShowUploadModal(true)}
                className="px-4 py-2 bg-[#d69e2e] text-white text-sm rounded-lg hover:bg-[#b7791f] transition-colors font-medium"
              >
                + 上传补正材料
              </button>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 mb-4">
          <div className="flex border-b border-gray-200">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                onClick={() => {
                  setActiveTab(tab.key);
                  setEvidence(null);
                }}
                className={`px-6 py-3 text-sm font-medium transition-colors ${
                  activeTab === tab.key
                    ? 'text-[#1a365d] border-b-2 border-[#1a365d] bg-blue-50'
                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="p-6">
            {renderTabContent()}
            <div className="mt-4 flex justify-end">
              <button
                onClick={handleEvidenceSave}
                disabled={loading}
                className="px-4 py-2 bg-[#1a365d] text-white text-sm rounded-lg hover:bg-[#2a4a7f] transition-colors disabled:opacity-50"
              >
                保存证据
              </button>
            </div>
          </div>
        </div>

        {actions.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-6 mb-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">操作</h3>
            {showReasonInput && (
              <div className="mb-4 p-4 bg-red-50 rounded-lg border border-red-200">
                <label className="block text-sm font-medium text-[#e53e3e] mb-2">
                  {pendingAction?.target === 'returned' ? '请输入退回原因' : '请输入异常原因'}
                </label>
                <textarea
                  value={abnormalReason}
                  onInput={(e) => setAbnormalReason(e.target.value)}
                  rows={3}
                  className="w-full border border-red-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#e53e3e]"
                  placeholder="请详细描述原因..."
                />
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => handleAction(pendingAction)}
                    disabled={loading || !abnormalReason.trim()}
                    className={`px-4 py-2 text-white text-sm rounded-lg transition-colors disabled:opacity-50 ${
                      pendingAction?.target === 'returned'
                        ? 'bg-[#d69e2e] hover:bg-[#b7791f]'
                        : 'bg-[#e53e3e] hover:bg-[#c53030]'
                    }`}
                  >
                    确认
                  </button>
                  <button
                    onClick={() => {
                      setShowReasonInput(false);
                      setAbnormalReason('');
                      setPendingAction(null);
                    }}
                    className="px-4 py-2 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
            {!showReasonInput && (
              <div className="flex gap-3">
                {actions.map((action) => (
                  <button
                    key={action.label}
                    onClick={() => handleAction(action)}
                    disabled={loading}
                    className={`px-5 py-2.5 text-sm font-medium rounded-lg transition-colors disabled:opacity-50 ${
                      action.type === 'primary'
                        ? 'bg-[#1a365d] text-white hover:bg-[#2a4a7f]'
                        : action.type === 'danger'
                        ? 'bg-[#e53e3e] text-white hover:bg-[#c53030]'
                        : 'bg-[#d69e2e] text-white hover:bg-[#b7791f]'
                    }`}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-700">附件</h3>
            <button
              onClick={() => setShowUploadModal(true)}
              className="text-xs text-[#1a365d] hover:underline"
            >
              + 上传附件
            </button>
          </div>
          {attachments.length === 0 ? (
            <p className="text-gray-400 text-sm text-center py-4">暂无附件</p>
          ) : (
            <div className="space-y-2">
              {attachments.map((att) => (
                <div key={att.id} className="flex items-center gap-3 p-2 bg-gray-50 rounded-lg">
                  <span className="text-lg">📎</span>
                  <div className="flex-1">
                    <p className="text-sm text-gray-800 font-medium">{att.name}</p>
                    <p className="text-xs text-gray-400">{att.type} · {att.uploaded_by} · {att.uploaded_at}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {processRecords.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-gray-700">处理历史</h3>
              <span className="text-xs text-gray-400">共 {processRecords.length} 条</span>
            </div>
            <div className="space-y-3">
              {processRecords.map((rec) => {
                const isBlocked = rec.action.includes('被拦截');
                const dotColor = isBlocked
                  ? 'bg-[#e53e3e]'
                  : rec.action.includes('修改')
                  ? 'bg-[#d69e2e]'
                  : rec.action.includes('上传')
                  ? 'bg-[#38a169]'
                  : 'bg-[#1a365d]';
                const badgeClass = isBlocked
                  ? 'bg-red-50 text-[#e53e3e] border border-red-200'
                  : 'text-gray-800';
                return (
                  <div key={rec.id} className={`flex items-start gap-3 p-3 rounded-lg ${isBlocked ? 'bg-red-50/50' : ''}`}>
                    <div className={`w-2 h-2 rounded-full ${dotColor} mt-1.5 flex-shrink-0`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm font-medium px-2 py-0.5 rounded ${badgeClass}`}>{rec.action}</span>
                        <span className="text-xs text-gray-400 flex-shrink-0">{rec.created_at}</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {rec.operator}({rec.operator_role}) · {STATUS_MAP[rec.from_status]?.label || rec.from_status || '创建'} → {STATUS_MAP[rec.to_status]?.label || rec.to_status}
                      </p>
                      {rec.remark && <p className={`text-xs mt-0.5 ${isBlocked ? 'text-[#e53e3e]' : 'text-gray-400'}`}>{rec.remark}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showUploadModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                {isReturned ? '上传补正材料' : '上传附件'}
              </h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="text-gray-400 hover:text-gray-600 text-xl"
              >
                ×
              </button>
            </div>

            <div className="p-6 space-y-4">
              {uploadErr && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2 text-sm text-[#e53e3e]">
                  {uploadErr}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">附件名称 *</label>
                <input
                  type="text"
                  value={uploadForm.name}
                  onInput={(e) => setUploadForm({ ...uploadForm, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
                  placeholder="请输入附件名称"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">附件类型</label>
                <select
                  value={uploadForm.type}
                  onChange={(e) => setUploadForm({ ...uploadForm, type: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
                >
                  {ATTACHMENT_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">附件内容描述</label>
                <textarea
                  value={uploadForm.content}
                  onInput={(e) => setUploadForm({ ...uploadForm, content: e.target.value })}
                  rows={4}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a365d]"
                  placeholder="请输入附件内容描述或备注..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => {
                    setShowUploadModal(false);
                    setUploadForm({ name: '', type: '补充材料', content: '' });
                    setUploadErr('');
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleUpload}
                  disabled={uploadLoading}
                  className="px-4 py-2 bg-[#1a365d] text-white text-sm rounded-lg hover:bg-[#2a4a7f] transition-colors disabled:opacity-50"
                >
                  {uploadLoading ? '上传中...' : '确认上传'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
