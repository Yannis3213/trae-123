import { useEffect, useState } from 'react';
import { useNavigate, useParams } from '@remix-run/react';
import dayjs from 'dayjs';
import AppLayout from '~/components/AppLayout';
import { AuthProvider, useAuth } from '~/lib/auth-context';
import { api } from '~/lib/api';
import { APPROVAL_STATUS, APPROVAL_STATUS_COLORS, APPROVAL_STATUS_NAMES, REVIEW_STATUS, REVIEW_STATUS_COLORS, REVIEW_STATUS_NAMES, ROLES } from '~/lib/constants';
import { toast } from '~/components/Toast';

const MODULE_CONFIG = {
  icon: '🚪',
  title: '进场放行',
  subtitle: '月底集中处理场景 · 项目负责人最终确认',
  apiBase: '/entry-release',
  fields: [
    { key: 'worker_count', label: '进场工人数量（人）', type: 'number', required: true, placeholder: '如：15' },
    { key: 'vehicle_info', label: '进场车辆信息', type: 'textarea', required: true, placeholder: '车牌号、车型、司机信息...' },
    { key: 'equipment_list', label: '设备 / 工具清单', type: 'textarea', required: false, placeholder: '机械、电动工具、展具...' },
    { key: 'expected_entry_time', label: '预计进场时间', type: 'datetime-local', required: true, placeholder: '' },
    { key: 'safety_training', label: '安全培训记录', type: 'text', required: true, placeholder: '培训日期、参训人数、签字情况' },
    { key: 'emergency_contact', label: '现场紧急联系人', type: 'text', required: true, placeholder: '姓名、电话' },
    { key: 'submit_remark', label: '特殊情况说明', type: 'textarea', required: false, placeholder: '加班申请、超时情况等' },
  ]
};

