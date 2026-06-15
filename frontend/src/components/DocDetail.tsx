import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import StatusBadge from './StatusBadge';
import type {
  OfficialDocument,
  DocEvidence,
  AuditLog,
  FieldDiff,
  ActionReceipt,
  DocStatus,
  UserRole,
  ActionType,
  ActionResponse,
} from '../lib/types';
import { STATUS_MAP, ROLE_MAP, ACTION_MAP } from '../lib/types';

interface DocDetailProps {
  docId: number;
  userRole: UserRole;
  userId: number;
}

export default function DocDetail({ docId, userRole, userId }: DocDetailProps) {
  const [doc, setDoc] = useState<OfficialDocument | null>(null);
  const [evidences, setEvidences] = useState<DocEvidence[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [fieldDiffs, setFieldDiffs] = useState<FieldDiff[]>([]);
  const [receipts, setReceipts] = useState<ActionReceipt[]>([]);
  const [loading, setLoading] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionType, setCorrectionType] = useState<'request' | 'return'>('request');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.getDoc(docId);
      setDoc(result.document);
      setEvidences(result.evidences || []);
      setAuditLogs(result.audit_logs || []);
      setFieldDiffs(result.field_diffs || []);
      setReceipts(result.receipts || []);
    } catch (err) {
      console.error('Failed to load doc:', err);
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    if (docId) {
      loadData();
    }
  }, [docId, loadData]);

  const dispatchStateChange = (
    action: ActionType,
    result: ActionResponse
  ) => {
    const updateEvent = new CustomEvent('doc-state-changed', {
      detail: {
        action,
        document: result.document,
        evidences: result.evidences || [],
        audit_logs: result.audit_logs || [],
        field_diffs: result.field_diffs || [],
        receipts: result.receipts || [],
        stats: result.stats,
        old_status: result.old_status,
        new_status: result.new_status,
        receipt: result.receipt,
      },
    });
    window.dispatchEvent(updateEvent);
  };

  const applyActionResult = (result: ActionResponse) => {
    setDoc(result.document);
    setEvidences(result.evidences || []);
    setAuditLogs(result.audit_logs || []);
    setFieldDiffs(result.field_diffs || []);
    if (result.receipt) {
      setReceipts((prev) => [result.receipt!, ...prev]);
    }
  };

  const handleAccept = async () => {
    if (!doc) return;
    try {
      const result = await api.acceptDoc(doc.id);
      applyActionResult(result);
      dispatchStateChange('accept', result);
    } catch (err: any) {
      alert(err.message || '操作失败');
    }
  };

  const handleVerify = async () => {
    if (!doc) return;
    try {
      const result = await api.verifyDoc(doc.id);
      applyActionResult(result);
      dispatchStateChange('verify', result);
    } catch (err: any) {
      alert(err.message || '操作失败');
    }
  };

  const handleRequestCorrection = () => {
    setCorrectionType('request');
    setCorrectionReason('');
    setShowCorrectionModal(true);
  };

  const handleReturnCorrection = () => {
    setCorrectionType('return');
    setCorrectionReason('');
    setShowCorrectionModal(true);
  };

  const handleSubmitCorrection = async () => {
    if (!doc) return;
    try {
      let result;
      let actionType: ActionType;
      if (correctionType === 'request') {
        result = await api.requestCorrection(doc.id, correctionReason);
        actionType = 'correction_request';
      } else {
        result = await api.returnCorrection(doc.id, correctionReason);
        actionType = 'return_correction';
      }
      setShowCorrectionModal(false);
      applyActionResult(result);
      dispatchStateChange(actionType, result);
    } catch (err: any) {
      alert(err.message || '操作失败');
    }
  };

  const handleSubmitCorrectionMaterial = async () => {
    if (!doc) return;
    try {
      const result = await api.submitCorrection(doc.id);
      applyActionResult(result);
      dispatchStateChange('correction_submit', result);
    } catch (err: any) {
      alert(err.message || '操作失败');
    }
  };

  const canAccept = userRole === 'supervisor' && doc?.status === 'pending';
  const canVerify = userRole === 'reviewer' && doc?.status === 'accepted';
  const canRequestCorrection = userRole === 'clerk' && doc?.status === 'pending';
  const canReturnCorrection = userRole === 'supervisor' && doc?.status === 'accepted';
  const canSubmitCorrection = userRole === 'clerk' && doc?.status === 'pending' && doc?.correction_count > 0;

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDateShort = (dateStr: string) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const getActionText = (action: string) => ACTION_MAP[action] || action;

  const getRoleText = (role: string) => ROLE_MAP[role as UserRole] || role;

  if (loading && !doc) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-gray-400">加载中...</div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center">
          <div className="text-5xl mb-4">📄</div>
          <p className="text-gray-400">请选择一个官文处理单查看详情</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="mb-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-xl font-bold text-gray-800">{doc.title}</h2>
              <StatusBadge status={doc.status as DocStatus} />
              {doc.is_overdue && (
                <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded-full border border-red-200">
                  ⚠️ 已逾期
                </span>
              )}
            </div>
            <p className="text-sm text-gray-500">
              官文号：<span className="font-mono text-blue-600">{doc.doc_no}</span>
              <span className="mx-2">|</span>
              类型：{doc.doc_type}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {canAccept && (
              <button
                onClick={handleAccept}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
              >
                接单办理
              </button>
            )}
            {canVerify && (
              <button
                onClick={handleVerify}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium text-sm"
              >
                验收通过
              </button>
            )}
            {canRequestCorrection && (
              <button
                onClick={handleRequestCorrection}
                className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors font-medium text-sm"
              >
                发起补正
              </button>
            )}
            {canReturnCorrection && (
              <button
                onClick={handleReturnCorrection}
                className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors font-medium text-sm"
              >
                退回补正
              </button>
            )}
            {canSubmitCorrection && (
              <button
                onClick={handleSubmitCorrectionMaterial}
                className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors font-medium text-sm"
              >
                提交补正材料
              </button>
            )}
          </div>
        </div>
      </div>

      {doc.exception_reason && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <div className="flex items-start gap-3">
            <span className="text-xl">⚠️</span>
            <div>
              <p className="font-medium text-amber-800">异常原因</p>
              <p className="text-sm text-amber-700 mt-1">{doc.exception_reason}</p>
            </div>
          </div>
        </div>
      )}

      {fieldDiffs.length > 0 && (
        <div className="mb-6 p-4 bg-purple-50 border border-purple-200 rounded-lg">
          <div className="flex items-start gap-3">
            <span className="text-xl">🔄</span>
            <div className="flex-1">
              <p className="font-medium text-purple-800 mb-2">线上记录与导入来源差异</p>
              <div className="space-y-2">
                {fieldDiffs.map((diff, idx) => (
                  <div key={idx} className="flex items-center gap-3 text-sm bg-white/60 p-2 rounded">
                    <span className="font-medium text-purple-700 w-24">{diff.field_cn}</span>
                    <span className="text-gray-500 line-through">{diff.old_value}</span>
                    <span className="text-purple-600">→</span>
                    <span className="font-medium text-purple-700">{diff.new_value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
            <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center">
              <span>📝</span>
            </div>
            <h3 className="font-bold text-gray-800">官文处理单登记</h3>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">官文号</span>
              <span className="font-mono text-blue-600">{doc.doc_no}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">标题</span>
              <span className="text-gray-800 text-right flex-1 ml-4">{doc.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">类型</span>
              <span className="text-gray-800">{doc.doc_type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">申请人</span>
              <span className="text-gray-800">{doc.applicant}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">专利号</span>
              <span className="font-mono text-gray-800">{doc.patent_no || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">优先级</span>
              <span className="text-gray-800">{doc.priority === 'urgent' ? '紧急' : doc.priority === 'high' ? '高' : doc.priority === 'low' ? '低' : '普通'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">截止日期</span>
              <span className={doc.is_overdue ? 'text-red-600 font-medium' : 'text-gray-800'}>
                {formatDateShort(doc.due_date)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">导入来源</span>
              <span className="text-gray-800">{doc.import_source || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">登记时间</span>
              <span className="text-gray-800">{formatDateShort(doc.registered_at)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">补正次数</span>
              <span className={doc.correction_count > 0 ? 'text-orange-600 font-medium' : 'text-gray-800'}>
                {doc.correction_count} 次
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-2">证据材料</p>
            {evidences.length === 0 ? (
              <p className="text-sm text-gray-400">暂无证据材料</p>
            ) : (
              <div className="space-y-2">
                {evidences.map((ev) => (
                  <div key={ev.id} className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg text-sm">
                    <span>📎</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-gray-700 truncate">{ev.file_name}</p>
                      <p className="text-xs text-gray-400">{formatFileSize(ev.file_size)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
            <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
              <span>⚙️</span>
            </div>
            <h3 className="font-bold text-gray-800">过程核验</h3>
          </div>

          <div className="space-y-4">
            <div className={`p-3 rounded-lg border ${doc.status === 'pending' || doc.status === 'accepted' || doc.status === 'verified' ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className="font-medium text-sm text-amber-800">待接单</span>
                {doc.status === 'pending' && <span className="text-xs bg-amber-200 text-amber-800 px-2 py-0.5 rounded-full">当前</span>}
              </div>
              <p className="text-xs text-amber-600">
                {doc.registered_at ? `登记时间：${formatDate(doc.registered_at)}` : '未登记'}
              </p>
            </div>

            <div className={`p-3 rounded-lg border ${doc.status === 'accepted' || doc.status === 'verified' ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className={`font-medium text-sm ${doc.status === 'accepted' || doc.status === 'verified' ? 'text-blue-800' : 'text-gray-400'}`}>
                  已接单
                </span>
                {doc.status === 'accepted' && <span className="text-xs bg-blue-200 text-blue-800 px-2 py-0.5 rounded-full">当前</span>}
              </div>
              <p className={`text-xs ${doc.accepted_at ? 'text-blue-600' : 'text-gray-400'}`}>
                {doc.accepted_at ? `接单时间：${formatDate(doc.accepted_at)}` : '未接单'}
              </p>
            </div>

            <div className={`p-3 rounded-lg border ${doc.status === 'verified' ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className={`font-medium text-sm ${doc.status === 'verified' ? 'text-green-800' : 'text-gray-400'}`}>
                  验收通过
                </span>
                {doc.status === 'verified' && <span className="text-xs bg-green-200 text-green-800 px-2 py-0.5 rounded-full">当前</span>}
              </div>
              <p className={`text-xs ${doc.verified_at ? 'text-green-600' : 'text-gray-400'}`}>
                {doc.verified_at ? `验核时间：${formatDate(doc.verified_at)}` : '未验核'}
              </p>
            </div>
          </div>

          {doc.remark && (
            <div className="mt-4 pt-3 border-t border-gray-100">
              <p className="text-xs text-gray-400 mb-1">备注</p>
              <p className="text-sm text-gray-600">{doc.remark}</p>
            </div>
          )}

          {doc.exception_reason && (
            <div className="mt-4 pt-3 border-t border-gray-100">
              <p className="text-xs text-gray-400 mb-1">异常原因</p>
              <p className="text-sm text-amber-700">{doc.exception_reason}</p>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
            <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
              <span>📋</span>
            </div>
            <h3 className="font-bold text-gray-800">复核归档</h3>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">当前状态</span>
              <StatusBadge status={doc.status as DocStatus} size="sm" />
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">补正次数</span>
              <span className={doc.correction_count > 0 ? 'text-orange-600 font-medium' : 'text-gray-800'}>
                {doc.correction_count} 次
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">是否逾期</span>
              <span className={doc.is_overdue ? 'text-red-600 font-medium' : 'text-gray-800'}>
                {doc.is_overdue ? '是 ⚠️' : '否'}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-2">流转回执</p>
            {receipts.length === 0 ? (
              <p className="text-sm text-gray-400">暂无回执记录</p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {receipts.map((r) => (
                  <div key={r.id} className="bg-blue-50 border border-blue-100 rounded-lg p-2.5">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-mono text-blue-700 font-medium">{r.receipt_no}</span>
                      <span className="text-xs text-gray-400">{formatDate(r.created_at)}</span>
                    </div>
                    <p className="text-xs text-gray-700">{r.summary}</p>
                    <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                      <span>{r.handler_name} ({getRoleText(r.handler_role)})</span>
                      {(STATUS_MAP[r.old_status as DocStatus] || r.old_status) && (STATUS_MAP[r.new_status as DocStatus] || r.new_status) && (
                        <span className="text-gray-400">
                          {STATUS_MAP[r.old_status as DocStatus] || r.old_status} → {STATUS_MAP[r.new_status as DocStatus] || r.new_status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-2">操作审计轨迹</p>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-gray-400">暂无操作记录</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {auditLogs.map((log) => {
                  const linkedReceipt = receipts.find((r) => r.audit_log_id === log.id);
                  return (
                  <div key={log.id} className="relative pl-4 pb-2 border-l-2 border-gray-200 last:pb-0">
                    <div className="absolute -left-1.5 top-0 w-3 h-3 rounded-full bg-blue-500 border-2 border-white"></div>
                    <div className="text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-700">{getActionText(log.action)}</span>
                        {log.old_status && log.new_status && log.old_status !== log.new_status && (
                          <span className="text-gray-400">
                            {STATUS_MAP[log.old_status as DocStatus] || log.old_status} → {STATUS_MAP[log.new_status as DocStatus] || log.new_status}
                          </span>
                        )}
                      </div>
                      <p className="text-gray-500 mt-0.5">
                        {log.user_name} ({getRoleText(log.user_role)})
                      </p>
                      <p className="text-gray-400">{formatDate(log.created_at)}</p>
                      {log.remark && (
                        <p className="text-gray-600 mt-1 bg-gray-50 p-1.5 rounded">
                          {log.remark}
                        </p>
                      )}
                      {linkedReceipt && (
                        <p className="text-blue-600 mt-1 text-xs font-mono">
                          📋 回执: {linkedReceipt.receipt_no}
                        </p>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {showCorrectionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-gray-800 mb-4">
              {correctionType === 'request' ? '发起补正' : '退回补正'}
            </h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">补正原因</label>
              <textarea
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-sm"
                rows={4}
                placeholder="请输入补正原因..."
              />
            </div>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowCorrectionModal(false)}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors text-sm"
              >
                取消
              </button>
              <button
                onClick={handleSubmitCorrection}
                disabled={!correctionReason.trim()}
                className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
