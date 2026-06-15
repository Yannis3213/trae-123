import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Tag,
  FileText,
  Paperclip,
  CheckCircle,
  XCircle,
  Plus,
  Trash2,
  MessageSquare,
  AlertTriangle,
} from 'lucide-react';
import { useDeclarationStore } from '@/store/declarationStore';
import { useAuthStore } from '@/store/authStore';
import {
  STATUS_MAP,
  OVERDUE_MAP,
  getStatusColor,
  getOverdueColor,
  getDeadlineText,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

export default function DeclarationDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { currentDetail, detailLoading, fetchDetail, changeStatus, addAttachment, deleteAttachment, addAuditNote, addToast } =
    useDeclarationStore();
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [remark, setRemark] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [showAttachForm, setShowAttachForm] = useState(false);
  const [attachForm, setAttachForm] = useState({ file_name: '', file_type: '', file_size: 0, category: '' });

  const declId = id || '';

  useEffect(() => {
    if (declId) fetchDetail(declId as any);
  }, [declId]);

  if (detailLoading || !currentDetail) {
    return (
      <div className="p-6">
        <div className="card animate-pulse h-96" />
      </div>
    );
  }

  const d = currentDetail;
  const requiredList: string[] = Array.isArray(d.required_attachments) ? d.required_attachments : (d.required_attachments ? (d.required_attachments as string).split(',').map((s: string) => s.trim()) : []);
  const attachedCategories = (d.attachments || []).map((a) => a.category);
  const missingAttachments = requiredList.filter((r) => !attachedCategories.includes(r));

  const handleChangeStatus = async (toStatus: string) => {
    try {
      await changeStatus(declId as any, { toStatus, version: d.version, remark });
      setRemark('');
    } catch (e: any) {
      addToast('error', e.message || '操作失败');
    }
  };

  const handleReturn = async () => {
    if (!returnReason.trim()) {
      addToast('error', '请填写退回原因');
      return;
    }
    try {
      const targetStatus = d.status === 'reviewed' ? 'returned' : 'pending';
      await changeStatus(declId as any, { toStatus: targetStatus, version: d.version, reason: returnReason });
      setShowReturnModal(false);
      setReturnReason('');
    } catch (e: any) {
      addToast('error', e.message || '操作失败');
    }
  };

  const handleAddNote = async () => {
    if (!noteContent.trim()) return;
    try {
      await addAuditNote(declId, noteContent);
      setNoteContent('');
    } catch (e: any) {
      addToast('error', e.message || '添加备注失败');
    }
  };

  const handleAddAttachment = async () => {
    if (!attachForm.file_name || !attachForm.category) {
      addToast('error', '请填写附件信息');
      return;
    }
    try {
      await addAttachment({ declaration_id: declId as any, ...attachForm, file_size: attachForm.file_size || 0 });
      setShowAttachForm(false);
      setAttachForm({ file_name: '', file_type: '', file_size: 0, category: '' });
    } catch (e: any) {
      addToast('error', e.message || '添加附件失败');
    }
  };

  const renderActions = () => {
    if (!user) return null;
    const { role } = user;

    if (role === 'transaction_specialist' && d.status === 'pending') {
      return (
        <button onClick={() => handleChangeStatus('transferred')} className="btn-primary flex items-center gap-2">
          <CheckCircle className="w-4 h-4" />
          认领
        </button>
      );
    }
    if (role === 'transaction_specialist' && d.status === 'transferred') {
      return (
        <button onClick={() => handleChangeStatus('processing')} className="btn-primary flex items-center gap-2">
          <CheckCircle className="w-4 h-4" />
          开始处理
        </button>
      );
    }
    if (role === 'transaction_specialist' && d.status === 'processing') {
      const disabled = !d.has_all_attachments;
      return (
        <div className="flex gap-3">
          <button
            onClick={() => !disabled && setShowSubmitModal(true)}
            disabled={disabled}
            className={cn('btn-primary flex items-center gap-2', disabled && 'opacity-50 cursor-not-allowed')}
            title={disabled ? `缺少附件: ${missingAttachments.join(', ')}` : ''}
          >
            <CheckCircle className="w-4 h-4" />
            提交复核
          </button>
        </div>
      );
    }
    if (role === 'risk_manager' && d.status === 'reviewed') {
      return (
        <div className="flex gap-3">
          <button onClick={() => handleChangeStatus('archived')} className="btn-primary flex items-center gap-2">
            <CheckCircle className="w-4 h-4" />
            归档
          </button>
          <button onClick={() => setShowReturnModal(true)} className="btn-danger flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            退回补正
          </button>
        </div>
      );
    }
    if ((role === 'customer_manager' || role === 'risk_manager') && d.status === 'processing') {
      return (
        <button onClick={() => setShowReturnModal(true)} className="btn-danger flex items-center gap-2">
          <XCircle className="w-4 h-4" />
          退回补正
        </button>
      );
    }
    return null;
  };

  const actions = renderActions();

  return (
    <div className={cn('p-6', actions ? 'pb-24' : '')}>
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1 text-gray-500 hover:text-primary mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        返回列表
      </button>

      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <h2 className="text-2xl font-bold text-primary">{d.serial_no}</h2>
        <span className={cn('badge', getStatusColor(d.status))}>{STATUS_MAP[d.status]}</span>
        <span className={cn('badge', getOverdueColor(d.overdue_level))}>{OVERDUE_MAP[d.overdue_level]}</span>
        {d.has_all_attachments ? (
          <span className="badge bg-green-50 text-green-600 flex items-center gap-1">
            <CheckCircle className="w-3 h-3" />
            附件齐全
          </span>
        ) : (
          <span className="badge bg-red-50 text-red-600 flex items-center gap-1">
            <XCircle className="w-3 h-3" />
            附件缺失
          </span>
        )}
      </div>

      {d.overdue_level === 'overdue' && d.assignee_name && (
        <div className="card mb-6 border-l-4 border-l-red-500 bg-red-50">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500" />
            <div>
              <p className="font-medium text-red-800">逾期提醒</p>
              <p className="text-sm text-red-600">到期责任人: <span className="font-medium">{d.assignee_name}</span></p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="card">
            <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              基本信息
            </h3>
            <dl className="space-y-2 text-sm">
              <div className="flex"><dt className="w-24 text-gray-500">标题</dt><dd>{d.title}</dd></div>
              <div className="flex"><dt className="w-24 text-gray-500">类型</dt><dd><span className="badge bg-blue-50 text-blue-600">{d.type}</span></dd></div>
              <div className="flex">
                <dt className="w-24 text-gray-500">截止日期</dt>
                <dd className="flex items-center gap-2">
                  {d.deadline}
                  <span className="text-xs text-gray-400">{getDeadlineText(d.deadline, d.overdue_level)}</span>
                </dd>
              </div>
              <div className="flex"><dt className="w-24 text-gray-500">创建人</dt><dd>{d.creator_name}</dd></div>
              <div className="flex"><dt className="w-24 text-gray-500">处理人</dt><dd>{d.assignee_name || '未分派'}</dd></div>
              <div className="flex"><dt className="w-24 text-gray-500">版本</dt><dd>v{d.version}</dd></div>
              <div className="flex"><dt className="w-24 text-gray-500">创建时间</dt><dd>{d.created_at}</dd></div>
            </dl>
          </div>

          <div className="card">
            <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
              <Tag className="w-4 h-4 text-primary" />
              必要附件
            </h3>
            {requiredList.length > 0 ? (
              <ul className="space-y-1">
                {requiredList.map((r, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    {attachedCategories.includes(r) ? (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-400" />
                    )}
                    {r}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">无必要附件要求</p>
            )}
          </div>

          <div className="card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-gray-800 flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-primary" />
                附件列表
              </h3>
              <button onClick={() => setShowAttachForm(true)} className="text-primary text-sm hover:underline flex items-center gap-1">
                <Plus className="w-3 h-3" />
                添加
              </button>
            </div>
            {(d.attachments || []).length > 0 ? (
              <ul className="space-y-2">
                {d.attachments!.map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-2 rounded">
                    <div>
                      <span className="font-medium">{a.file_name}</span>
                      <span className="ml-2 text-gray-400 text-xs">{a.category}</span>
                    </div>
                    <button
                      onClick={() => deleteAttachment(a.id)}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">暂无附件</p>
            )}
          </div>

          {showAttachForm && (
            <div className="card border-primary">
              <h4 className="font-medium mb-2">添加附件</h4>
              <div className="space-y-2">
                <input
                  placeholder="文件名"
                  value={attachForm.file_name}
                  onChange={(e) => setAttachForm({ ...attachForm, file_name: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary"
                />
                <input
                  placeholder="文件类型"
                  value={attachForm.file_type}
                  onChange={(e) => setAttachForm({ ...attachForm, file_type: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary"
                />
                <input
                  placeholder="文件大小（字节）"
                  type="number"
                  value={attachForm.file_size || ''}
                  onChange={(e) => setAttachForm({ ...attachForm, file_size: Number(e.target.value) })}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary"
                />
                <select
                  value={attachForm.category}
                  onChange={(e) => setAttachForm({ ...attachForm, category: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary"
                >
                  <option value="">选择分类</option>
                  {requiredList.map((r, i) => <option key={i} value={r}>{r}</option>)}
                  <option value="其他">其他</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 mt-3">
                <button onClick={() => setShowAttachForm(false)} className="btn-outline text-sm py-1.5">取消</button>
                <button onClick={handleAddAttachment} className="btn-primary text-sm py-1.5">添加</button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card">
            <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              处理记录
            </h3>
            {(d.process_records || []).length > 0 ? (
              <div className="space-y-3">
                {d.process_records!.map((r) => (
                  <div key={r.id} className="flex gap-3 text-sm">
                    <div className="w-2 h-2 rounded-full bg-primary mt-1.5 flex-shrink-0" />
                    <div>
                      <p className="text-gray-800">
                        <span className="font-medium">{r.operator_name}</span>
                        <span className="mx-1 text-gray-400">操作:</span>
                        {STATUS_MAP[r.from_status] || r.from_status} → {STATUS_MAP[r.to_status] || r.to_status}
                      </p>
                      {r.remark && <p className="text-gray-500 text-xs mt-0.5">{r.remark}</p>}
                      <p className="text-gray-400 text-xs">{r.created_at}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-400">暂无处理记录</p>
            )}
          </div>

          <div className="card">
            <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-500" />
              审核备注
            </h3>
            {(d.audit_notes || []).length > 0 ? (
              <div className="space-y-2">
                {d.audit_notes!.map((n) => (
                  <div key={n.id} className="bg-blue-50 border border-blue-100 rounded-lg p-3 text-sm">
                    <p className="font-medium text-blue-800">{n.author_name}</p>
                    <p className="text-blue-700 mt-1">{n.content}</p>
                    <p className="text-blue-400 text-xs mt-1">{n.created_at}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-400">暂无备注</p>
            )}
            <div className="mt-3 flex gap-2">
              <input
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="添加审核备注..."
                className="flex-1 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:border-primary"
              />
              <button onClick={handleAddNote} className="btn-outline text-sm py-1.5">添加</button>
            </div>
          </div>

          {(d.exception_reasons || []).length > 0 && (
            <div className="card">
              <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2">
                <XCircle className="w-4 h-4 text-red-500" />
                退回原因
              </h3>
              <div className="space-y-2">
                {d.exception_reasons!.map((e) => (
                  <div key={e.id} className="bg-red-50 border border-red-100 rounded-lg p-3 text-sm">
                    <p className="font-medium text-red-800">{(e as any).recorder_name || (e as any).operator_name}</p>
                    <p className="text-red-700 mt-1">{e.reason}</p>
                    <p className="text-red-400 text-xs mt-1">{(e as any).recorded_at || (e as any).created_at}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {actions && (
        <div className="fixed bottom-0 left-60 right-0 bg-white border-t shadow-lg px-6 py-4 flex items-center gap-4 z-40">
          {actions}
          <span className="text-sm text-gray-400">当前版本: v{d.version}</span>
        </div>
      )}

      {showReturnModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">退回补正</h3>
            <textarea
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="请填写退回原因..."
              className="w-full px-3 py-2 border rounded-lg h-32 resize-none focus:outline-none focus:border-primary"
            />
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => setShowReturnModal(false)} className="btn-outline">取消</button>
              <button onClick={handleReturn} className="btn-danger">确认退回</button>
            </div>
          </div>
        </div>
      )}

      {showSubmitModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">提交复核</h3>
            {!d.has_all_attachments ? (
              <div className="mb-4 p-3 bg-red-50 border border-red-100 rounded-lg text-sm text-red-700">
                <p className="font-medium">缺少必要附件:</p>
                <ul className="mt-1 list-disc list-inside">
                  {missingAttachments.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              </div>
            ) : (
              <p className="text-gray-600 mb-4">确认提交复核？所有必要附件已齐备。</p>
            )}
            <div className="flex justify-end gap-3">
              <button onClick={() => setShowSubmitModal(false)} className="btn-outline">取消</button>
              <button
                onClick={() => { handleChangeStatus('reviewed'); setShowSubmitModal(false); }}
                className="btn-primary"
                disabled={!d.has_all_attachments}
              >
                确认提交
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
