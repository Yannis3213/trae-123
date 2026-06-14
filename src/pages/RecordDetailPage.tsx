import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ChevronLeft, Upload, AlertTriangle, FileText, Clock, UserCheck, ArrowDown } from 'lucide-react';
import useStore from '../store/useStore';
import StatusBadge from '../components/StatusBadge';
import { ROLE_MAP } from '../../shared/types';
import type { WarningGroup } from '../../shared/types';

function getWarningBannerStyle(group?: WarningGroup, isOverdue?: boolean) {
  if (isOverdue || group === '逾期') {
    return {
      bg: 'bg-red-50',
      border: 'border-red-300',
      text: 'text-red-700',
      iconBg: 'bg-red-100',
      icon: 'text-red-600',
    };
  }
  if (group === '临期') {
    return {
      bg: 'bg-[#FFF3E0]',
      border: 'border-[#FFB74D]',
      text: 'text-[#E65100]',
      iconBg: 'bg-[#FFE0B2]',
      icon: 'text-[#F57C00]',
    };
  }
  return {
    bg: 'bg-[#E8F5E9]',
    border: 'border-[#A5D6A7]',
    text: 'text-[#1B5E20]',
    iconBg: 'bg-[#C8E6C9]',
    icon: 'text-[#2E7D32]',
  };
}

function formatRemainingHoursDetail(remainingHours?: number, group?: WarningGroup, isOverdue?: boolean) {
  if (remainingHours === undefined || remainingHours === null) return '时限信息未知';
  const h = remainingHours;
  if (isOverdue || group === '逾期') {
    const absH = Math.abs(h);
    return `已逾期 ${absH.toFixed(1)} 小时`;
  }
  return `剩余 ${h.toFixed(1)} 小时`;
}

