import { useEffect, useState } from 'react';
import { useComplaintStore, type ComplaintStatus, type ComplaintStage } from '@/stores/complaint';
import { useAuthStore } from '@/stores/auth';
import {
  ArrowLeft, Send, ArrowLeftCircle, Edit3, RotateCcw,
  ChevronRight, CheckCircle, Clock, AlertTriangle, Paperclip,
  Upload, User, FileText, Shield, CheckCheck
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

interface Props {
  id: string;
}

export default function ComplaintDetail({ id }: Props) {
  const {
    detail, detailLoading,
    fetchComplaintDetail, submitComplaint, returnComplaint,
    correctComplaint, resubmitComplaint, approveToNextStage, completeComplaint,
  } = useComplaintStore();

  const user = useAuthStore((s) => s.user);
  const { restoreSession } = useAuthStore();
  const [returnReason, setReturnReason] = useState('');
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [correctData, setCorrectData] = useState<{ complaintContent?: string; customerPhone?: string }>({});
  const [showCorrectModal, setShowCorrectModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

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
  const isOpsSupervisor = user?.role === 'operations_supervisor';
  const isBranchManager = user?.role === 'branch_manager';

  const canSubmit = detail.status === 'pending_submit';
  const canReturn = ['submitted', 'resubmitted'].includes(detail.status);
  const canCorrect = detail.status === 'returned';
  const canResubmit = detail.status === 'returned';
  const canApprove = ['submitted', 'resubmitted'].includes(detail.status) &&
    ((detail.stage === 'liability_determination' && isOpsSupervisor) ||
     (detail.stage === 'return_visit_closure' && isBranchManager));
  const canComplete = detail.stage === 'return_visit_closure' && isBranchManager &&
    ['submitted', 'resubmitted'].includes(detail.status);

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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-[6px] text-xs text-gray-700 hover:bg-gray-100"
                >
                  <Paperclip className="w-3 h-3" />
                  {att.fileName}
                </a>
              ))}
            </div>
          </div>
        )}

        {detail.stage === 'complaint_acceptance' && canCorrect && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <label className="text-xs text-gray-500">上传附件</label>
            <div className="mt-1">
              <input
                type="file"
                multiple
                className="text-xs text-gray-500 file:mr-2 file:py-1 file:px-3 file:rounded-[4px] file:border-0 file:text-xs file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
              />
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
              <label className="text-xs text-gray-500">当前处理人</label>
              <p className="text-sm text-gray-900 mt-0.5">{detail.currentHandlerName || '-'}</p>
            </div>
            <div>
              <label className="text-xs text-gray-500">处理人角色</label>
              <p className="text-sm text-gray-900 mt-0.5">{roleLabelMap[detail.currentHandlerRole || ''] || detail.currentHandlerRole || '-'}</p>
            </div>
          </div>
          {isOpsSupervisor && detail.stage === 'liability_determination' && ['submitted', 'resubmitted'].includes(detail.status) && (
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">责任认定结果</label>
                <textarea className="input-field min-h-[80px]" placeholder="填写责任认定结果" />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">整改方案</label>
                <textarea className="input-field min-h-[80px]" placeholder="填写整改方案" />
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
          </div>
          {isBranchManager && detail.stage === 'return_visit_closure' && ['submitted', 'resubmitted'].includes(detail.status) && (
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">回访结果</label>
                <textarea className="input-field min-h-[80px]" placeholder="填写回访结果" />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">客户满意度</label>
                <select className="select-field w-48">
                  <option value="">请选择</option>
                  <option value="非常满意">非常满意</option>
                  <option value="满意">满意</option>
                  <option value="一般">一般</option>
                  <option value="不满意">不满意</option>
                </select>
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
            {detail.processRecords.map((record, idx) => (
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

      <div className="card p-4 flex flex-wrap gap-2">
        {canSubmit && (
          <button
            onClick={() => handleAction(() => submitComplaint(id))}
            disabled={actionLoading}
            className="btn-primary flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            提交
          </button>
        )}
        {canReturn && (
          <button
            onClick={() => setShowReturnModal(true)}
            disabled={actionLoading}
            className="btn-danger flex items-center gap-1.5"
          >
            <ArrowLeftCircle className="w-4 h-4" />
            退回
          </button>
        )}
        {canCorrect && (
          <button
            onClick={() => setShowCorrectModal(true)}
            disabled={actionLoading}
            className="btn-accent flex items-center gap-1.5"
          >
            <Edit3 className="w-4 h-4" />
            补正
          </button>
        )}
        {canResubmit && (
          <button
            onClick={() => handleAction(() => resubmitComplaint(id))}
            disabled={actionLoading}
            className="btn-primary flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            重新提交
          </button>
        )}
        {canApprove && (
          <button
            onClick={() => handleAction(() => approveToNextStage(id))}
            disabled={actionLoading}
            className="btn-primary flex items-center gap-1.5"
          >
            <ChevronRight className="w-4 h-4" />
            推进至下一阶段
          </button>
        )}
        {canComplete && (
          <button
            onClick={() => handleAction(() => completeComplaint(id))}
            disabled={actionLoading}
            className="bg-green-600 text-white px-4 py-2 rounded-[6px] hover:bg-green-700 transition-colors font-medium text-sm flex items-center gap-1.5"
          >
            <CheckCircle className="w-4 h-4" />
            销项完成
          </button>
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
