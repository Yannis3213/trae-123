import React, { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api.js';
import {
  STATUS_NAMES,
  STATUS_COLORS,
  FOLLOWUP_TYPE_NAMES,
  URGENCY_NAMES,
  URGENCY_COLORS,
  ROLE_NAMES,
} from '../lib/constants.js';

export default function DetailPage({ user, orderId, onBack }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('info');

  const [opinion, setOpinion] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [deadline, setDeadline] = useState('');
  const [responsible, setResponsible] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [exceptionType, setExceptionType] = useState('missing_material');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [users, setUsers] = useState([]);

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/api/followup/${orderId}`);
      setOrder(data);
      setDeadline(data.deadline?.slice(0, 16) || '');
      setResponsible(data.responsible_person || '');
      const us = await apiFetch('/api/users');
      setUsers(us);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadDetail(); }, [orderId]);

  const doAction = async (action) => {
    setActionError('');
    if (!opinion.trim()) { setActionError('处理意见不能为空'); return; }
    if (!auditNote.trim()) { setActionError('审计备注不能为空'); return; }
    if (action === 'reject' && !exceptionReason.trim()) { setActionError('退回必须填写异常原因'); return; }

    setSubmitting(true);
    try {
      const body = {
        opinion,
        audit_note: auditNote,
        version: order?.version,
      };
      if (deadline) body.deadline = deadline + ':00';
      if (responsible) body.responsible_person = responsible;
      if (action === 'reject') {
        body.exception_reason = exceptionReason;
        body.exception_type = exceptionType;
      }
      await apiFetch(`/api/followup/${orderId}/${action}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setOpinion(''); setAuditNote(''); setExceptionReason('');
      loadDetail();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="p-12 text-center text-gray-500">加载中...</div>;
  if (error) return (
    <div className="p-12 text-center">
      <div className="text-red-600 mb-4">{error}</div>
      <button onClick={onBack} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm">返回列表</button>
    </div>
  );
  if (!order) return <div className="p-12 text-center text-gray-500">单据不存在</div>;

  const canHandle = order.canHandle;
  const isDraft = order.status === 'draft';
  const isPendingAudit = order.status === 'pending_audit';
  const isPendingCorrection = order.status === 'pending_correction';
  const isUnderReview = order.status === 'under_review';
  const isCompleted = order.status === 'completed';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="px-3 py-2 bg-white border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50 font-medium">
            ← 返回列表
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold text-gray-800">贷后跟进单</h2>
              <span className="font-mono text-xs text-gray-500">{order.id}</span>
              <span className={`px-2.5 py-1 rounded text-xs font-medium ${STATUS_COLORS[order.status] || ''}`}>
                {STATUS_NAMES[order.status]}
              </span>
              <span className={`px-2.5 py-1 rounded text-xs font-medium ${URGENCY_COLORS[order.urgency] || ''}`}>
                {URGENCY_NAMES[order.urgency]}
              </span>
            </div>
            <div className="text-xs text-gray-500 mt-1">
              v{order.version} · 创建于 {order.created_at?.slice(0, 16)} · 更新于 {order.updated_at?.slice(0, 16)}
            </div>
          </div>
        </div>
        <button onClick={loadDetail} className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50">
          刷新
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="border-b border-gray-200 px-5 py-3 flex gap-1">
              {[
                { k: 'info', l: '基本信息' },
                { k: 'history', l: '处理记录' },
                { k: 'audit', l: '审计备注' },
                { k: 'exception', l: '异常原因' },
                { k: 'attachments', l: '附件材料' },
              ].map(t => (
                <button
                  key={t.k}
                  onClick={() => setActiveTab(t.k)}
                  className={`px-4 py-2 text-sm rounded-lg font-medium transition ${
                    activeTab === t.k
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {t.l}
                </button>
              ))}
            </div>
            <div className="p-5">
              {activeTab === 'info' && (
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <InfoRow label="客户姓名" value={order.customer_name} />
                  <InfoRow label="借据号" value={order.loan_no} />
                  <InfoRow label="贷款金额" value={`¥${order.loan_amount?.toLocaleString()}`} />
                  <InfoRow label="跟进类型" value={FOLLOWUP_TYPE_NAMES[order.followup_type] || order.followup_type} />
                  <InfoRow label="当前处理人" value={`${order.current_handler_name} (${ROLE_NAMES[order.current_role] || order.current_role})`} />
                  <InfoRow label="责任人" value={order.responsible_person_name || order.responsible_person} />
                  <InfoRow label="截止时间" value={order.deadline?.slice(0, 16)} highlight={order.urgency !== 'normal'} />
                  <InfoRow label="描述" value={order.description} span />
                </div>
              )}

              {activeTab === 'history' && (
                <div className="space-y-3">
                  {order.records?.length === 0 ? (
                    <div className="text-gray-400 text-sm text-center py-8">暂无记录</div>
                  ) : (
                    order.records.map(r => (
                      <div key={r.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                              {r.action === 'approve' ? '通过' : r.action === 'reject' ? '退回' : r.action === 'submit' ? '提交' : r.action === 'resubmit' ? '重新提交' : r.action === 'archive' ? '归档' : r.action}
                            </span>
                            <span className="text-xs text-gray-500">
                              {STATUS_NAMES[r.from_status]} → {STATUS_NAMES[r.to_status]}
                            </span>
                          </div>
                          <span className="text-xs text-gray-400">{r.created_at?.slice(0, 16)}</span>
                        </div>
                        <div className="text-sm text-gray-700 mb-1">{r.opinion}</div>
                        <div className="text-xs text-gray-500">处理人：{r.handler_name} ({ROLE_NAMES[r.handler_role] || r.handler_role})</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'audit' && (
                <div className="space-y-3">
                  {order.auditNotes?.length === 0 ? (
                    <div className="text-gray-400 text-sm text-center py-8">暂无审计备注</div>
                  ) : (
                    order.auditNotes.map(n => (
                      <div key={n.id} className="border border-gray-200 rounded-lg p-4">
                        <div className="text-sm text-gray-700 mb-2">{n.note}</div>
                        <div className="text-xs text-gray-400 flex justify-between">
                          <span>{n.created_by_name}</span>
                          <span>{n.created_at?.slice(0, 16)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'exception' && (
                <div className="space-y-3">
                  {order.exceptions?.length === 0 ? (
                    <div className="text-gray-400 text-sm text-center py-8">暂无异常原因</div>
                  ) : (
                    order.exceptions.map(e => (
                      <div key={e.id} className="border border-red-200 rounded-lg p-4 bg-red-50">
                        <div className="flex items-center justify-between mb-1">
                          <span className="px-2 py-0.5 bg-red-200 text-red-700 rounded text-xs font-medium">
                            {e.type === 'timeout' ? '超时' : e.type === 'missing_material' ? '缺材料' : e.type === 'insufficient_evidence' ? '证据不足' : e.type}
                          </span>
                          <span className="text-xs text-gray-500">{e.created_at?.slice(0, 16)}</span>
                        </div>
                        <div className="text-sm text-red-800 mb-1">{e.reason}</div>
                        <div className="text-xs text-gray-500">记录人：{e.created_by_name}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'attachments' && (
                <div className="space-y-2">
                  {order.attachments?.length === 0 ? (
                    <div className="text-gray-400 text-sm text-center py-8">暂无附件</div>
                  ) : (
                    order.attachments.map(a => (
                      <div key={a.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">📄</span>
                          <div>
                            <div className="text-sm font-medium text-gray-700">{a.name}</div>
                            <div className="text-xs text-gray-500">{a.type}</div>
                          </div>
                        </div>
                        <span className="text-xs text-gray-400">{a.uploaded_at?.slice(0, 16)}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {!isCompleted ? (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
              <h3 className="font-bold text-gray-800 mb-4">
                {canHandle ? '办理操作' : '详情查看'}
              </h3>
              {!canHandle && (
                <div className="bg-yellow-50 border border-yellow-200 text-yellow-700 text-xs rounded-lg px-3 py-2 mb-4">
                  当前处理人不是您，或单据已办结，您只能查看
                </div>
              )}

              {actionError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 mb-4">
                  {actionError}
                </div>
              )}

              {(isDraft || isPendingCorrection) && canHandle && (
                <div className="space-y-3 mb-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">责任人 *</label>
                    <select
                      value={responsible}
                      onChange={(e) => setResponsible(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    >
                      <option value="">请选择责任人</option>
                      {users.map(u => (
                        <option key={u.id} value={u.id}>{u.name} ({u.roleName})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">截止时间 *</label>
                    <input
                      type="datetime-local"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

              {(isPendingAudit || isUnderReview) && canHandle && (
                <div className="space-y-3 mb-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">调整责任人</label>
                    <select
                      value={responsible}
                      onChange={(e) => setResponsible(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    >
                      {users.map(u => (
                        <option key={u.id} value={u.id}>{u.name} ({u.roleName})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">截止时间</label>
                    <input
                      type="datetime-local"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">处理意见 *</label>
                  <textarea
                    rows={2}
                    value={opinion}
                    onChange={(e) => setOpinion(e.target.value)}
                    disabled={!canHandle}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-50"
                    placeholder="请输入处理意见"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">审计备注 *</label>
                  <textarea
                    rows={2}
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    disabled={!canHandle}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-50"
                    placeholder="请输入审计备注"
                  />
                </div>

                {(isPendingAudit || isUnderReview) && canHandle && (
                  <div>
                    <details>
                      <summary className="text-xs font-medium text-gray-600 cursor-pointer mb-1">退回补正（如需要）</summary>
                      <div className="mt-2 space-y-2">
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">异常原因（退回必填）</label>
                          <textarea
                            rows={2}
                            value={exceptionReason}
                            onChange={(e) => setExceptionReason(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                            placeholder="请输入异常原因"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">异常类型</label>
                          <select
                            value={exceptionType}
                            onChange={(e) => setExceptionType(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                          >
                            <option value="missing_material">缺材料</option>
                            <option value="insufficient_evidence">证据不足</option>
                            <option value="timeout">超时</option>
                            <option value="other">其他</option>
                          </select>
                        </div>
                      </div>
                    </details>
                  </div>
                )}
              </div>

              {canHandle && (
                <div className="mt-5 space-y-2">
                  {(isDraft || isPendingCorrection) && (
                    <button
                      onClick={() => doAction('submit')}
                      disabled={submitting}
                      className="w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                      {submitting ? '提交中...' : (isDraft ? '提交审核' : '重新提交审核')}
                    </button>
                  )}
                  {(isPendingAudit || isUnderReview) && (
                    <button
                      onClick={() => doAction('approve')}
                      disabled={submitting}
                      className="w-full px-4 py-2.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
                    >
                      {submitting ? '处理中...' : (isPendingAudit ? '审核通过（提交复核）' : '复核通过（归档办结）')}
                    </button>
                  )}
                  {isUnderReview && user.role === 'reviewer' && (
                    <button
                      onClick={() => doAction('archive')}
                      disabled={submitting}
                      className="w-full px-4 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                    >
                      直接归档办结
                    </button>
                  )}
                  {(isPendingAudit || isUnderReview) && (
                    <button
                      onClick={() => doAction('reject')}
                      disabled={submitting}
                      className="w-full px-4 py-2.5 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50"
                    >
                      退回补正
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 text-center">
              <div className="text-5xl mb-3">✅</div>
              <div className="text-green-700 font-medium mb-1">此单据已办结</div>
              <div className="text-xs text-gray-500">所有流程已完成</div>
            </div>
          )}

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <h3 className="font-bold text-gray-800 mb-3 text-sm">流程提示</h3>
            <div className="space-y-2 text-xs text-gray-600">
              <Step cur={order.status} status="pending_audit" idx={1} title="待审核" desc="登记员提交后，审核主管办理" />
              <Step cur={order.status} status="pending_correction" idx={2} title="待补正" desc="审核/复核退回补正" />
              <Step cur={order.status} status="under_review" idx={3} title="复核中" desc="审核通过后，复核负责人办理" />
              <Step cur={order.status} status="completed" idx={4} title="办结" desc="归档完成" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, span, highlight }) {
  return (
    <div className={span ? 'col-span-2' : ''}>
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className={`text-sm font-medium ${highlight ? 'text-red-600' : 'text-gray-800'}`}>
        {value || '-'}
      </div>
    </div>
  );
}

function Step({ cur, status, idx, title, desc }) {
  const isCur = cur === status;
  const isPast = (status === 'pending_audit' && (cur === 'pending_correction' || cur === 'under_review' || cur === 'completed'))
    || (status === 'pending_correction' && (cur === 'under_review' || cur === 'completed'))
    || (status === 'under_review' && cur === 'completed');
  return (
    <div className={`flex items-start gap-2 p-2 rounded ${isCur ? 'bg-blue-50' : ''}`}>
      <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
        isCur ? 'bg-blue-600 text-white' : isPast ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-500'
      }`}>
        {idx}
      </div>
      <div className="flex-1">
        <div className={`font-medium ${isCur ? 'text-blue-700' : 'text-gray-700'}`}>{title}</div>
        <div className="text-gray-400">{desc}</div>
      </div>
    </div>
  );
}