export default function RecordDetailPage() {
  const { id } = useParams<{ id: string }>();
  const {
    currentRecord,
    loading,
    error,
    user,
    fetchRecord,
    submitRecord,
    approveRecord,
    rejectRecord,
    resubmitRecord,
    archiveRecord,
    supplementRecord,
  } = useStore();

  const [opinion, setOpinion] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [showSupplement, setShowSupplement] = useState(false);
  const [supplementFileName, setSupplementFileName] = useState('');
  const [supplementFileUrl, setSupplementFileUrl] = useState('');

  useEffect(() => {
    if (id) fetchRecord(id);
  }, [id]);

  if (!currentRecord && loading) {
    return <div className="flex items-center justify-center py-20 text-gray-400">加载中...</div>;
  }

  if (!currentRecord) {
    return <div className="flex items-center justify-center py-20 text-gray-400">未找到该记录</div>;
  }

  const r = currentRecord;
  const userRole = user ? ROLE_MAP[user.username] || user.role : '';

  const isActionsDisabled = r.isMyTask !== true || r.isOverdue === true || r.canAct !== true;
  const disabledReasons: string[] = [];
  if (r.isMyTask !== true) disabledReasons.push(`当前处理人为 ${r.currentHandler}`);
  if (r.isOverdue === true) disabledReasons.push('记录已时限超期，请先补正');
  if (r.canAct !== true) disabledReasons.push('当前状态无法办理');

  const handleSubmit = async () => {
    if (!id || isActionsDisabled) return;
    setActionError(null);
    try {
      await submitRecord(id, r.version);
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const handleResubmit = async () => {
    if (!id || isActionsDisabled) return;
    setActionError(null);
    try {
      await resubmitRecord(id, r.version);
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const handleApprove = async () => {
    if (!id || isActionsDisabled) return;
    setActionError(null);
    try {
      await approveRecord(id, r.version, opinion, auditNote);
      setOpinion('');
      setAuditNote('');
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const handleReject = async () => {
    if (!id || isActionsDisabled) return;
    setActionError(null);
    try {
      await rejectRecord(id, r.version, opinion, auditNote);
      setOpinion('');
      setAuditNote('');
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const handleArchive = async () => {
    if (!id || isActionsDisabled) return;
    setActionError(null);
    try {
      await archiveRecord(id, r.version, opinion, auditNote);
      setOpinion('');
      setAuditNote('');
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const handleSupplement = async () => {
    if (!id || !supplementFileName) return;
    setActionError(null);
    try {
      await supplementRecord(id, supplementFileName, supplementFileUrl || `uploads/${supplementFileName}`);
      setShowSupplement(false);
      setSupplementFileName('');
      setSupplementFileUrl('');
    } catch (e: any) {
      setActionError(e.message);
    }
  };

  const scrollToSupplement = () => {
    setShowSupplement(true);
    setTimeout(() => {
      const el = document.getElementById('supplement-section');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const showSubmit = userRole === '损耗登记员' && (r.status === '待提交' || r.status === '重新提交');
  const showResubmit = userRole === '损耗登记员' && r.status === '已退回';
  const showSupplementBtn = userRole === '损耗登记员' && (r.status === '已退回' || r.status === '待提交' || r.status === '重新提交');
  const showApproveReject = userRole === '损耗审核主管' && r.status === '审核中';
  const showArchiveReject = userRole === '生鲜超市复核负责人' && r.status === '复核中';

  const warningStyle = getWarningBannerStyle(r.warningGroup, r.isOverdue);
  const overdueHours = r.remainingHours ? Math.abs(r.remainingHours) : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <Link
          to="/records"
          className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-700 text-sm"
        >
          <ChevronLeft size={16} /> 返回列表
        </Link>
        <Link
          to={`/audit/${r.id}`}
          className="inline-flex items-center gap-1 text-primary-600 hover:text-primary-700 text-sm"
        >
          <FileText size={16} /> 查看完整审计轨迹
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <h2 className="text-xl font-bold text-gray-800">{r.recordNo}</h2>
        <StatusBadge status={r.status} />
        <span className="text-xs text-gray-400">v{r.version}</span>
      </div>

      {r.isOverdue === true && (
        <div className="bg-red-50 border-2 border-red-400 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle size={22} className="text-red-600 mt-0.5 shrink-0" />
          <div className="flex-1">
            <div className="font-bold text-red-700 text-base">⚠ 时限超期</div>
            <div className="text-sm text-red-600 mt-1">
              该记录已超过截止时间 {overdueHours.toFixed(1)} 小时。请先申请延期或进行补正动作后重新提交。详情页操作按钮已自动禁用。
            </div>
          </div>
        </div>
      )}

      {r.isMyTask ? (
        <div className={`${warningStyle.bg} border-2 ${warningStyle.border} rounded-lg p-4 flex items-center gap-3`}>
          <div className={`${warningStyle.iconBg} w-10 h-10 rounded-full flex items-center justify-center shrink-0`}>
            <UserCheck size={20} className={warningStyle.icon} />
          </div>
          <div>
            <div className={`font-semibold ${warningStyle.text}`}>
              ✓ 当前由我办理（{r.currentHandlerRole}）
            </div>
            <div className="text-xs text-gray-500 mt-0.5">
              处理人：{r.currentHandler}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-gray-50 border-2 border-gray-300 rounded-lg p-4 flex items-center gap-3">
          <div className="bg-gray-200 w-10 h-10 rounded-full flex items-center justify-center shrink-0">
            <UserCheck size={20} className="text-gray-500" />
          </div>
          <div>
            <div className="font-semibold text-gray-700">
              由 {r.currentHandler} 办理（{r.currentHandlerRole}）
            </div>
            <div className="text-xs text-gray-500 mt-0.5">
              该记录当前不在您的待办队列中
            </div>
          </div>
        </div>
      )}

      <div className={`${warningStyle.bg} border ${warningStyle.border} rounded-lg p-4`}>
        <div className="flex items-center gap-3">
          <div className={`${warningStyle.iconBg} w-12 h-12 rounded-lg flex items-center justify-center shrink-0`}>
            <Clock size={24} className={warningStyle.icon} />
          </div>
          <div className="flex-1">
            <div className={`text-sm font-medium ${warningStyle.text}`}>时限状态</div>
            <div className={`text-lg font-bold mt-0.5 ${warningStyle.text}`}>
              {r.isOverdue ? '已逾期' : r.warningGroup || '正常'}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-gray-500">{formatRemainingHoursDetail(r.remainingHours, r.warningGroup, r.isOverdue)}</div>
            <div className="text-sm text-gray-700 mt-1">
              截止：{new Date(r.deadline).toLocaleString('zh-CN')}
            </div>
          </div>
        </div>
      </div>

      {r.exceptionType != null && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle size={20} className="text-red-500 mt-0.5 shrink-0" />
          <div className="flex-1">
            <div className="font-semibold text-red-700">异常信息：{r.exceptionType}</div>
            <div className="text-sm text-red-600 mt-1">
              该记录存在异常类型「{r.exceptionType}」，请关注并妥善处理。
            </div>
            {showSupplementBtn && (
              <button
                onClick={scrollToSupplement}
                className="mt-3 inline-flex items-center gap-1 text-sm text-red-700 hover:text-red-800 font-medium underline"
              >
                回到补正动作 <ArrowDown size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {r.lastHandlerName && (
        <div className="bg-primary-50 border border-primary-200 rounded-lg p-4">
          <div className="text-sm font-semibold text-primary-700 mb-3 flex items-center gap-2">
            <UserCheck size={16} /> 上一处理人意见
          </div>
          <div className="space-y-2 text-sm">
            <div>
              <span className="text-gray-500">上一处理人：</span>
              <span className="font-medium text-gray-800">{r.lastHandlerName}</span>
              <span className="text-gray-400 ml-1">（{r.lastHandlerRole}）</span>
            </div>
            {r.lastOpinion && (
              <div>
                <span className="text-gray-500">办理意见：</span>
                <span className="text-gray-800">{r.lastOpinion}</span>
              </div>
            )}
            {r.lastAuditNote && (
              <div>
                <span className="text-gray-500">审计备注：</span>
                <span className="text-gray-800">{r.lastAuditNote}</span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">基本信息</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-500">商品名称</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.productName}</div>
          </div>
          <div>
            <span className="text-gray-500">商品分类</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.productCategory}</div>
          </div>
          <div>
            <span className="text-gray-500">损耗数量</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.lossQuantity}</div>
          </div>
          <div>
            <span className="text-gray-500">损耗金额</span>
            <div className="font-medium text-gray-800 mt-0.5">¥{r.lossAmount.toFixed(2)}</div>
          </div>
          <div>
            <span className="text-gray-500">异常原因</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.lossReason}</div>
          </div>
          <div>
            <span className="text-gray-500">业务模块</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.businessModule}</div>
          </div>
          <div>
            <span className="text-gray-500">截止时间</span>
            <div className={`font-medium mt-0.5 ${
              r.isOverdue ? 'text-red-600' : r.warningGroup === '临期' ? 'text-[#E65100]' : 'text-gray-800'
            }`}>
              {new Date(r.deadline).toLocaleString('zh-CN')}
            </div>
          </div>
          <div>
            <span className="text-gray-500">创建人</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.createdBy}</div>
          </div>
          <div>
            <span className="text-gray-500">创建时间</span>
            <div className="font-medium text-gray-800 mt-0.5">
              {new Date(r.createdAt).toLocaleString('zh-CN')}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">当前状态与处理人</h3>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-gray-500">当前状态</span>
            <div className="mt-0.5"><StatusBadge status={r.status} /></div>
          </div>
          <div>
            <span className="text-gray-500">当前处理人</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.currentHandler}</div>
          </div>
          <div>
            <span className="text-gray-500">处理人角色</span>
            <div className="font-medium text-gray-800 mt-0.5">{r.currentHandlerRole}</div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">附件</h3>
        {r.attachments.length === 0 ? (
          <p className="text-sm text-gray-400">暂无附件</p>
        ) : (
          <div className="space-y-2">
            {r.attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg"
              >
                <span className="text-sm text-gray-700">{att.fileName}</span>
                <span className="text-xs text-gray-400">
                  {new Date(att.uploadedAt).toLocaleString('zh-CN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">处理记录</h3>
        {r.processingRecords.length === 0 ? (
          <p className="text-sm text-gray-400">暂无处理记录</p>
        ) : (
          <div className="relative pl-6">
            <div className="absolute left-2.5 top-2 bottom-2 w-0.5 bg-gray-200" />
            <div className="space-y-5">
              {r.processingRecords.map((pr, idx) => (
                <div key={pr.id} className="relative">
                  <div className="absolute -left-[14px] top-1.5 w-3 h-3 rounded-full bg-primary-500 border-2 border-white" />
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="flex items-center gap-2 text-sm mb-1">
                      <span className="font-medium text-gray-800">{pr.handlerName}</span>
                      <span className="text-xs text-gray-400">{pr.handlerRole}</span>
                      <span className="px-2 py-0.5 rounded text-xs bg-primary-100 text-primary-700">
                        {pr.action}
                      </span>
                    </div>
                    {pr.opinion && (
                      <div className="text-sm text-gray-600 mt-1">意见：{pr.opinion}</div>
                    )}
                    {pr.auditNote && (
                      <div className="text-sm text-gray-600 mt-0.5">审核备注：{pr.auditNote}</div>
                    )}
                    {pr.attachments.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {pr.attachments.map((a) => (
                          <div key={a.id} className="text-xs text-primary-600 flex items-center gap-1">
                            <Upload size={12} /> {a.fileName}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="text-xs text-gray-400 mt-2">
                      {new Date(pr.createdAt).toLocaleString('zh-CN')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {r.auditNotes.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">审核备注</h3>
          <div className="space-y-3">
            {r.auditNotes.map((note) => (
              <div key={note.id} className="bg-gray-50 rounded-lg p-3">
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="font-medium text-gray-700">{note.createdBy}</span>
                  <span className="text-xs text-gray-400">
                    {new Date(note.createdAt).toLocaleString('zh-CN')}
                  </span>
                </div>
                <p className="text-sm text-gray-600">{note.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {(showSubmit || showResubmit || showApproveReject || showArchiveReject || showSupplementBtn) && (
        <div id="supplement-section" className="bg-white rounded-lg border border-gray-200 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">操作</h3>

          {actionError && (
            <div className="mb-4 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
              {actionError}
            </div>
          )}

          {isActionsDisabled && disabledReasons.length > 0 && (
            <div className="mb-4 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="text-xs text-amber-700 font-medium mb-1">操作按钮已禁用，原因如下：</div>
              <ul className="list-disc list-inside text-xs text-amber-600 space-y-0.5">
                {disabledReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          {(showApproveReject || showArchiveReject) && (
            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs text-gray-500 mb-1 block">处理意见</label>
                <textarea
                  value={opinion}
                  onChange={(e) => setOpinion(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 resize-none"
                  rows={2}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">审核备注</label>
                <textarea
                  value={auditNote}
                  onChange={(e) => setAuditNote(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 resize-none"
                  rows={2}
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            {showSubmit && (
              <button
                onClick={handleSubmit}
                disabled={loading || isActionsDisabled}
                className={`px-5 py-2 bg-primary-600 text-white text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  !isActionsDisabled ? 'hover:bg-primary-700' : ''
                }`}
              >
                {r.status === '重新提交' ? '提交审核' : '提交'}
              </button>
            )}
            {showResubmit && (
              <button
                onClick={handleResubmit}
                disabled={loading || isActionsDisabled}
                className={`px-5 py-2 bg-primary-600 text-white text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  !isActionsDisabled ? 'hover:bg-primary-700' : ''
                }`}
              >
                重新提交
              </button>
            )}
            {showSupplementBtn && (
              <button
                onClick={() => setShowSupplement(!showSupplement)}
                className="px-5 py-2 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700 transition-colors"
              >
                补正材料
              </button>
            )}
            {showApproveReject && (
              <>
                <button
                  onClick={handleApprove}
                  disabled={loading || isActionsDisabled}
                  className={`px-5 py-2 bg-primary-600 text-white text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    !isActionsDisabled ? 'hover:bg-primary-700' : ''
                  }`}
                >
                  审核通过
                </button>
                <button
                  onClick={handleReject}
                  disabled={loading || isActionsDisabled}
                  className={`px-5 py-2 bg-[#E65100] text-white text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    !isActionsDisabled ? 'hover:bg-[#BF360C]' : ''
                  }`}
                >
                  退回
                </button>
              </>
            )}
            {showArchiveReject && (
              <>
                <button
                  onClick={handleArchive}
                  disabled={loading || isActionsDisabled}
                  className={`px-5 py-2 bg-primary-600 text-white text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    !isActionsDisabled ? 'hover:bg-primary-700' : ''
                  }`}
                >
                  归档
                </button>
                <button
                  onClick={handleReject}
                  disabled={loading || isActionsDisabled}
                  className={`px-5 py-2 bg-[#E65100] text-white text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    !isActionsDisabled ? 'hover:bg-[#BF360C]' : ''
                  }`}
                >
                  退回
                </button>
              </>
            )}
          </div>

          {isActionsDisabled && disabledReasons.length > 0 && (
            <div className="mt-3 text-xs text-gray-400">
              {disabledReasons.join('；')}
            </div>
          )}

          {showSupplement && (
            <div className="mt-4 p-4 bg-gray-50 rounded-lg space-y-3">
              <h4 className="text-sm font-medium text-gray-700">添加补充材料</h4>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">文件名称</label>
                <input
                  type="text"
                  value={supplementFileName}
                  onChange={(e) => setSupplementFileName(e.target.value)}
                  placeholder="请输入文件名称"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">文件路径</label>
                <input
                  type="text"
                  value={supplementFileUrl}
                  onChange={(e) => setSupplementFileUrl(e.target.value)}
                  placeholder="可选，默认自动生成"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                />
              </div>
              <button
                onClick={handleSupplement}
                disabled={loading || !supplementFileName}
                className="px-4 py-2 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50"
              >
                确认添加
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
