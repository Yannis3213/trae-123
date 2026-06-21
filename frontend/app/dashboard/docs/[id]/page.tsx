'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  RefreshCw,
  FileText,
  Building2,
  Calendar,
  AlertTriangle,
  Paperclip,
  Trash2,
  Plus,
  Upload,
  FileEdit,
  CheckSquare,
  BookCheck,
  ShieldCheck,
  Clock,
  User,
  Link as LinkIcon,
  XCircle,
} from 'lucide-react';
import StatusBadge from '@/components/StatusBadge';
import WarningBadge from '@/components/WarningBadge';
import ProcessPanel, { type ProcessNodeKey } from '@/components/ProcessPanel';
import AuditTimeline from '@/components/AuditTimeline';
import CorrectModal, { type CorrectTarget } from '@/components/CorrectModal';
import { useRole } from '@/lib/role-context';
import {
  fetchDoc,
  adjustDoc,
  deptConfirmDoc,
  registerDoc,
  approveDoc,
  correctDoc,
  addAttachment,
  deleteAttachment,
} from '@/lib/api';
import type {
  DocumentDetailDTO,
  Attachment,
  RoleEnum,
  WarningStatus,
  StatusEnum,
} from '@/lib/types';
import {
  formatMoney,
  formatDate,
  formatDateShort,
  cn,
} from '@/lib/utils';

const nodeRoleMap: Record<ProcessNodeKey, RoleEnum> = {
  adjust: 'budget_adjuster',
  dept_confirm: 'dept_confirmer',
  register: 'registrar',
};

const nodeHighlightMap: Record<ProcessNodeKey, StatusEnum[]> = {
  adjust: ['submitted_pending_adjust'],
  dept_confirm: ['adjusted_pending_dept'],
  register: ['dept_confirmed_pending_register'],
};

const nodeActionMap: Record<ProcessNodeKey, string> = {
  adjust: 'adjust',
  dept_confirm: 'dept-confirm',
  register: 'register',
};

const nodeNameMap: Record<ProcessNodeKey, keyof DocumentDetailDTO> = {
  adjust: 'adjuster_name',
  dept_confirm: 'confirmer_name',
  register: 'registrar_name',
};

const nodeOpinionMap: Record<ProcessNodeKey, keyof DocumentDetailDTO> = {
  adjust: 'adjust_opinion',
  dept_confirm: 'dept_opinion',
  register: 'register_opinion',
};

const nodeEvidenceMap: Record<ProcessNodeKey, keyof DocumentDetailDTO> = {
  adjust: 'adjust_evidence',
  dept_confirm: 'dept_evidence',
  register: 'register_evidence',
};

const nodeExceptionMap: Record<ProcessNodeKey, keyof DocumentDetailDTO> = {
  adjust: 'adjust_exception',
  dept_confirm: 'dept_exception',
  register: 'register_exception',
};

