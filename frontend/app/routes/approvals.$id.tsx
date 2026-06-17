import { useEffect, useState } from 'react';
import { useNavigate, useParams } from '@remix-run/react';
import dayjs from 'dayjs';
import AppLayout from '~/components/AppLayout';
import { AuthProvider, useAuth } from '~/lib/auth-context';
import { api } from '~/lib/api';
import {
  APPROVAL_STATUS_COLORS, APPROVAL_STATUS_NAMES,
  URGENCY_COLORS, URGENCY_NAMES, URGENCY_TEXT_COLORS, UrgencyLevel,
  REVIEW_STATUS_COLORS, REVIEW_STATUS_NAMES, ROLES, ACTION_LABELS, AllowedAction
} from '~/lib/constants';
import { toast, ConfirmModal } from '~/components/Toast';

interface ApprovalDetail {
  id: number;
  form_no: string;
  exhibition_name: string;
  booth_no: string;
  exhibitor_name: string;
  contact_person: string;
  contact_phone: string;
  build_area: number;
  build_start_date: string;
  build_end_date: string;
  deadline: string;
  status: string;
  status_name: string;
  urgency: UrgencyLevel;
  urgency_name: string;
  remark: string;
  supplement_reason: string | null;
  current_handler: string | null;
  responsible_person: string | null;
  creator_name: string;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
  archived_at: string | null;
  allowed_actions: string[];
  modules_ready: { build_application: boolean; drawing_review: boolean; entry_release: boolean; };
  build_application: any;
  drawing_review: any;
  entry_release: any;
  audit_logs: any[];
}

