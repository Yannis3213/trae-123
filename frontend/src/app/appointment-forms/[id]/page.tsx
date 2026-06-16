'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  AppointmentForm,
  AuditTrail,
  FormDetailResponse,
  User,
  STATUS_LABELS,
  PRIORITY_LABELS,
  ROLE_LABELS,
  computeExpiryStatus,
  parseJSONField,
} from '@/lib/types';
import AuthLayout from '@/components/AuthLayout';
import StatusBadge from '@/components/StatusBadge';
import ExpiryBadge from '@/components/ExpiryBadge';
import ConfirmDialog from '@/components/ConfirmDialog';

interface AttachmentItem {
  name: string;
  url: string;
}

export default function AppointmentFormDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [form, setForm] = useState<AppointmentForm | null>(null);
  const [logs, setLogs] = useState<AuditTrail[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [missingReason, setMissingReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actionType, setActionType] = useState<'sign' | 'return' | 'confirm' | 'resubmit' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) setUser(JSON.parse(userStr));
  }, []);

  useEffect(() => {
    loadData();
  }, [id]);

  async function loadData() {
    setLoading(true);
    try {
      const res = await api.get<FormDetailResponse>(`/api/appointment-forms/${id}`);
      setForm(res.form);
      setLogs(res.audit_trails || []);
    } catch {
      setError('加载失败');
    } finally {
      setLoading(false);
    }
  }

  const handleAction = async () => {
    if (!actionType || !form) return;
    setError('');
    try {
      const toStatusMap: Record<string, string> = {
        sign: 'signed',
        return: 'exception_return',
        confirm: 'confirmed',
        resubmit: 'pending_sign',
      };
      const body: Record<string, unknown> = {
        to_status: toStatusMap[actionType],
        version: form.version,
      };
      if (actionType === 'return') {
        body.return_reason = returnReason;
      }
      if (actionType === 'resubmit' && missingReason) {
        body.return_reason = missingReason;
      }
      await api.put(`/api/appointment-forms/${id}/status`, body);
      setConfirmOpen(false);
      setActionType(null);
      setReturnReason('');
      setMissingReason('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
      setConfirmOpen(false);
    }
  };

  const canSign = user?.role === 'approval_officer' && form?.status === 'pending_sign';
  const canReturn = user?.role === 'approval_officer' && form?.status === 'pending_sign';
  const canConfirm = user?.role === 'hall_manager' && form?.status === 'signed';
  const canResubmit = user?.role === 'window_clerk' && form?.status === 'exception_return';

  if (loading) {
    return (
      <AuthLayout>
        <div className="p-12 text-center text-gray-500">加载中...</div>
      </AuthLayout>
    );
  }

  if (!form) {
    return (
      <AuthLayout>
        <div className="p-12 text-center text-gray-500">
          {error || '未找到该办理单'}
        </div>
      </AuthLayout>
    );
  }

  const expiry = computeExpiryStatus(form.deadline);
  const tags = parseJSONField<string[]>(form.exception_tags, []);
  const attachments = parseJSONField<AttachmentItem[]>(form.attachments, []);

  return (
    <AuthLayout>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link
            href="/appointment-forms"
            className="text-sm text-[#2b6cb0] hover:underline"
          >
            ← 返回列表
          </Link>
          <h2 className="text-xl font-semibold text-gray-900">
            办理单详情 - {form.ticket_number}
          </h2>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-base font-semibold text-gray-900 mb-4">基本信息</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-500">取号：</span>
                  <span className="font-mono text-[#1a365d] font-medium">{form.ticket_number}</span>
                </div>
                <div>
                  <span className="text-gray-500">状态：</span>
                  <StatusBadge status={form.status} />
                </div>
                <div>
                  <span className="text-gray-500">优先级：</span>
                  <span className="font-medium">{PRIORITY_LABELS[form.priority]}</span>
                </div>
                <div>
                  <span className="text-gray-500">责任人：</span>
                  <span>{form.responsible_person}</span>
                </div>
                <div>
                  <span className="text-gray-500">当前处理人：</span>
                  <span>{form.current_handler}</span>
                </div>
                <div>
                  <span className="text-gray-500">窗口号：</span>
                  <span>{form.window_number}</span>
                </div>
                <div>
                  <span className="text-gray-500">截止时间：</span>
                  <span>{new Date(form.deadline).toLocaleString('zh-CN')}</span>
                </div>
                <div>
                  <span className="text-gray-500">到期状态：</span>
                  <ExpiryBadge status={expiry} />
                </div>
                {tags.length > 0 && (
                  <div className="col-span-2">
                    <span className="text-gray-500">异常标签：</span>
                    <div className="inline-flex gap-1 ml-1">
                      {tags.map((tag) => (
                        <span key={tag} className="inline-block px-1.5 py-0.5 text-xs bg-orange-100 text-orange-700 rounded">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {attachments.length > 0 && (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-base font-semibold text-gray-900 mb-4">附件列表</h3>
                <div className="space-y-2">
                  {attachments.map((att, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <span className="text-sm text-gray-700">{att.name || att.url}</span>
                      {att.url && (
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#2b6cb0] hover:underline"
                        >
                          下载
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {form.processing_result && (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-base font-semibold text-gray-900 mb-4">处理结果</h3>
                <p className="text-sm text-gray-700">{form.processing_result}</p>
              </div>
            )}

            {form.return_reason && (
              <div className="bg-white rounded-lg border border-red-200 p-6">
                <h3 className="text-base font-semibold text-red-700 mb-4">退回原因</h3>
                <p className="text-sm text-red-600">{form.return_reason}</p>
              </div>
            )}

            {form.missing_evidence_reason && (
              <div className="bg-white rounded-lg border border-yellow-200 p-6">
                <h3 className="text-base font-semibold text-yellow-700 mb-4">缺超时提醒证据原因说明</h3>
                <p className="text-sm text-yellow-700">{form.missing_evidence_reason}</p>
              </div>
            )}

            {form.audit_remarks && (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h3 className="text-base font-semibold text-gray-900 mb-4">审计备注</h3>
                <p className="text-sm text-gray-700">{form.audit_remarks}</p>
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-base font-semibold text-gray-900 mb-4">操作</h3>
              <div className="space-y-3">
                {canSign && (
                  <button
                    onClick={() => { setActionType('sign'); setConfirmOpen(true); }}
                    className="w-full py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    签收
                  </button>
                )}
                {canReturn && (
                  <div className="space-y-2">
                    <textarea
                      placeholder="请输入退回原因（必填）"
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
                      rows={3}
                    />
                    <button
                      onClick={() => { setActionType('return'); setConfirmOpen(true); }}
                      disabled={!returnReason.trim()}
                      className="w-full py-2 text-sm bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 transition-colors disabled:opacity-50"
                    >
                      退回
                    </button>
                  </div>
                )}
                {canConfirm && (
                  <button
                    onClick={() => { setActionType('confirm'); setConfirmOpen(true); }}
                    className="w-full py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                  >
                    确认
                  </button>
                )}
                {canResubmit && (
                  <div className="space-y-2">
                    <textarea
                      placeholder="缺超时提醒证据原因说明（必填）"
                      value={missingReason}
                      onChange={(e) => setMissingReason(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
                      rows={3}
                    />
                    <button
                      onClick={() => { setActionType('resubmit'); setConfirmOpen(true); }}
                      disabled={!missingReason.trim()}
                      className="w-full py-2 text-sm bg-[#1a365d] text-white rounded-lg hover:bg-[#2b6cb0] transition-colors disabled:opacity-50"
                    >
                      重新提交
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-base font-semibold text-gray-900 mb-4">审计轨迹</h3>
              <div className="space-y-4">
                {logs.map((log) => (
                  <div key={log.id} className="relative pl-6 pb-4 border-l-2 border-gray-200 last:border-l-0 last:pb-0">
                    <div className="absolute left-[-5px] top-0 w-2 h-2 bg-[#2b6cb0] rounded-full" />
                    <div className="text-sm">
                      <p className="font-medium text-gray-900">{log.action}</p>
                      <p className="text-gray-500 text-xs mt-1">
                        {log.operator} ({ROLE_LABELS[log.operator_role as keyof typeof ROLE_LABELS] || log.operator_role}) · {new Date(log.created_at).toLocaleString('zh-CN')}
                      </p>
                      {log.from_status && log.to_status && (
                        <p className="text-xs text-gray-400 mt-1">
                          {STATUS_LABELS[log.from_status as keyof typeof STATUS_LABELS] || log.from_status} → {STATUS_LABELS[log.to_status as keyof typeof STATUS_LABELS] || log.to_status}
                        </p>
                      )}
                      {log.remarks && (
                        <p className="text-xs text-gray-500 mt-1">{log.remarks}</p>
                      )}
                    </div>
                  </div>
                ))}
                {logs.length === 0 && (
                  <p className="text-sm text-gray-400">暂无记录</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="操作确认"
        message="确认执行此操作？"
        onConfirm={handleAction}
        onCancel={() => {
          setConfirmOpen(false);
          setActionType(null);
        }}
      />
    </AuthLayout>
  );
}