function EntryReleasePage() {
  const { user } = useAuth();
  const { approvalId } = useParams();
  const navigate = useNavigate();
  const id = Number(approvalId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [reviewRemark, setReviewRemark] = useState('');

  const loadData = async () => {
    if (!id) return;
    setLoading(true);
    const res = await api.getEntryRelease(id);
    setLoading(false);
    if (res.code === 0 && res.data) {
      setData(res.data);
      const base: Record<string, any> = {};
      MODULE_CONFIG.fields.forEach(f => { base[f.key] = (res.data as any)[f.key] || ''; });
      setForm(base);
    } else toast.error(res.message || '加载失败');
  };

  useEffect(() => { if (user) loadData(); }, [user, id]);

  const canEdit = user?.role === ROLES.REGISTRAR && [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(data?.approval_info?.status || '');
  const canReview = user?.role === ROLES.SUPERVISOR;

  const handleSave = async (action: 'save' | 'submit') => {
    if (action === 'submit') {
      const missing = MODULE_CONFIG.fields.filter(f => f.required && !String(form[f.key] || '').trim());
      if (missing.length) { toast.warning(`请填写：${missing.map(m => m.label).join('、')}`); return; }
    }
    setSaving(true);
    const payload = { ...form };
    if (payload.worker_count) payload.worker_count = Number(payload.worker_count) || 0;
    const res = await api.updateEntryRelease(id, payload);
    if (res.code !== 0) { toast.error(res.message || '保存失败'); setSaving(false); return; }
    if (action === 'submit') {
      const r2 = await api.submitEntryRelease(id);
      setSaving(false);
      if (r2.code === 0) {
        if (r2.data?.pass_no) toast.success(`${r2.message} 通行证号：${r2.data.pass_no}`);
        else toast.success(r2.message || '提交成功');
        loadData();
      } else toast.error(r2.message || '提交失败');
    } else { setSaving(false); toast.success('已保存'); loadData(); }
  };

  const handleReview = async (status: 'approved' | 'rejected') => {
    if (status === 'rejected' && !reviewRemark.trim()) { toast.warning('请填写驳回原因'); return; }
    setSaving(true);
    const reviewStatus = status === 'approved' ? REVIEW_STATUS.APPROVED : REVIEW_STATUS.REJECTED;
    const res = await api.reviewEntryRelease(id, reviewStatus, reviewRemark);
    setSaving(false);
    if (res.code === 0) {
      if (res.data?.pass_no) toast.success(`审核通过，通行证号：${res.data.pass_no}`);
      else toast.success(res.message || '审核成功');
      setReviewRemark(''); loadData();
    } else toast.error(res.message || '审核失败');
  };

  if (loading || !data) return <div className="p-12 text-center text-slate-500">加载中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <button onClick={() => navigate(`/approvals/${id}`)} className="text-slate-400 hover:text-slate-600 text-lg">←</button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center text-xl">
              {MODULE_CONFIG.icon}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-800">
                {MODULE_CONFIG.title}
                <button onClick={() => navigate(`/approvals/${id}`)} className="ml-3 text-sm font-normal text-blue-600 hover:underline">
                  ↩ 回到搭建审批单详情
                </button>
              </h2>
              <div className="text-xs text-slate-400 mt-0.5">{MODULE_CONFIG.subtitle}</div>
            </div>
          </div>
          <div className="text-sm text-slate-500 flex items-center gap-3 flex-wrap">
            <span className="font-mono">{data.approval_info?.form_no}</span>
            <span>·</span>
            <span>{data.approval_info?.exhibitor_name}</span>
            <span>·</span>
            <span>展位 {data.approval_info?.booth_no}</span>
            <span className={`badge ml-2 ${APPROVAL_STATUS_COLORS[data.approval_info?.status as keyof typeof APPROVAL_STATUS_COLORS]}`}>
              {data.approval_info?.status_name}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-default text-xs" onClick={loadData}>🔄 刷新</button>
          {canEdit && (
            <>
              <button className="btn-default text-xs" disabled={saving} onClick={() => handleSave('save')}>💾 暂存</button>
              <button className="btn-primary text-xs" disabled={saving} onClick={() => handleSave('submit')}>📤 提交并生成通行</button>
            </>
          )}
          {canReview && (
            <>
              <button className="btn-danger text-xs" disabled={saving} onClick={() => handleReview('rejected')}>❌ 驳回</button>
              <button className="btn-success text-xs" disabled={saving} onClick={() => handleReview('approved')}>✅ 批准放行</button>
            </>
          )}
        </div>
      </div>

      {data.pass_no && (
        <div className="p-5 rounded-xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-teal-50">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-emerald-500 text-white flex items-center justify-center text-2xl">🎫</div>
              <div>
                <div className="text-xs text-emerald-600 font-medium">进场通行证号（已生成）</div>
                <div className="text-2xl font-bold font-mono text-emerald-700 tracking-wider">{data.pass_no}</div>
              </div>
            </div>
            <div className="text-right text-xs text-emerald-600 leading-6">
              <div>请凭此号在指定时间进场</div>
              <div>现场核查：工人身份证 + 安全培训</div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-8 space-y-6">
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-700">进场信息登记</h3>
              {!canEdit && <span className="text-xs text-slate-400">当前状态不可编辑</span>}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-5">
              <div>
                <label className="label">
                  进场工人数量<span className="text-red-500 ml-0.5">*</span>
                </label>
                <input
                  type="number" className="input" disabled={!canEdit}
                  placeholder="人数"
                  value={form.worker_count || ''}
                  onChange={e => setForm(p => ({ ...p, worker_count: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">
                  预计进场时间<span className="text-red-500 ml-0.5">*</span>
                </label>
                <input
                  type="datetime-local" className="input" disabled={!canEdit}
                  value={form.expected_entry_time || ''}
                  onChange={e => setForm(p => ({ ...p, expected_entry_time: e.target.value }))}
                />
              </div>
              <div className="col-span-full">
                <label className="label">
                  进场车辆信息<span className="text-red-500 ml-0.5">*</span>
                </label>
                <textarea
                  className="input h-16 resize-none" disabled={!canEdit}
                  placeholder="车牌号、车型、司机姓名手机"
                  value={form.vehicle_info || ''}
                  onChange={e => setForm(p => ({ ...p, vehicle_info: e.target.value }))}
                />
              </div>
              <div className="col-span-full">
                <label className="label">设备 / 工具 / 展具清单</label>
                <textarea
                  className="input h-16 resize-none" disabled={!canEdit}
                  placeholder="大型机械、电动工具、物料清单"
                  value={form.equipment_list || ''}
                  onChange={e => setForm(p => ({ ...p, equipment_list: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">
                  安全培训记录<span className="text-red-500 ml-0.5">*</span>
                </label>
                <input
                  className="input" disabled={!canEdit}
                  placeholder="如：2024-11-08 参训15人全部签字"
                  value={form.safety_training || ''}
                  onChange={e => setForm(p => ({ ...p, safety_training: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">
                  现场紧急联系人<span className="text-red-500 ml-0.5">*</span>
                </label>
                <input
                  className="input" disabled={!canEdit}
                  placeholder="姓名 + 手机号"
                  value={form.emergency_contact || ''}
                  onChange={e => setForm(p => ({ ...p, emergency_contact: e.target.value }))}
                />
              </div>
              <div className="col-span-full">
                <label className="label">特殊情况说明</label>
                <textarea
                  className="input h-16 resize-none" disabled={!canEdit}
                  placeholder="夜间加班申请、危险品进场等特殊情况"
                  value={form.submit_remark || ''}
                  onChange={e => setForm(p => ({ ...p, submit_remark: e.target.value }))}
                />
              </div>
            </div>

            {canReview && (
              <div className="mt-8 pt-5 border-t border-dashed border-slate-200">
                <label className="label">审核备注 / 驳回原因</label>
                <textarea
                  className="input h-20 resize-none"
                  placeholder="驳回时必填：说明进场问题（人数不符、车辆无报备、培训缺失等）"
                  value={reviewRemark}
                  onChange={e => setReviewRemark(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        <div className="col-span-12 lg:col-span-4 space-y-6">
          <div className="card p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-700">放行审核状态</h3>
            <StatusRow label="提交状态" value={data.submit_status_name} color={REVIEW_STATUS_COLORS[data.submit_status as keyof typeof REVIEW_STATUS_COLORS]} />
            <StatusRow label="放行审批" value={data.review_status_name} color={REVIEW_STATUS_COLORS[data.review_status as keyof typeof REVIEW_STATUS_COLORS]} />
            <div className="pt-3 border-t border-dashed border-slate-200 space-y-2 text-xs text-slate-500">
              {data.submitted_at && <div className="flex justify-between"><span>登记时间</span><span className="font-mono">{dayjs(data.submitted_at).format('MM-DD HH:mm')}</span></div>}
              {data.reviewed_at && <div className="flex justify-between"><span>审批时间</span><span className="font-mono">{dayjs(data.reviewed_at).format('MM-DD HH:mm')}</span></div>}
            </div>
          </div>

          {data.review_remark && (
            <div className="card p-5 text-sm">
              <div className="text-xs font-semibold text-slate-500 mb-2">📝 审批意见</div>
              <div className="text-slate-700 whitespace-pre-line leading-6">{data.review_remark}</div>
            </div>
          )}

          <div className="card p-5 border-emerald-200 bg-emerald-50/40">
            <div className="text-xs font-semibold text-emerald-700 mb-2">⚠️ 进场核查要点</div>
            <div className="text-xs text-emerald-700 space-y-1.5 leading-6">
              <div>① 核查工人身份证与备案名单一致</div>
              <div>② 车辆信息与报备一致，安检合格</div>
              <div>③ 全员佩戴安全帽、反光背心</div>
              <div>④ 特种作业人员持证上岗（电工、焊工）</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-slate-500">{label}</span>
      <span className={`badge ${color || 'bg-slate-100 text-slate-600 border-slate-200'}`}>{value || '-'}</span>
    </div>
  );
}

export default function Page() {
  return (
    <AuthProvider>
      <AppLayout><EntryReleasePage /></AppLayout>
    </AuthProvider>
  );
}