function ApprovalDetailPage() {
  const { user } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState<ApprovalDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState<{ open: boolean; action?: string; title?: string; content?: string; danger?: boolean }>({ open: false });

  const approvalId = Number(id);

  const loadData = async () => {
    if (!approvalId) return;
    setLoading(true);
    const res = await api.getApproval(approvalId);
    setLoading(false);
    if (res.code === 0 && res.data) {
      setData(res.data);
    } else {
      toast.error(res.message || '加载失败');
    }
  };

  useEffect(() => {
    if (user) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id]);

  const doAction = async (action: string, extra?: any) => {
    let res: any;
    switch (action) {
      case 'submit':
        res = await api.submitApproval(approvalId); break;
      case 'resubmit':
        res = await api.resubmitApproval(approvalId, extra?.reason || extra?.remark); break;
      case 'supplement':
        res = await api.supplementApproval(approvalId, extra?.reason || ''); break;
      case 'process':
        res = await api.processApproval(approvalId, extra?.remark); break;
      case 'archive':
        res = await api.archiveApproval(approvalId, extra?.remark); break;
      case 'return':
        res = await api.returnApproval(approvalId, extra?.reason || ''); break;
      default:
        return;
    }
    if (res.code === 0) {
      toast.success(res.message || '操作成功');
      loadData();
    } else {
      toast.error(res.message || '操作失败');
    }
  };

  const promptReasonAction = (action: string, label: string) => {
    const reason = window.prompt(`请填写${label}原因：`, '');
    if (reason !== null && reason.trim()) {
      doAction(action, { reason });
    } else if (reason !== null) {
      toast.warning('请填写具体原因');
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-slate-500">加载中...</div>;
  }
  if (!data) {
    return <div className="p-12 text-center text-slate-500">审批单不存在或无权限访问</div>;
  }

  const modules = [
    {
      key: 'build_application',
      label: '搭建申请',
      icon: '🏗',
      color: 'from-blue-500 to-indigo-600',
      route: `/build-application/${approvalId}`,
      data: data.build_application,
      fields: [
        { k: 'company_license', l: '营业执照' },
        { k: 'build_qualification', l: '搭建资质' },
        { k: 'worker_list', l: '工人名单' },
        { k: 'insurance_certificate', l: '保险凭证' },
        { k: 'safety_commitment', l: '安全承诺' },
      ]
    },
    {
      key: 'drawing_review',
      label: '图纸审核',
      icon: '📐',
      color: 'from-amber-500 to-orange-600',
      route: `/drawing-review/${approvalId}`,
      data: data.drawing_review,
      fields: [
        { k: 'layout_drawing', l: '平面布置图' },
        { k: 'structure_drawing', l: '结构施工图' },
        { k: 'electrical_drawing', l: '电气系统图' },
        { k: 'fire_safety_drawing', l: '消防布置图' },
      ]
    },
    {
      key: 'entry_release',
      label: '进场放行',
      icon: '🚪',
      color: 'from-emerald-500 to-teal-600',
      route: `/entry-release/${approvalId}`,
      data: data.entry_release,
      fields: [
        { k: 'worker_count', l: '工人数量' },
        { k: 'vehicle_info', l: '车辆信息' },
        { k: 'expected_entry_time', l: '预计进场' },
        { k: 'safety_training', l: '安全培训' },
        { k: 'emergency_contact', l: '紧急联系' },
        { k: 'pass_no', l: '通行证号' },
      ]
    },
  ] as const;

  const timeline = [
    { key: 'created', label: '登记员创建', desc: `展商服务维护入口数据\n创建人: ${data.creator_name}\n${data.created_at}`, done: true, color: 'bg-slate-500' },
    { key: 'submit', label: '提交申请', desc: '展商服务提交各业务模块', done: !!data.reviewed_at || data.status !== 'draft', color: 'bg-blue-500' },
    { key: 'review', label: '搭建审核办理', desc: data.reviewed_at ? `搭建审核主管核对通过\n${data.reviewed_at}` : '等待搭建审核核对过程', done: !!data.reviewed_at, color: 'bg-amber-500' },
    { key: 'archive', label: '项目负责人归档', desc: data.archived_at ? `展会主办方复核完成\n${data.archived_at}` : '等待项目负责人确认结果', done: !!data.archived_at, color: 'bg-emerald-500' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <button onClick={() => navigate('/approvals')} className="text-slate-400 hover:text-slate-600 text-lg">←</button>
            <h2 className="text-xl font-bold text-slate-800">
              搭建审批单详情
              <span className="ml-3 font-mono text-sm font-normal text-slate-500">{data.form_no}</span>
            </h2>
            <span className={`badge ${APPROVAL_STATUS_COLORS[data.status as keyof typeof APPROVAL_STATUS_COLORS]}`}>
              {data.status_name}
            </span>
          </div>
          <div className="text-sm text-slate-500">
            {data.exhibition_name} · 展位 {data.booth_no} · 展商：{data.exhibitor_name}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-default text-xs" onClick={loadData}>🔄 刷新</button>
          {data.allowed_actions.map(act => {
            const label: Record<string, string> = {
              ...ACTION_LABELS,
              submit: '提交审批', save_draft: '暂存草稿',
              resubmit: '补正后重新提交', process: '办理送复核',
              archive: '确认归档', return: '复核退回'
            };
            const btnClass: Record<string, string> = {
              delete: 'btn-danger', archive: 'btn-success', submit: 'btn-primary',
              resubmit: 'btn-primary', process: 'btn-warning',
              supplement: 'btn-warning', return: 'btn-danger'
            }[act] || 'btn-default';
            return (
              <button
                key={act}
                className={`${btnClass} text-xs`}
                onClick={() => {
                  if (act === 'edit') {
                    toast.info('请在下方各业务模块维护数据后，点击提交/办理按钮推进流程');
                  } else if (act === 'delete') {
                    setConfirm({ open: true, action: 'delete', title: '⚠ 删除确认', content: `确定删除审批单「${data.form_no}」？\n此操作不可恢复。`, danger: true });
                  } else if (act === 'supplement' || act === 'return') {
                    promptReasonAction(act, label[act] || act);
                  } else {
                    setConfirm({
                      open: true, action: act,
                      title: `确认：${label[act]}`,
                      content: `确定对审批单「${data.form_no}」执行「${label[act]}」？\n\n当前状态：${data.status_name}`
                    });
                  }
                }}
              >{label[act] || act}</button>
            );
          })}
        </div>
      </div>

      {data.supplement_reason && (
        <div className="p-4 rounded-xl border-l-4 border-amber-400 bg-amber-50/60">
          <div className="flex items-start gap-3">
            <span className="text-xl">⚠</span>
            <div className="flex-1">
              <div className="font-semibold text-sm text-amber-800 mb-1">退回补正说明</div>
              <div className="text-sm text-amber-700 whitespace-pre-line leading-6">{data.supplement_reason}</div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-8 space-y-6">
          <div className="card p-6">
            <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
              <span>📋</span> 基本信息
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4 text-sm">
              <Field label="展会名称" value={data.exhibition_name} full />
              <Field label="展位号" value={data.booth_no} />
              <Field label="搭建面积" value={`${data.build_area || 0} ㎡`} />
              <Field label="展商名称" value={data.exhibitor_name} full />
              <Field label="联系人" value={data.contact_person || '-'} />
              <Field label="联系电话" value={data.contact_phone || '-'} />
              <Field label="搭建开始日期" value={data.build_start_date || '-'} />
              <Field label="搭建结束日期" value={data.build_end_date || '-'} />
              <Field label="创建人" value={data.creator_name} />
            </div>
            {data.remark && <Field label="备注" value={data.remark} full />}
          </div>

          <div className="card p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                <span>🔗</span> 业务区（月底集中处理场景）
              </h3>
              <div className="text-xs text-slate-400">点击卡片进入详细处理</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {modules.map(m => {
                const reviewStatus = m.data?.review_status;
                const submitStatus = m.data?.submit_status;
                const filled = m.fields.some(f => (m.data as any)?.[f.k]);
                return (
                  <button
                    key={m.key}
                    onClick={() => navigate(m.route)}
                    className="group text-left p-5 rounded-xl border border-slate-200 hover:border-slate-300 hover:shadow-md transition bg-gradient-to-br from-white to-slate-50"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${m.color} text-white flex items-center justify-center text-lg shadow-sm`}>
                        {m.icon}
                      </div>
                      {reviewStatus && reviewStatus !== 'pending' ? (
                        <span className={`badge ${REVIEW_STATUS_COLORS[reviewStatus as keyof typeof REVIEW_STATUS_COLORS]}`}>
                          {REVIEW_STATUS_NAMES[reviewStatus as keyof typeof REVIEW_STATUS_NAMES]}
                        </span>
                      ) : submitStatus === 'approved' ? (
                        <span className="badge bg-blue-50 text-blue-600">已提交</span>
                      ) : filled ? (
                        <span className="badge bg-slate-50 text-slate-500">待提交</span>
                      ) : (
                        <span className="badge bg-slate-100 text-slate-400">未填写</span>
                      )}
                    </div>
                    <div className="font-semibold text-slate-800 group-hover:text-blue-600 transition">{m.label}</div>
                    <div className="mt-2 space-y-1">
                      {m.fields.slice(0, 3).map(f => {
                        const v = (m.data as any)?.[f.k];
                        return (
                          <div key={f.k} className="flex items-center gap-1.5 text-xs">
                            <span className={v ? 'text-emerald-500' : 'text-slate-300'}>{v ? '✓' : '○'}</span>
                            <span className={v ? 'text-slate-600' : 'text-slate-400'}>{f.l}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 pt-3 border-t border-dashed border-slate-200 flex items-center justify-between text-xs">
                      <span className="text-slate-400">查看详情</span>
                      <span className="text-slate-300 group-hover:text-blue-500 group-hover:translate-x-1 transition">→ 跳转搭建审批单详情处理</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card p-6">
            <h3 className="text-sm font-bold text-slate-700 mb-5 flex items-center gap-2">
              <span>📜</span> 审计轨迹 / 操作记录
            </h3>
            <div className="relative pl-5 border-l border-slate-200 space-y-4">
              {data.audit_logs?.length === 0 && (
                <div className="text-sm text-slate-400">暂无操作记录</div>
              )}
              {(data.audit_logs || []).slice(0, 30).map((log: any) => (
                <div key={log.id} className="relative">
                  <div className={`absolute -left-[26px] top-1.5 w-3 h-3 rounded-full border-2 border-white ${
                    log.module === '搭建审批单' ? 'bg-blue-500' :
                    log.module === '搭建申请' ? 'bg-indigo-500' :
                    log.module === '图纸审核' ? 'bg-amber-500' :
                    log.module === '进场放行' ? 'bg-emerald-500' : 'bg-slate-400'
                  } shadow`}></div>
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex-1">
                      <div className="text-sm text-slate-700">
                        <span className="font-medium">{log.user_name}</span>
                        <span className="mx-1.5 text-xs text-slate-400 px-1.5 py-0.5 rounded bg-slate-100">{log.module}</span>
                        <span className="text-slate-800">{log.action}</span>
                      </div>
                      {log.remark && (
                        <div className="mt-1 text-xs text-slate-500 whitespace-pre-line leading-5 max-w-xl">{log.remark}</div>
                      )}
                      {log.old_status && log.new_status && log.old_status !== log.new_status && (
                        <div className="mt-1 text-xs">
                          <span className={`mr-2 px-2 py-0.5 rounded border ${APPROVAL_STATUS_COLORS[log.old_status as keyof typeof APPROVAL_STATUS_COLORS]}`}>
                            {APPROVAL_STATUS_NAMES[log.old_status as keyof typeof APPROVAL_STATUS_NAMES]}
                          </span>
                          <span className="text-slate-400 mx-1">→</span>
                          <span className={`px-2 py-0.5 rounded border ${APPROVAL_STATUS_COLORS[log.new_status as keyof typeof APPROVAL_STATUS_COLORS]}`}>
                            {APPROVAL_STATUS_NAMES[log.new_status as keyof typeof APPROVAL_STATUS_NAMES]}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 font-mono whitespace-nowrap">{dayjs(log.created_at).format('MM-DD HH:mm:ss')}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="col-span-12 lg:col-span-4 space-y-6">
          <div className="card p-6">
            <h3 className="text-sm font-bold text-slate-700 mb-4 flex items-center gap-2">
              <span>⏰</span> 到期预警 / 责任人
            </h3>
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50">
                <span className={`w-3 h-3 rounded-full ${URGENCY_COLORS[data.urgency]} shadow animate-pulse`}></span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-slate-400">预警级别</div>
                  <div className={`font-semibold ${URGENCY_TEXT_COLORS[data.urgency]}`}>
                    {URGENCY_NAMES[data.urgency]}
                    {data.urgency === 'overdue' && <span className="ml-2 text-xs text-red-500 animate-pulse">已逾期</span>}
                    {data.urgency === 'warning' && <span className="ml-2 text-xs text-amber-500">2天内到期</span>}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="text-xs text-slate-400 mb-1">截止日期</div>
                  <div className={`font-medium ${URGENCY_TEXT_COLORS[data.urgency]}`}>{data.deadline}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="text-xs text-slate-400 mb-1">剩余时间</div>
                  <div className={`font-medium ${URGENCY_TEXT_COLORS[data.urgency]}`}>
                    {(() => {
                      const d = dayjs(data.deadline).diff(dayjs(), 'day');
                      if (d < 0) return `已逾期 ${-d} 天`;
                      if (d === 0) return '今天到期';
                      return `${d} 天`;
                    })()}
                  </div>
                </div>
              </div>
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/40">
                <div className="text-xs text-amber-600 mb-1">当前节点责任人</div>
                <div className="font-medium text-amber-800">{data.current_handler || data.responsible_person || data.creator_name}</div>
                <div className="text-xs text-amber-500 mt-1">如超时将问责上述处理人</div>
              </div>
            </div>
          </div>

          <div className="card p-6">
            <h3 className="text-sm font-bold text-slate-700 mb-5 flex items-center gap-2">
              <span>🔄</span> 流程进度
            </h3>
            <div className="relative pl-2 space-y-5">
              {timeline.map((t, idx) => (
                <div key={t.key} className="relative">
                  {idx < timeline.length - 1 && (
                    <div className={`absolute left-[7px] top-7 w-0.5 h-[calc(100%+12px)] ${t.done ? 'bg-emerald-200' : 'bg-slate-200'}`}></div>
                  )}
                  <div className="flex items-start gap-3">
                    <div className={`w-4 h-4 rounded-full border-2 ${t.done ? 'border-emerald-500' : 'border-slate-300 bg-white'} flex items-center justify-center flex-shrink-0 mt-0.5`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${t.done ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                    </div>
                    <div className="flex-1 min-w-0 pb-1">
                      <div className={`text-sm font-medium ${t.done ? 'text-slate-800' : 'text-slate-500'}`}>{t.label}</div>
                      <div className={`text-xs mt-0.5 whitespace-pre-line leading-5 ${t.done ? 'text-slate-600' : 'text-slate-400'}`}>{t.desc}</div>
                    </div>
                    <span className={`text-xs ${t.done ? 'text-emerald-500' : 'text-slate-300'}`}>{t.done ? '✓' : '○'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-6 text-xs text-slate-400 space-y-1">
            <div className="flex justify-between"><span>创建时间</span><span className="font-mono">{data.created_at}</span></div>
            <div className="flex justify-between"><span>最后更新</span><span className="font-mono">{data.updated_at}</span></div>
            {data.reviewed_at && <div className="flex justify-between"><span>办理时间</span><span className="font-mono">{data.reviewed_at}</span></div>}
            {data.archived_at && <div className="flex justify-between"><span>归档时间</span><span className="font-mono text-emerald-600">{data.archived_at}</span></div>}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirm.open}
        title={confirm.title || '确认操作'}
        content={confirm.content}
        type={confirm.danger ? 'danger' : 'default'}
        onConfirm={() => {
          if (confirm.action && confirm.action !== 'edit') doAction(confirm.action);
          setConfirm({ open: false });
        }}
        onCancel={() => setConfirm({ open: false })}
      />
    </div>
  );
}

function Field({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <div className={full ? 'col-span-full' : ''}>
      <div className="text-xs text-slate-400 mb-1">{label}</div>
      <div className="text-slate-700">{value || '-'}</div>
    </div>
  );
}

export default function DetailWithLayout() {
  return (
    <AuthProvider>
      <AppLayout><ApprovalDetailPage /></AppLayout>
    </AuthProvider>
  );
}
