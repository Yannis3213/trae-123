import { useEffect, useState } from 'react';
import { useComplaintStore, type ComplaintStatus, type ComplaintStage } from '@/stores/complaint';
import { useAuthStore } from '@/stores/auth';
import {
  ArrowLeft, Send, ArrowLeftCircle, Edit3, RotateCcw,
  ChevronRight, CheckCircle, Clock, AlertTriangle, Paperclip,
  Upload, User, FileText, Shield, CheckCheck, Loader2, MessageSquare
} from 'lucide-react';

const statusMap: Record<ComplaintStatus, { label: string; badgeClass: string }> = {
  pending_submit: { label: '待提交', badgeClass: 'badge-draft' },
  submitted: { label: '已提交', badgeClass: 'badge-submitted' },
  returned: { label: '已退回', badgeClass: 'badge-returned' },
  resubmitted: { label: '重新提交', badgeClass: 'badge-resubmitted' },
  completed: { label: '已完成', badgeClass: 'badge-completed' },
};

const stageMap: Record<ComplaintStage, string> = {
  complaint_acceptance: '投诉受理',
  liability_determination: '责任认定',
  return_visit_closure: '回访销项',
};

const stageOrder: ComplaintStage[] = ['complaint_acceptance', 'liability_determination', 'return_visit_closure'];

const roleLabelMap: Record<string, string> = {
  customer_manager: '客户经理',
  operations_supervisor: '运营主管',
  branch_manager: '支行行长',
};

const satisfactionOptions = ['非常满意', '满意', '一般', '不满意'];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

interface Props {
  id: string;
}