export default function DocDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { currentRole } = useRole();
  const [doc, setDoc] = useState<DocumentDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [correctOpen, setCorrectOpen] = useState(false);
  const [attForm, setAttForm] = useState({
    filename: '',
    file_url: '',
    file_type: '其他',
  });
  const [attLoading, setAttLoading] = useState(false);
  const [approveLoading, setApproveLoading] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetchDoc(id);
      const full: DocumentDetailDTO = {
        ...res,
        attachments: res.attachments || [],
        audit_trails: res.audit_trails || [],
      };
      setDoc(full);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (!id) return null;

  const canOperateNode = (node: ProcessNodeKey): boolean => {
    if (!doc) return false;
    const roleOk =
      currentRole === nodeRoleMap[node] || currentRole === 'admin';
    const statusOk = nodeHighlightMap[node].includes(
      doc.status as StatusEnum
    );
    return roleOk && statusOk;
  };

  const isNodeDone = (node: ProcessNodeKey): boolean => {
    if (!doc) return false;
    return !!doc[nodeNameMap[node]];
  };

  const getNodeTime = (node: ProcessNodeKey): string | undefined => {
    if (!doc) return undefined;
    const action = nodeActionMap[node];
    const trail = doc.audit_trails?.find((t) => t.action === action);
    return trail?.created_at;
  };

  const handleAdjust = async (data: { opinion: string; evidence?: string; approve: boolean; exception?: string }) => {
    await adjustDoc(id, { opinion: data.opinion, evidence: data.evidence, approve: data.approve, exception: data.exception });
    load();
  };

  const handleDeptConfirm = async (data: { opinion: string; evidence?: string; approve: boolean; exception?: string }) => {
    await deptConfirmDoc(id, { opinion: data.opinion, evidence: data.evidence, approve: data.approve, exception: data.exception });
    load();
  };

  const handleRegister = async (data: { opinion: string; evidence?: string; approve: boolean; exception?: string }) => {
    await registerDoc(id, { opinion: data.opinion, evidence: data.evidence, approve: data.approve, exception: data.exception });
    load();
  };

  const handleApprove = async () => {
    if (!confirm('确认审批生效？审批后单据流程结束。')) return;
    setApproveLoading(true);
    try {
      await approveDoc(id);
      load();
    } catch (err: any) {
      alert(err.message || '审批失败');
    } finally {
      setApproveLoading(false);
    }
  };

  const handleCorrect = async (data: { action: string }) => {
    await correctDoc(id, data);
    setCorrectOpen(false);
    load();
  };

  const handleAddAttachment = async () => {
    if (!attForm.filename.trim() || !attForm.file_url.trim()) {
      alert('请填写文件名和URL');
      return;
    }
    setAttLoading(true);
    try {
      await addAttachment(id, {
        filename: attForm.filename.trim(),
        file_url: attForm.file_url.trim(),
        file_type: attForm.file_type,
      });
      setAttForm({ filename: '', file_url: '', file_type: '其他' });
      load();
    } catch (err: any) {
      alert(err.message || '添加附件失败');
    } finally {
      setAttLoading(false);
    }
  };

  const handleDeleteAttachment = async (attId: string) => {
    if (!confirm('确定删除该附件？')) return;
    try {
      await deleteAttachment(attId);
      load();
    } catch (err: any) {
      alert(err.message || '删除失败');
    }
  };

  const warning = doc
    ? (doc.warning_status as WarningStatus)
    : 'normal';

  const isRejected = doc?.status === 'rejected';
  const rejectNode: CorrectTarget | 'other' = doc
    ? doc.adjust_exception
      ? 'adjust'
      : doc.dept_exception
      ? 'dept_confirm'
      : doc.register_exception
      ? 'register'
      : 'other'
    : 'other';

  const showApproval =
    doc?.status === 'registered' && currentRole === 'admin';

  if (loading && !doc) {
    return (
      <div className="py-24 text-center text-gray-400">
        <RefreshCw className="h-8 w-8 mx-auto mb-3 animate-spin text-primary-500" />
        加载中...
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="py-24 text-center text-gray-400">
        未找到单据
        <div className="mt-4">
          <button
            onClick={() => router.back()}
            className="text-primary-600 hover:underline"
          >
            返回
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-primary-600 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          返回列表
        </button>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          刷新
        </button>
      </div>

      {isRejected && (
        <div className="bg-gradient-to-r from-red-500 to-orange-500 rounded-2xl shadow-lg overflow-hidden">
          <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-white">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <p className="font-bold text-lg">单据已被退回</p>
                <p className="text-sm text-white/80 mt-0.5">
                  请根据异常原因进行补正处理，将单据返回对应节点重新处理
                </p>
              </div>
            </div>
            <button
              onClick={() => setCorrectOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-red-600 rounded-xl font-semibold hover:shadow-lg transition-all shadow-sm"
            >
              <FileEdit className="h-4 w-4" />
              立即补正
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-primary-600 to-blue-600 px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-white">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-sm">
                <FileText className="h-3.5 w-3.5" />
                <span className="font-mono text-sm font-medium">
                  {doc.doc_no}
                </span>
              </div>
              <StatusBadge status={doc.status} size="md" />
              <WarningBadge warning={warning} size="md" />
            </div>
            <h1 className="text-2xl font-bold mt-3">{doc.title}</h1>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div className="text-center">
              <p className="text-white/70 text-xs">创建时间</p>
              <p className="font-medium">{formatDateShort(doc.created_at)}</p>
            </div>
            <div className="text-center">
              <p className="text-white/70 text-xs">到期日期</p>
              <p className="font-medium">{formatDateShort(doc.due_date)}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-6 border-b border-gray-50">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50/60">
            <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-gray-500">所属部门</p>
              <p className="font-semibold text-gray-900 truncate">
                {doc.department}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50/60">
            <div className="w-10 h-10 rounded-lg bg-gray-200 text-gray-600 flex items-center justify-center">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-gray-500">原预算金额</p>
              <p className="font-semibold text-gray-900 tabular-nums">
                {formatMoney(doc.original_budget)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50/60">
            <div
              className={cn(
                'w-10 h-10 rounded-lg flex items-center justify-center',
                doc.adjusted_amount >= 0
                  ? 'bg-green-100 text-green-600'
                  : 'bg-red-100 text-red-600'
              )}
            >
              <span className="text-lg font-bold">
                {doc.adjusted_amount >= 0 ? '+' : '-'}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-gray-500">调整金额</p>
              <p
                className={cn(
                  'font-semibold tabular-nums',
                  doc.adjusted_amount >= 0 ? 'text-green-600' : 'text-red-600'
                )}
              >
                {doc.adjusted_amount >= 0 ? '+' : ''}
                {formatMoney(doc.adjusted_amount)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50/60">
            <div className="w-10 h-10 rounded-lg bg-primary-100 text-primary-600 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-gray-500">调整后预算</p>
              <p className="font-semibold text-gray-900 tabular-nums">
                {formatMoney(doc.original_budget + doc.adjusted_amount)}
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 border-b border-gray-50">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            调整原因
          </p>
          <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">
            {doc.reason}
          </p>
        </div>

        <div className="p-6 border-b border-gray-50">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            处理人员信息
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                {
                  key: 'adjust' as ProcessNodeKey,
                  label: '预算调整员',
                  icon: FileEdit,
                },
                {
                  key: 'dept_confirm' as ProcessNodeKey,
                  label: '部门确认人',
                  icon: CheckSquare,
                },
                {
                  key: 'register' as ProcessNodeKey,
                  label: '登记员',
                  icon: BookCheck,
                },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const name = doc[nodeNameMap[key]];
              const time = getNodeTime(key);
              const done = isNodeDone(key);
              return (
                <div
                  key={key}
                  className={cn(
                    'rounded-xl p-4 border',
                    done
                      ? 'bg-green-50/40 border-green-100'
                      : canOperateNode(key)
                      ? 'bg-primary-50/60 border-primary-200 ring-2 ring-primary-100'
                      : 'bg-gray-50/50 border-gray-100'
                  )}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Icon
                      className={cn(
                        'h-4 w-4',
                        done
                          ? 'text-green-600'
                          : canOperateNode(key)
                          ? 'text-primary-600'
                          : 'text-gray-400'
                      )}
                    />
                    <p className="text-xs font-medium text-gray-600">{label}</p>
                  </div>
                  {done ? (
                    <>
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-green-100 text-green-600 flex items-center justify-center text-xs font-bold">
                          {(name as string).charAt(0)}
                        </div>
                        <span className="font-semibold text-gray-900">
                          {name as string}
                        </span>
                      </div>
                      {time && (
                        <div className="flex items-center gap-1 mt-1.5 text-xs text-gray-500">
                          <Clock className="h-3 w-3" />
                          {formatDate(time)}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <User className="h-3 w-3" />
                      {canOperateNode(key) ? '待您处理' : '等待前序节点'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <ProcessPanel
            nodeKey="adjust"
            title="预算调整"
            requiredRole="budget_adjuster"
            canOperate={canOperateNode('adjust')}
            operatorName={doc[nodeNameMap['adjust']] as string | undefined}
            operatedAt={getNodeTime('adjust')}
            opinion={doc[nodeOpinionMap['adjust']] as string | undefined}
            evidence={doc[nodeEvidenceMap['adjust']] as string | undefined}
            exception={doc[nodeExceptionMap['adjust']] as string | undefined}
            showCorrect={isRejected && !!doc.adjust_exception}
            onCorrect={() => {
              setCorrectOpen(true);
            }}
            onSubmit={handleAdjust}
            highlighted={nodeHighlightMap['adjust'].includes(
              doc.status as StatusEnum
            )}
          />

          <ProcessPanel
            nodeKey="dept_confirm"
            title="部门确认"
            requiredRole="dept_confirmer"
            canOperate={canOperateNode('dept_confirm')}
            operatorName={doc[nodeNameMap['dept_confirm']] as string | undefined}
            operatedAt={getNodeTime('dept_confirm')}
            opinion={doc[nodeOpinionMap['dept_confirm']] as string | undefined}
            evidence={doc[nodeEvidenceMap['dept_confirm']] as string | undefined}
            exception={doc[nodeExceptionMap['dept_confirm']] as string | undefined}
            showCorrect={isRejected && !!doc.dept_exception}
            onCorrect={() => {
              setCorrectOpen(true);
            }}
            onSubmit={handleDeptConfirm}
            highlighted={nodeHighlightMap['dept_confirm'].includes(
              doc.status as StatusEnum
            )}
          />

          <ProcessPanel
            nodeKey="register"
            title="登记"
            requiredRole="registrar"
            canOperate={canOperateNode('register')}
            operatorName={doc[nodeNameMap['register']] as string | undefined}
            operatedAt={getNodeTime('register')}
            opinion={doc[nodeOpinionMap['register']] as string | undefined}
            evidence={doc[nodeEvidenceMap['register']] as string | undefined}
            exception={doc[nodeExceptionMap['register']] as string | undefined}
            showCorrect={isRejected && !!doc.register_exception}
            onCorrect={() => {
              setCorrectOpen(true);
            }}
            onSubmit={handleRegister}
            highlighted={nodeHighlightMap['register'].includes(
              doc.status as StatusEnum
            )}
          />

          {showApproval && (
            <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-2xl border-2 border-green-200 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 text-white flex items-center justify-center shadow-sm">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 text-lg">审批生效</h3>
                    <p className="text-sm text-gray-600 mt-0.5">
                      登记已完成，管理员进行最终审批，审批后流程正式结束
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleApprove}
                  disabled={approveLoading}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl font-semibold hover:shadow-lg transition-all shadow-sm disabled:opacity-50"
                >
                  <ShieldCheck className="h-5 w-5" />
                  {approveLoading ? '审批中...' : '确认审批生效'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <Paperclip className="h-4 w-4 text-primary-600" />
                附件管理
              </h3>
              <span className="text-xs text-gray-400">
                {doc.attachments.length} 个
              </span>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-1 gap-2 bg-gray-50/60 rounded-xl p-3 border border-gray-100">
                <input
                  value={attForm.filename}
                  onChange={(e) =>
                    setAttForm({ ...attForm, filename: e.target.value })
                  }
                  placeholder="文件名（如：预算说明.pdf）"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                />
                <input
                  value={attForm.file_url}
                  onChange={(e) =>
                    setAttForm({ ...attForm, file_url: e.target.value })
                  }
                  placeholder="文件链接 URL"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                />
                <select
                  value={attForm.file_type}
                  onChange={(e) =>
                    setAttForm({ ...attForm, file_type: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                >
                  <option>PDF</option>
                  <option>Word</option>
                  <option>Excel</option>
                  <option>图片</option>
                  <option>其他</option>
                </select>
                <button
                  onClick={handleAddAttachment}
                  disabled={attLoading}
                  className="inline-flex items-center justify-center gap-1.5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  {attLoading ? '上传中...' : '添加附件'}
                </button>
              </div>

              <div className="space-y-2 pt-1">
                {doc.attachments.length === 0 && (
                  <div className="py-6 text-center text-xs text-gray-400">
                    暂无附件
                  </div>
                )}
                {doc.attachments.map((a: Attachment) => (
                  <div
                    key={a.id}
                    className="group flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:border-primary-200 hover:bg-primary-50/40 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-primary-100 text-primary-600 flex items-center justify-center flex-shrink-0">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {a.filename}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
                          {a.file_type}
                        </span>
                        <a
                          href={a.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-primary-600 hover:underline inline-flex items-center gap-0.5 truncate"
                        >
                          <LinkIcon className="h-3 w-3" />
                          打开
                        </a>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteAttachment(a.id)}
                      className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary-600" />
                处理时间轴
              </h3>
            </div>
            <div className="p-5">
              <AuditTimeline trails={doc.audit_trails || []} />
            </div>
          </div>
        </div>
      </div>

      <CorrectModal
        open={correctOpen}
        onClose={() => setCorrectOpen(false)}
        docId={id}
        rejectNode={rejectNode}
        onConfirm={handleCorrect}
      />
    </div>
  );
}
