import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import type { PestForm, TimelineEvent, SupplementRecord, ExceptionRecord, Section } from '../lib/types';
import { STATUS_LABELS, ROLE_LABELS, SECTION_LABELS, EXCEPTION_LABELS } from '../lib/types';
import {
  FileText,
  Stethoscope,
  ClipboardCheck,
  AlertTriangle,
  Clock,
  User,
  Calendar,
  CheckCircle2,
  Circle,
  ArrowRight,
  Edit3,
  RefreshCcw,
} from 'lucide-react';
import SupplementModal from './SupplementModal';
import AdvanceFormDialog from './AdvanceFormDialog';
import AuditNotes from './AuditNotes';

interface FormDetailProps {
  formId: string;
}

interface FormDetailData {
  form: PestForm;
  supplements: any[];
  exceptions: any[];
}

export default function FormDetail({ formId }: FormDetailProps) {
  const [detail, setDetail] = useState<FormDetailData | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showSupplement, setShowSupplement] = useState(false);
  const [showAdvance, setShowAdvance] = useState(false);
  const [role, setRole] = useState<string>('');

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      const user = JSON.parse(userStr);
      setRole(user.role);
    }
    loadDetail();
    loadTimeline();
  }, [formId]);

  const loadDetail = async () => {
    try {
      setLoading(true);
      const data = await api.getForm(formId);
      setDetail(data);
    } catch (e: any) {
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const loadTimeline = async () => {
    try {
      const data = await api.getTimeline(formId);
      if (Array.isArray(data)) {
        setTimeline(data);
      }
    } catch (e) {
      console.error('加载时间线失败', e);
    }
  };

  const handleSupplementSuccess = () => {
    setShowSupplement(false);
    loadDetail();
    loadTimeline();
  };

  const handleAdvanceSuccess = () => {
    setShowAdvance(false);
    loadDetail();
    loadTimeline();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-text-secondary">加载中...</div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-red-600">{error || '加载失败'}</div>
      </div>
    );
  }

  const form = detail as any;
  const supplements: SupplementRecord[] = form.supplements || [];
  const exceptions: ExceptionRecord[] = form.exceptions || [];
  const isVerifyFailed = form.status === 'verify_failed';
  const isPending = form.status === 'pending_verify';
  const isComplete = form.status === 'verify_complete';
  const isArchived = form.status === 'archived';

  const sectionOrder: Section[] = ['report', 'treatment', 'recheck'];

  const getSectionStatus = (section: Section): 'done' | 'current' | 'pending' => {
    const idx = sectionOrder.indexOf(section);
    const currentIdx = sectionOrder.indexOf(form.current_section as Section);
    if (isComplete || isArchived) return 'done';
    if (isVerifyFailed) {
      if (idx < currentIdx) return 'done';
      if (idx === currentIdx) return 'current';
      return 'pending';
    }
    if (idx < currentIdx) return 'done';
    if (idx === currentIdx) return 'current';
    return 'pending';
  };

  const statusColorClass: Record<string, string> = {
    pending_verify: 'bg-status-pending/20 text-yellow-800 border-yellow-400',
    verify_failed: 'bg-status-failed/20 text-red-800 border-red-400',
    verify_complete: 'bg-status-complete/20 text-green-800 border-green-400',
    archived: 'bg-status-archived/20 text-gray-700 border-gray-400',
  };
  const currentStatusColor = statusColorClass[form.status as string] || 'bg-gray-100 text-gray-600';

  const canSupplement = role === 'registrar' && isVerifyFailed;
  const canAdvance = role === 'reviewer' && isPending;
  const canArchive = role === 'approver' && isComplete;

  return (
    <div className="space-y-6">
      {/* 头部信息 */}
      <div className="bg-white rounded-xl shadow-sm border border-border p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-text-primary mb-2">{form.title}</h1>
            <div className="flex flex-wrap gap-4 text-sm text-text-secondary">
              <span className="flex items-center gap-1">
                <User size={14} />
                {form.report?.reporter_name || '未知'}
              </span>
              <span className="flex items-center gap-1">
                <Calendar size={14} />
                上报时间: {form.created_at?.slice(0, 10)}
              </span>
              <span className="flex items-center gap-1">
                <Clock size={14} />
                截止: {form.deadline?.slice(0, 10)}
              </span>
              <span className="flex items-center gap-1">
                <MapPin size={14} />
                {form.location}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {form.is_overdue && (
              <span className="px-3 py-1 text-xs font-medium rounded-full bg-red-100 text-red-700 border border-red-300 flex items-center gap-1">
                <AlertTriangle size={12} />
                逾期 {form.overdue_days} 天
              </span>
            )}
            <span className={`px-4 py-2 rounded-lg text-sm font-medium border ${currentStatusColor}`}>
              {STATUS_LABELS[form.status as keyof typeof STATUS_LABELS] || form.status}
            </span>
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex gap-3 pt-4 border-t border-border">
          {canSupplement && (
            <button
              onClick={() => setShowSupplement(true)}
              className="px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent/90 transition-colors flex items-center gap-2"
            >
              <Edit3 size={16} />
              补正材料
            </button>
          )}
          {canAdvance && (
            <button
              onClick={() => setShowAdvance(true)}
              className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2"
            >
              <ArrowRight size={16} />
              办理审核
            </button>
          )}
          {canArchive && (
            <button
              onClick={async () => {
                if (confirm('确认归档该病虫害处理单？')) {
                  try {
                    await api.advanceForm(formId, { action: 'archive', comment: '复核通过，同意归档' });
                    loadDetail();
                    loadTimeline();
                  } catch (e: any) {
                    alert(e.message || '归档失败');
                  }
                }
              }}
              className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2"
            >
              <CheckCircle2 size={16} />
              复核归档
            </button>
          )}
        </div>
      </div>

      {/* 异常说明 */}
      {form.has_exception && exceptions.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="text-red-600" size={20} />
            <h3 className="font-semibold text-red-800">
              {EXCEPTION_LABELS[form.exception_type as keyof typeof EXCEPTION_LABELS] || form.exception_type}
            </h3>
          </div>
          <ul className="space-y-2">
            {exceptions.map((ex) => (
              <li key={ex.id} className="text-sm text-red-700">
                <span className="font-medium">{ex.operator}：</span>
                {ex.reason}
                <span className="text-red-500 ml-2 text-xs">
                  {ex.created_at?.slice(0, 16)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 三段内容卡片 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(['report', 'treatment', 'recheck'] as Section[]).map((section) => {
          const status = getSectionStatus(section);
          const Icon = section === 'report' ? FileText : section === 'treatment' ? Stethoscope : ClipboardCheck;
          const isActive = status === 'current';
          const isDone = status === 'done';

          const sectionData =
            section === 'report'
              ? form.report
              : section === 'treatment'
              ? form.treatment
              : form.recheck;

          return (
            <div
              key={section}
              className={`rounded-xl border transition-all ${
                isActive
                  ? 'border-primary bg-white shadow-md'
                  : isDone
                  ? 'border-green-300 bg-green-50/50'
                  : 'border-border bg-gray-50 opacity-70'
              }`}
            >
              <div
                className={`p-4 border-b rounded-t-xl ${
                  isActive
                    ? 'bg-primary/10 border-primary/30'
                    : isDone
                    ? 'bg-green-100/50 border-green-200'
                    : 'bg-gray-100 border-border'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      isActive
                        ? 'bg-primary text-white'
                        : isDone
                        ? 'bg-green-500 text-white'
                        : 'bg-gray-300 text-gray-600'
                    }`}
                  >
                    {isDone ? <CheckCircle2 size={20} /> : <Icon size={20} />}
                  </div>
                  <div>
                    <h3 className="font-semibold text-text-primary">
                      {SECTION_LABELS[section]}
                    </h3>
                    <p className="text-xs text-text-secondary">
                      {isActive
                        ? '当前处理中'
                        : isDone
                        ? '已完成'
                        : '待处理'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4">
                {sectionData ? (
                  <div className="space-y-3 text-sm">
                    {section === 'report' && form.report && (
                      <>
                        <div>
                          <span className="text-text-secondary">上报人：</span>
                          <span className="text-text-primary">{form.report.reporter_name}</span>
                        </div>
                        <div>
                          <span className="text-text-secondary">田间记录：</span>
                          <p className="text-text-primary mt-1 whitespace-pre-wrap">
                            {form.report.field_notes}
                          </p>
                        </div>
                      </>
                    )}
                    {section === 'treatment' && form.treatment && (
                      <>
                        <div>
                          <span className="text-text-secondary">农技员：</span>
                          <span className="text-text-primary">{form.treatment.advisor_name}</span>
                        </div>
                        <div>
                          <span className="text-text-secondary">处置建议：</span>
                          <p className="text-text-primary mt-1 whitespace-pre-wrap">
                            {form.treatment.treatment_advice}
                          </p>
                        </div>
                      </>
                    )}
                    {section === 'recheck' && form.recheck && (
                      <>
                        <div>
                          <span className="text-text-secondary">复查人：</span>
                          <span className="text-text-primary">{form.recheck.rechecker_name}</span>
                        </div>
                        <div>
                          <span className="text-text-secondary">复查结果：</span>
                          <p className="text-text-primary mt-1 whitespace-pre-wrap">
                            {form.recheck.recheck_result}
                          </p>
                        </div>
                        <div>
                          <span className="text-text-secondary">是否通过：</span>
                          <span
                            className={`px-2 py-0.5 rounded text-xs ${
                              form.recheck.is_passed
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {form.recheck.is_passed ? '通过' : '未通过'}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-6 text-text-secondary">
                    <Circle className="mx-auto mb-2 opacity-30" size={32} />
                    <p className="text-sm">尚未到达此阶段</p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 补正记录 */}
      {supplements.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-border p-6">
          <h3 className="font-semibold text-text-primary mb-4 flex items-center gap-2">
            <RefreshCcw size={18} className="text-accent" />
            补正记录 ({supplements.length})
          </h3>
          <div className="space-y-3">
            {supplements.map((sup) => (
              <div key={sup.id} className="p-3 bg-accent/5 rounded-lg border border-accent/20">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-text-primary">
                    {SECTION_LABELS[sup.section as Section] || sup.section} 段补正
                  </span>
                  <span className="text-xs text-text-secondary">
                    {sup.operator} · {sup.created_at?.slice(0, 16)}
                  </span>
                </div>
                <p className="text-sm text-text-secondary mb-1">
                  <span className="font-medium">原因：</span>
                  {sup.reason}
                </p>
                <p className="text-sm text-text-primary">
                  <span className="font-medium">内容：</span>
                  {sup.content}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 时间线和审计备注 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 状态流转时间线（整合：处置建议/复查登记/补正记录/异常说明） */}
        <div className="bg-white rounded-xl shadow-sm border border-border p-6">
          <h3 className="font-semibold text-text-primary mb-4 flex items-center gap-2">
            <Clock size={18} className="text-primary" />
            状态流转 & 内容记录
          </h3>
          <div className="relative space-y-5">
            {/* 创建上报 */}
            {form.report && (
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className="w-3 h-3 rounded-full mt-1.5 bg-blue-500" />
                  <div className="w-0.5 flex-1 bg-gray-200 min-h-4" />
                </div>
                <div className="pb-1 flex-1">
                  <div className="text-sm font-medium text-text-primary mb-1">创建病虫害上报单</div>
                  <div className="bg-blue-50 rounded-lg border border-blue-100 p-3 space-y-1.5">
                    <div className="text-xs text-text-secondary">上报人：<span className="text-text-primary">{form.report.reporter_name}</span></div>
                    <div className="text-xs text-text-secondary">田间记录：<p className="text-text-primary mt-0.5 whitespace-pre-wrap">{form.report.field_notes}</p></div>
                  </div>
                  <div className="text-xs text-text-secondary mt-1.5 flex items-center gap-2">
                    <span>{form.report.reporter_name}</span>
                    <span>·</span>
                    <span>登记员</span>
                    <span>·</span>
                    <span>{form.report.created_at?.slice(0, 16) || form.created_at?.slice(0, 16)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* 处置建议 */}
            {form.treatment && (
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className="w-3 h-3 rounded-full mt-1.5 bg-emerald-600" />
                  <div className="w-0.5 flex-1 bg-gray-200 min-h-4" />
                </div>
                <div className="pb-1 flex-1">
                  <div className="text-sm font-medium text-text-primary mb-1 flex items-center gap-2">
                    处置建议 - 上报段审核通过
                    {form.treatment.created_at !== form.report?.created_at && form.status === 'verify_complete' && form.current_section === 'treatment' && (
                      <span className="px-1.5 py-0.5 text-[10px] bg-emerald-100 text-emerald-700 rounded">转入处置段</span>
                    )}
                  </div>
                  <div className="bg-emerald-50 rounded-lg border border-emerald-100 p-3 space-y-1.5">
                    <div className="text-xs text-text-secondary">农技员：<span className="text-text-primary">{form.treatment.advisor_name}</span></div>
                    <div className="text-xs text-text-secondary">处置建议：<p className="text-text-primary mt-0.5 whitespace-pre-wrap">{form.treatment.treatment_advice}</p></div>
                  </div>
                  <div className="text-xs text-text-secondary mt-1.5 flex items-center gap-2">
                    <span>{form.treatment.advisor_name}</span>
                    <span>·</span>
                    <span>审核主管</span>
                    <span>·</span>
                    <span>{form.treatment.created_at?.slice(0, 16)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* 复查登记 */}
            {form.recheck && (
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className={`w-3 h-3 rounded-full mt-1.5 ${form.recheck.is_passed ? 'bg-green-600' : 'bg-red-600'}`} />
                  <div className="w-0.5 flex-1 bg-gray-200 min-h-4" />
                </div>
                <div className="pb-1 flex-1">
                  <div className="text-sm font-medium text-text-primary mb-1 flex items-center gap-2">
                    复查登记
                    <span className={`px-1.5 py-0.5 text-[10px] rounded ${form.recheck.is_passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {form.recheck.is_passed ? '复查通过' : '复查未通过'}
                    </span>
                    {form.recheck.is_passed && form.status === 'verify_complete' && (
                      <span className="px-1.5 py-0.5 text-[10px] bg-emerald-100 text-emerald-700 rounded">全部完成</span>
                    )}
                  </div>
                  <div className={`rounded-lg border p-3 space-y-1.5 ${form.recheck.is_passed ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'}`}>
                    <div className="text-xs text-text-secondary">复查人：<span className="text-text-primary">{form.recheck.rechecker_name}</span></div>
                    <div className="text-xs text-text-secondary">复查结果：<p className="text-text-primary mt-0.5 whitespace-pre-wrap">{form.recheck.recheck_result}</p></div>
                  </div>
                  <div className="text-xs text-text-secondary mt-1.5 flex items-center gap-2">
                    <span>{form.recheck.rechecker_name}</span>
                    <span>·</span>
                    <span>审核主管</span>
                    <span>·</span>
                    <span>{form.recheck.created_at?.slice(0, 16)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* 补正记录（整合进时间线） */}
            {supplements.map((sup) => (
              <div key={sup.id} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className="w-3 h-3 rounded-full mt-1.5 bg-amber-500" />
                  <div className="w-0.5 flex-1 bg-gray-200 min-h-4" />
                </div>
                <div className="pb-1 flex-1">
                  <div className="text-sm font-medium text-text-primary mb-1 flex items-center gap-2">
                    材料补正 - {SECTION_LABELS[sup.section as Section] || sup.section}段
                    <span className="px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-700 rounded">重新进入待核验</span>
                  </div>
                  <div className="bg-amber-50 rounded-lg border border-amber-100 p-3 space-y-1.5">
                    <div className="text-xs text-text-secondary">补正原因：<span className="text-amber-800">{sup.reason}</span></div>
                    <div className="text-xs text-text-secondary">补正内容：<p className="text-text-primary mt-0.5 whitespace-pre-wrap">{sup.content}</p></div>
                  </div>
                  <div className="text-xs text-text-secondary mt-1.5 flex items-center gap-2">
                    <span>{sup.operator}</span>
                    <span>·</span>
                    <span>登记员</span>
                    <span>·</span>
                    <span>{sup.created_at?.slice(0, 16)}</span>
                  </div>
                </div>
              </div>
            ))}

            {/* 异常说明（整合进时间线） */}
            {form.has_exception && exceptions.map((ex) => (
              <div key={ex.id} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className="w-3 h-3 rounded-full mt-1.5 bg-red-600" />
                  <div className="w-0.5 flex-1 bg-gray-200 min-h-4" />
                </div>
                <div className="pb-1 flex-1">
                  <div className="text-sm font-medium text-text-primary mb-1 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    异常标记：{EXCEPTION_LABELS[ex.exception_type as keyof typeof EXCEPTION_LABELS] || ex.exception_type}
                  </div>
                  <div className="bg-red-50 rounded-lg border border-red-100 p-3">
                    <p className="text-sm text-red-700 whitespace-pre-wrap">{ex.reason}</p>
                  </div>
                  <div className="text-xs text-text-secondary mt-1.5 flex items-center gap-2">
                    <span>{ex.operator}</span>
                    <span>·</span>
                    <span>{ex.created_at?.slice(0, 16)}</span>
                  </div>
                </div>
              </div>
            ))}

            {/* 历史 timeline 事件（非创建、非通过创建内容的事件，如驳回、退回、归档、拦截） */}
            {timeline.filter((ev) => {
              const createActions = ['create'];
              const approveWithContent = ev.action === 'approve' &&
                (form.treatment || form.recheck);
              return !createActions.includes(ev.action) && !approveWithContent;
            }).map((event) => (
              <div key={event.id} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div
                    className={`w-3 h-3 rounded-full mt-1.5 ${
                      event.action === 'reject' || event.action === 'return' || event.to_status === 'verify_failed'
                        ? 'bg-red-500'
                        : event.action === 'supplement'
                        ? 'bg-amber-500'
                        : event.action === 'archive'
                        ? 'bg-gray-600'
                        : event.comment?.includes('拦截')
                        ? 'bg-orange-500'
                        : 'bg-blue-400'
                    }`}
                  />
                </div>
                <div className="pb-1 flex-1">
                  <div className="text-sm text-text-primary">
                    {event.comment || event.action}
                  </div>
                  <div className="text-xs text-text-secondary mt-0.5 flex items-center gap-2">
                    <span>{event.operator}</span>
                    <span>·</span>
                    <span>{ROLE_LABELS[event.operator_role as keyof typeof ROLE_LABELS] || event.operator_role}</span>
                    <span>·</span>
                    <span>{event.created_at?.slice(0, 16)}</span>
                  </div>
                </div>
              </div>
            ))}

            {/* 归档 */}
            {form.status === 'archived' && (
              <div className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div className="w-3 h-3 rounded-full mt-1.5 bg-gray-600" />
                </div>
                <div className="pb-1 flex-1">
                  <div className="text-sm font-medium text-text-primary">复核归档</div>
                  <div className="text-xs text-text-secondary mt-0.5">合作社复核负责人</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 审计备注 */}
        <AuditNotes formId={formId} role={role} />
      </div>

      {/* 补正弹窗 */}
      {showSupplement && (
        <SupplementModal
          formId={formId}
          currentSection={form.current_section as Section}
          onClose={() => setShowSupplement(false)}
          onSuccess={handleSupplementSuccess}
        />
      )}

      {/* 办理审核弹窗 */}
      {showAdvance && (
        <AdvanceFormDialog
          formId={formId}
          currentSection={form.current_section as Section}
          onClose={() => setShowAdvance(false)}
          onSuccess={handleAdvanceSuccess}
        />
      )}
    </div>
  );
}

function MapPin({ size }: { size: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 10c0 7-8 13-8 13s-8-6-8-13a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}