export default function ComplaintDetail({ id }: Props) {
  const {
    detail, detailLoading,
    fetchComplaintDetail, submitComplaint, returnComplaint,
    correctComplaint, resubmitComplaint, approveToNextStage, completeComplaint,
    updateLiabilityDetermination, updateReturnVisit, addAuditNote, uploadAttachment,
  } = useComplaintStore();

  const user = useAuthStore((s) => s.user);
  const { restoreSession } = useAuthStore();
  const [returnReason, setReturnReason] = useState('');
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [correctData, setCorrectData] = useState<{ complaintContent?: string; customerPhone?: string }>({});
  const [showCorrectModal, setShowCorrectModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);
  const [liabilityData, setLiabilityData] = useState({
    responsiblePerson: '',
    responsibilityResult: '',
    rectificationPlan: '',
  });
  const [visitData, setVisitData] = useState({
    visitResult: '',
    visitSatisfaction: '',
  });
  const [auditNoteContent, setAuditNoteContent] = useState('');
  const [addingNoteLoading, setAddingNoteLoading] = useState(false);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  useEffect(() => {
    if (!localStorage.getItem('token')) {
      window.location.href = '/login';
      return;
    }
    fetchComplaintDetail(id);
  }, [id, fetchComplaintDetail]);

  useEffect(() => {
    if (detail) {
      setCorrectData({
        complaintContent: detail.complaintContent,
        customerPhone: detail.customerPhone,
      });
      setLiabilityData({
        responsiblePerson: detail.responsiblePerson || '',
        responsibilityResult: detail.responsibilityResult || '',
        rectificationPlan: detail.rectificationPlan || '',
      });
      setVisitData({
        visitResult: detail.visitResult || '',
        visitSatisfaction: detail.visitSatisfaction || '',
      });
    }
  }, [detail]);

  if (detailLoading || !detail) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="inline-block w-6 h-6 border-2 border-gray-300 border-t-primary-600 rounded-full animate-spin" />
        <span className="ml-3 text-gray-400">加载中...</span>
      </div>
    );
  }

  const currentStageIndex = stageOrder.indexOf(detail.stage);
  const isCustomerManager = user?.role === 'customer_manager';
  const isOpsSupervisor = user?.role === 'operations_supervisor';
  const isBranchManager = user?.role === 'branch_manager';

  const canSubmit = isCustomerManager && detail.status === 'pending_submit';
  const canReturn = ['submitted', 'resubmitted'].includes(detail.status) && (
    (detail.stage === 'complaint_acceptance' && isOpsSupervisor) ||
    (detail.stage === 'liability_determination' && isOpsSupervisor) ||
    (detail.stage === 'return_visit_closure' && isBranchManager)
  );
  const canCorrect = isCustomerManager && detail.status === 'returned';
  const canResubmit = isCustomerManager && detail.status === 'returned';
  const canShowUpload = isCustomerManager && (detail.status === 'pending_submit' || detail.status === 'returned');

  const hasLiabilityInfo = detail.responsiblePerson && detail.responsibilityResult && detail.rectificationPlan
    ? detail.responsiblePerson.trim() !== '' &&
      detail.responsibilityResult.trim() !== '' &&
      detail.rectificationPlan.trim() !== ''
    : false;

  const canApprove = ['submitted', 'resubmitted'].includes(detail.status) && (
    (detail.stage === 'complaint_acceptance' && isOpsSupervisor) ||
    (detail.stage === 'liability_determination' && isBranchManager && hasLiabilityInfo)
  );

  const hasVisitInfo = detail.visitResult && detail.visitSatisfaction
    ? detail.visitResult.trim() !== '' && detail.visitSatisfaction.trim() !== ''
    : false;

  const canComplete = detail.stage === 'return_visit_closure' && isBranchManager &&
    ['submitted', 'resubmitted'].includes(detail.status) && hasVisitInfo;

  const canSaveLiability = isOpsSupervisor && detail.stage === 'liability_determination' &&
    ['submitted', 'resubmitted'].includes(detail.status);

  const canSaveVisit = isBranchManager && detail.stage === 'return_visit_closure' &&
    ['submitted', 'resubmitted'].includes(detail.status);

  const liabilityAllEmpty = liabilityData.responsiblePerson.trim() === '' &&
    liabilityData.responsibilityResult.trim() === '' &&
    liabilityData.rectificationPlan.trim() === '';

  const visitAllEmpty = visitData.visitResult.trim() === '' || visitData.visitSatisfaction.trim() === '';

  const handleAction = async (action: () => Promise<void>) => {
    setActionLoading(true);
    try {
      await action();
    } catch (e: any) {
      alert(e.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReturn = async () => {
    if (!returnReason.trim()) {
      alert('请填写退回原因');
      return;
    }
    await handleAction(() => returnComplaint(id, returnReason));
    setShowReturnModal(false);
    setReturnReason('');
  };

  const handleCorrect = async () => {
    await handleAction(() => correctComplaint(id, correctData));
    setShowCorrectModal(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingAttachments(true);
    try {
      for (let i = 0; i < files.length; i++) {
        await uploadAttachment(id, files[i]);
      }
    } catch (e: any) {
      alert(e.message || '上传附件失败');
    } finally {
      setUploadingAttachments(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSaveLiability = async () => {
    if (liabilityAllEmpty) {
      alert('请至少填写一个字段');
      return;
    }
    await handleAction(() => updateLiabilityDetermination(id, liabilityData));
    alert('责任认定保存成功');
  };

  const handleSaveVisit = async () => {
    if (visitAllEmpty) {
      alert('请填写完整的回访信息');
      return;
    }
    await handleAction(() => updateReturnVisit(id, visitData));
    alert('回访信息保存成功');
  };

  const handleAddAuditNote = async () => {
    const content = auditNoteContent.trim();
    if (!content) {
      alert('请输入备注内容');
      return;
    }
    setAddingNoteLoading(true);
    try {
      await addAuditNote(id, content);
      setAuditNoteContent('');
    } catch (e: any) {
      alert(e.message || '添加备注失败');
    } finally {
      setAddingNoteLoading(false);
    }
  };

  const getApproveButtonText = () => {
    if (detail.stage === 'complaint_acceptance') {
      return '审核通过，进入责任认定';
    }
    if (detail.stage === 'liability_determination') {
      return '复核通过，进入回访销项';
    }
    return '推进至下一阶段';
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <a href="/" className="text-gray-400 hover:text-primary-600 transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </a>
          <h2 className="text-lg font-semibold text-gray-900">{detail.complaintNo}</h2>
          <span className={statusMap[detail.status].badgeClass}>
            {statusMap[detail.status].label}
          </span>
          {detail.overdue && (
            <span className="inline-flex items-center gap-1 text-red-500 text-xs font-medium bg-red-50 px-2 py-0.5 rounded-full">
              <AlertTriangle className="w-3 h-3" />
              逾期
            </span>
          )}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between">
          {stageOrder.map((stage, idx) => (
            <div key={stage} className="flex items-center flex-1">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                    idx < currentStageIndex
                      ? 'bg-green-500 text-white'
                      : idx === currentStageIndex
                      ? 'bg-primary-800 text-white'
                      : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {idx < currentStageIndex ? (
                    <CheckCheck className="w-4 h-4" />
                  ) : (
                    idx + 1
                  )}
                </div>
                <span
                  className={`text-sm font-medium ${
                    idx <= currentStageIndex ? 'text-primary-800' : 'text-gray-400'
                  }`}
                >
                  {stageMap[stage]}
                </span>
              </div>
              {idx < stageOrder.length - 1 && (
                <div className="flex-1 mx-4">
                  <div
                    className={`h-0.5 rounded ${
                      idx < currentStageIndex ? 'bg-green-500' : 'bg-gray-200'
                    }`}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary-600" />
          投诉受理
        </h3>
        <div className="grid grid-cols-2 gap-x-6 gap-y-3">
          <div>
            <label className="text-xs text-gray-500">投诉单号</label>
            <p className="text-sm text-gray-900 mt-0.5 font-mono">{detail.complaintNo}</p>
          </div>
          <div>
            <label className="text-xs text-gray-500">客户姓名</label>
            <p className="text-sm text-gray-900 mt-0.5">{detail.customerName}</p>
          </div>
          <div>
            <label className="text-xs text-gray-500">客户电话</label>
            <p className="text-sm text-gray-900 mt-0.5">{detail.customerPhone || '-'}</p>
          </div>
          <div>
            <label className="text-xs text-gray-500">创建时间</label>
            <p className="text-sm text-gray-900 mt-0.5">{detail.createdAt || '-'}</p>
          </div>
          <div>
            <label className="text-xs text-gray-500">当前处理人</label>
            <p className="text-sm text-gray-900 mt-0.5">{detail.currentHandlerName || '-'}</p>
          </div>
          <div>
            <label className="text-xs text-gray-500">当前处理人角色</label>
            <p className="text-sm text-gray-900 mt-0.5">{roleLabelMap[detail.currentHandlerRole || ''] || detail.currentHandlerRole || '-'}</p>
          </div>
          <div className="col-span-2">
            <label className="text-xs text-gray-500">投诉内容</label>
            <p className="text-sm text-gray-900 mt-0.5 whitespace-pre-wrap">{detail.complaintContent || '-'}</p>
          </div>
          {detail.exceptionReason && (
            <div className="col-span-2">
              <label className="text-xs text-gray-500">异常原因</label>
              <p className="text-sm text-red-600 mt-0.5">{detail.exceptionReason}</p>
            </div>
          )}
        </div>

        {detail.attachments && detail.attachments.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <label className="text-xs text-gray-500 mb-2 block">附件</label>
            <div className="flex flex-wrap gap-2">
              {detail.attachments.map((att) => (
                <a
                key={att.id}
                href={att.filePath}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-[6px] text-xs text-gray-700 hover:bg-gray-100"
              >
                <Paperclip className="w-3 h-3" />
                <span>{att.fileName}</span>
                <span className="text-gray-400">({formatFileSize(att.fileSize)})</span>
              </a>
              ))}
            </div>
          </div>
        )}

        {canShowUpload && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <label className="text-xs text-gray-500 mb-2 block">上传附件</label>
            <div className="flex items-center gap-2">
              <label className={`flex items-center gap-2 px-4 py-3 border-2 border-dashed border-gray-300 rounded-[6px] text-gray-500 text-sm hover:border-primary-400 hover:bg-primary-50 hover:text-primary-700 transition-colors cursor-pointer ${uploadingAttachments ? 'opacity-50 cursor-not-allowed' : ''}`}>
                {uploadingAttachments ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>{uploadingAttachments ? '上传中...' : '选择文件'}</span>
                <input
                  type="file"
                  multiple
                  onChange={handleFileUpload}
                  disabled={uploadingAttachments}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {detail.stage !== 'complaint_acceptance' && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary-600" />
            责任认定
            {isOpsSupervisor && detail.stage === 'liability_determination' && (
              <span className="badge-submitted ml-2">审核中</span>
            )}
          </h3>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <label className="text-xs text-gray-500">责任人</label>
              <p className="text-sm text-gray-900 mt-0.5">{detail.responsiblePerson || '-'}</p>
            </div>
            <div>
              <label className="text-xs text-gray-500">处理人角色</label>
              <p className="text-sm text-gray-900 mt-0.5">{roleLabelMap[detail.currentHandlerRole || ''] || detail.currentHandlerRole || '-'}</p>
            </div>
            <div className="col-span-2">
              <label className="text-xs text-gray-500">责任认定结果</label>
              <p className="text-sm text-gray-900 mt-0.5 whitespace-pre-wrap">{detail.responsibilityResult || '-'}</p>
            </div>
            <div className="col-span-2">
              <label className="text-xs text-gray-500">整改方案</label>
              <p className="text-sm text-gray-900 mt-0.5 whitespace-pre-wrap">{detail.rectificationPlan || '-'}</p>
            </div>
          </div>
          {canSaveLiability && (
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">责任人</label>
                <input
                  value={liabilityData.responsiblePerson}
                  onChange={(e) => setLiabilityData({ ...liabilityData, responsiblePerson: e.target.value })}
                  className="input-field"
                  placeholder="填写责任人姓名"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">责任认定结果</label>
                <textarea
                  value={liabilityData.responsibilityResult}
                  onChange={(e) => setLiabilityData({ ...liabilityData, responsibilityResult: e.target.value })}
                  className="input-field min-h-[80px]"
                  placeholder="填写责任认定结果"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">整改方案</label>
                <textarea
                  value={liabilityData.rectificationPlan}
                  onChange={(e) => setLiabilityData({ ...liabilityData, rectificationPlan: e.target.value })}
                  className="input-field min-h-[80px]"
                  placeholder="填写整改方案"
                />
              </div>
              <div className="flex justify-end">
                <button
                  onClick={handleSaveLiability}
                  disabled={actionLoading || liabilityAllEmpty || !canSaveLiability}
                  className="btn-primary flex items-center gap-1.5 disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle className="w-4 h-4" />
                  )}
                  保存责任认定
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {detail.stage === 'return_visit_closure' && (
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary-600" />
            回访销项
            {isBranchManager && detail.stage === 'return_visit_closure' && (
              <span className="badge-submitted ml-2">待复核</span>
            )}
          </h3>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <label className="text-xs text-gray-500">当前处理人</label>
              <p className="text-sm text-gray-900 mt-0.5">{detail.currentHandlerName || '-'}</p>
            </div>
            <div>
              <label className="text-xs text-gray-500">处理人角色</label>
              <p className="text-sm text-gray-900 mt-0.5">{roleLabelMap[detail.currentHandlerRole || ''] || detail.currentHandlerRole || '-'}</p>
            </div>
            <div className="col-span-2">
              <label className="text-xs text-gray-500">回访结果</label>
              <p className="text-sm text-gray-900 mt-0.5 whitespace-pre-wrap">{detail.visitResult || '-'}</p>
            </div>
            <div>
              <label className="text-xs text-gray-500">客户满意度</label>
              <p className="text-sm text-gray-900 mt-0.5">{detail.visitSatisfaction || '-'}</p>
            </div>
          </div>
          {canSaveVisit && (
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">回访结果</label>
                <textarea
                  value={visitData.visitResult}
                  onChange={(e) => setVisitData({ ...visitData, visitResult: e.target.value })}
                  className="input-field min-h-[80px]"
                  placeholder="填写回访结果"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">客户满意度</label>
                <select
                  value={visitData.visitSatisfaction}
                  onChange={(e) => setVisitData({ ...visitData, visitSatisfaction: e.target.value })}
                  className="select-field w-48"
                >
                  <option value="">请选择</option>
                  {satisfactionOptions.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  onClick={handleSaveVisit}
                  disabled={actionLoading || visitAllEmpty || !canSaveVisit}
                  className="btn-primary flex items-center gap-1.5 disabled:opacity-50"
                >
                  {actionLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle className="w-4 h-4" />
                  )}
                  保存回访信息
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <Clock className="w-4 h-4 text-primary-600" />
          处理记录
        </h3>
        {detail.processRecords && detail.processRecords.length > 0 ? (
          <div className="relative pl-6">
            <div className="absolute left-2.5 top-1 bottom-1 w-px bg-gray-200" />
            {detail.processRecords.map((record) => (
              <div key={record.id} className="relative pb-5 last:pb-0">
                <div className="absolute -left-3.5 top-0.5 w-3 h-3 rounded-full bg-primary-200 border-2 border-primary-600" />
                <div className="ml-3">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium text-gray-800">{record.operatorName}</span>
                    <span className="text-gray-400">·</span>
                    <span className="text-xs text-gray-400">{record.createdAt}</span>
                  </div>
                  <p className="text-sm text-gray-600 mt-0.5">{record.action}</p>
                  {record.comment && (
                    <p className="text-xs text-gray-400 mt-1">备注：{record.comment}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400 text-center py-4">暂无处理记录</p>
        )}
      </div>

      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-primary-600" />
          审计备注
        </h3>
        {detail.auditNotes && detail.auditNotes.length > 0 ? (
          <div className="space-y-3 mb-4">
            {detail.auditNotes.map((note) => (
              <div key={note.id} className="bg-gray-50 rounded-[6px] p-3">
                <div className="flex items-center gap-2 mb-1">
                  <User className="w-3.5 h-3.5 text-gray-500" />
                  <span className="text-sm font-medium text-gray-800">{note.authorName}</span>
                  <span className="text-xs text-gray-400">({roleLabelMap[note.authorRole] || note.authorRole})</span>
                  <span className="text-xs text-gray-400 ml-auto">{note.createdAt}</span>
                </div>
                <p className="text-sm text-gray-700 whitespace-pre-wrap mt-1">{note.content}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400 text-center py-3 mb-4">暂无审计备注</p>
        )}
        <div className="space-y-2">
          <textarea
            value={auditNoteContent}
            onChange={(e) => setAuditNoteContent(e.target.value)}
            className="input-field min-h-[80px]"
            placeholder="输入备注内容..."
          />
          <div className="flex justify-end">
            <button
              onClick={handleAddAuditNote}
              disabled={addingNoteLoading || !auditNoteContent.trim()}
              className="btn-outline flex items-center gap-1.5 disabled:opacity-50"
            >
              {addingNoteLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MessageSquare className="w-4 h-4" />
              )}
              添加备注
            </button>
          </div>
        </div>
      </div>

      <div className="card p-4 flex flex-wrap gap-2">
        {canSubmit && (
          <button
            onClick={() => handleAction(() => submitComplaint(id))}
            disabled={actionLoading}
            className="btn-primary flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            提交
          </button>
        )}
        {canReturn && (
          <button
            onClick={() => setShowReturnModal(true)}
            disabled={actionLoading}
            className="btn-danger flex items-center gap-1.5 disabled:opacity-50"
          >
            <ArrowLeftCircle className="w-4 h-4" />
            退回
          </button>
        )}
        {canCorrect && (
          <button
            onClick={() => setShowCorrectModal(true)}
            disabled={actionLoading}
            className="btn-accent flex items-center gap-1.5 disabled:opacity-50"
          >
            <Edit3 className="w-4 h-4" />
            补正
          </button>
        )}
        {canResubmit && (
          <button
            onClick={() => handleAction(() => resubmitComplaint(id))}
            disabled={actionLoading}
            className="btn-primary flex items-center gap-1.5 disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            重新提交
          </button>
        )}
        {canApprove && (
          <button
            onClick={() => handleAction(() => approveToNextStage(id))}
            disabled={actionLoading}
            className="btn-primary flex items-center gap-1.5 disabled:opacity-50"
          >
            <ChevronRight className="w-4 h-4" />
            {getApproveButtonText()}
          </button>
        )}
        {detail.stage === 'liability_determination' && isBranchManager &&
          ['submitted', 'resubmitted'].includes(detail.status) && !hasLiabilityInfo && (
          <span className="flex items-center text-xs text-yellow-600 gap-1 ml-1">
          <AlertTriangle className="w-4 h-4" />
          需先完成责任认定
          </span>
        )}
        {canComplete && (
          <button
            onClick={() => handleAction(() => completeComplaint(id))}
            disabled={actionLoading}
            className="bg-green-600 text-white px-4 py-2 rounded-[6px] hover:bg-green-700 transition-colors font-medium text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            <CheckCircle className="w-4 h-4" />
            销项完成
          </button>
        )}
        {detail.stage === 'return_visit_closure' && isBranchManager &&
          ['submitted', 'resubmitted'].includes(detail.status) && !hasVisitInfo && (
          <span className="flex items-center text-xs text-yellow-600 gap-1 ml-1">
          <AlertTriangle className="w-4 h-4" />
          需先填写回访信息
          </span>
        )}
      </div>

      {showReturnModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
          <div className="bg-white rounded-[6px] p-6 w-full max-w-md shadow-xl">
            <h3 className="text-base font-semibold text-gray-900 mb-4">退回原因</h3>
            <textarea
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="input-field min-h-[120px]"
              placeholder="请填写退回原因..."
            />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowReturnModal(false)} className="btn-outline">取消</button>
              <button onClick={handleReturn} className="btn-danger" disabled={actionLoading}>确认退回</button>
            </div>
          </div>
        </div>
      )}

      {showCorrectModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
          <div className="bg-white rounded-[6px] p-6 w-full max-w-lg shadow-xl">
            <h3 className="text-base font-semibold text-gray-900 mb-4">补正信息</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">客户电话</label>
                <input
                  value={correctData.customerPhone || ''}
                  onChange={(e) => setCorrectData({ ...correctData, customerPhone: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">投诉内容</label>
                <textarea
                  value={correctData.complaintContent || ''}
                  onChange={(e) => setCorrectData({ ...correctData, complaintContent: e.target.value })}
                  className="input-field min-h-[100px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowCorrectModal(false)} className="btn-outline">取消</button>
              <button onClick={handleCorrect} className="btn-accent" disabled={actionLoading}>确认补正</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
