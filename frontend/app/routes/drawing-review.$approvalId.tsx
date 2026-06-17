import { useEffect, useState } from 'react';
import { useNavigate, useParams } from '@remix-run/react';
import dayjs from 'dayjs';
import AppLayout from '~/components/AppLayout';
import { AuthProvider, useAuth } from '~/lib/auth-context';
import { api } from '~/lib/api';
import { APPROVAL_STATUS, APPROVAL_STATUS_COLORS, APPROVAL_STATUS_NAMES, REVIEW_STATUS, REVIEW_STATUS_COLORS, REVIEW_STATUS_NAMES, ROLES } from '~/lib/constants';
import { toast } from '~/components/Toast';

const MODULE_CONFIG = {
  icon: '📐',
  title: '图纸审核',
  subtitle: '月底集中处理场景 · 搭建审核核对过程',
  apiBase: '/drawing-review',
  fields: [
    { key: 'layout_drawing', label: '展位平面布置图', type: 'text', required: true, placeholder: '文件编号/版本号' },
    { key: 'structure_drawing', label: '展台结构施工图', type: 'text', required: true, placeholder: '含受力计算书' },
    { key: 'electrical_drawing', label: '电气系统图', type: 'text', required: true, placeholder: '配电、照明、接地图' },
    { key: 'fire_safety_drawing', label: '消防设施布置图', type: 'text', required: true, placeholder: '喷淋、烟感、灭火器' },
    { key: 'submit_remark', label: '说明备注', type: 'textarea', required: false, placeholder: '设计说明或特殊标注' },
  ]
};

function DrawingReviewPage() {
  const { user } = useAuth();
  const { approvalId } = useParams();
  const navigate = useNavigate();
  const id = Number(approvalId);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [reviewRemark, setReviewRemark] = useState('');
  const [suggestion, setSuggestion] = useState('');

  const loadData = async () => {
    if (!id) return;
    setLoading(true);
    const res = await api.getDrawingReview(id);
    setLoading(false);
    if (res.code === 0 && res.data) {
      setData(res.data);
      const base: Record<string, any> = {};
      MODULE_CONFIG.fields.forEach(f => { base[f.key] = (res.data as any)[f.key] || ''; });
      setForm(base);
      setSuggestion((res.data as any).reviewer_suggestion || '');
    } else toast.error(res.message || '加载失败');
  };

  useEffect(() => { if (user) loadData(); }, [user, id]);

  const canEdit = user?.role === ROLES.REGISTRAR && [APPROVAL_STATUS.DRAFT, APPROVAL_STATUS.SUPPLEMENT].includes(data?.approval_info?.status || '');
  const canReview = user?.role === ROLES.SUPERVISOR;

  const handleSave = async (action: 'save' | 'submit') => {
    if (action === 'submit') {
      const missing = MODULE_CONFIG.fields.filter(f => f.required && !String(form[f.key] || '').trim());
      if (missing.length) { toast.warning(`请上传：${missing.map(m => m.label).join('、')}`); return; }
    }
    setSaving(true);
    const res = await api.updateDrawingReview(id, form);
    if (res.code !== 0) { toast.error(res.message || '保存失败'); setSaving(false); return; }
    if (action === 'submit') {
      const r2 = await api.submitDrawingReview(id);
      setSaving(false);
      if (r2.code === 0) { toast.success(r2.message || '提交成功'); loadData(); }
      else toast.error(r2.message || '提交失败');
    } else { setSaving(false); toast.success('已保存'); loadData(); }
  };

  const handleReview = async (status: 'approved' | 'rejected') => {
    if (status === 'rejected' && !reviewRemark.trim()) { toast.warning('请填写驳回原因'); return; }
    setSaving(true);
    const reviewStatus = status === 'approved' ? REVIEW_STATUS.APPROVED : REVIEW_STATUS.REJECTED;
    const remark = reviewRemark + (suggestion ? `\n\n审核意见：${suggestion}` : '');
    const res = await api.reviewDrawingReview(id, reviewStatus, remark);
    setSaving(false);
    if (res.code === 0) { toast.success(res.message || '审核成功'); setReviewRemark(''); setSuggestion(''); loadData(); }
    else toast.error(res.message || '审核失败');
  };

  if (loading || !data) return <div className="p-12 text-center text-slate-500">加载中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <button onClick={() => navigate(`/approvals/${id}`)} className="text-slate-400 hover:text-slate-600 text-lg">←</button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center text-xl">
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
              <button className="btn-primary text-xs" disabled={saving} onClick={() => handleSave('submit')}>📤 提交(自动通过)</button>
            </>
          )}
          {canReview && (
            <>
              <button className="btn-danger text-xs" disabled={saving} onClick={() => handleReview('rejected')}>❌ 驳回</button>
              <button className="btn-success text-xs" disabled={saving} onClick={() => handleReview('approved')}>✅ 审核通过</button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-8 space-y-6">
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-700">图纸清单（点击展开详情）</h3>
              {!canEdit && <span className="text-xs text-slate-400">当前状态不可编辑</span>}
            </div>
            <div className="space-y-4">
              {MODULE_CONFIG.fields.map(f => (
                <div key={f.key} className="p-4 rounded-lg border border-slate-200 bg-slate-50/50">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-slate-700">
                      {f.label}
                      {f.required && <span className="text-red-500 ml-0.5">*</span>}
                    </label>
                    {(form[f.key] || (data as any)?.[f.key]) && (
                      <span className="text-xs text-emerald-600 font-medium">✓ 已上传</span>
                    )}
                  </div>
                  {f.type === 'textarea' ? (
                    <textarea
                      className="input h-20 resize-none bg-white"
                      disabled={!canEdit}
                      placeholder={f.placeholder}
                      value={form[f.key] || ''}
                      onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                    />
                  ) : (
                    <input
                      className="input bg-white"
                      disabled={!canEdit}
                      placeholder={f.placeholder}
                      value={form[f.key] || ''}
                      onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))}
                    />
                  )}
                </div>
              ))}
            </div>

            {canReview && (
              <div className="mt-8 pt-5 border-t border-dashed border-slate-200 space-y-4">
                <div>
                  <label className="label">审核意见 / 设计建议</label>
                  <textarea
                    className="input h-20 resize-none"
                    placeholder="如：结构安全、请增加消防通道宽度、电气需增加接地..."
                    value={suggestion}
                    onChange={e => setSuggestion(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">驳回原因（驳回时必填）</label>
                  <textarea
                    className="input h-16 resize-none"
                    placeholder="驳回时请说明具体问题"
                    value={reviewRemark}
                    onChange={e => setReviewRemark(e.target.value)}
                  />
                </div>
              </div>
            )}

            {suggestion && !canReview && (
              <div className="mt-6 p-4 rounded-lg border border-blue-200 bg-blue-50/40">
                <div className="text-xs font-semibold text-blue-700 mb-1.5">💡 审核意见</div>
                <div className="text-sm text-blue-800 whitespace-pre-line leading-6">{suggestion}</div>
              </div>
            )}
          </div>
        </div>

        <div className="col-span-12 lg:col-span-4 space-y-6">
          <div className="card p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-700">图纸审核状态</h3>
            <StatusRow label="提交状态" value={data.submit_status_name} color={REVIEW_STATUS_COLORS[data.submit_status as keyof typeof REVIEW_STATUS_COLORS]} />
            <StatusRow label="审核结果" value={data.review_status_name} color={REVIEW_STATUS_COLORS[data.review_status as keyof typeof REVIEW_STATUS_COLORS]} />
            <div className="pt-3 border-t border-dashed border-slate-200 space-y-2 text-xs text-slate-500">
              {data.submitted_at && <div className="flex justify-between"><span>提交</span><span className="font-mono">{dayjs(data.submitted_at).format('MM-DD HH:mm')}</span></div>}
              {data.reviewed_at && <div className="flex justify-between"><span>审核</span><span className="font-mono">{dayjs(data.reviewed_at).format('MM-DD HH:mm')}</span></div>}
            </div>
          </div>

          {data.review_remark && (
            <div className="card p-5 text-sm">
              <div className="text-xs font-semibold text-slate-500 mb-2">📝 审核备注</div>
              <div className="text-slate-700 whitespace-pre-line leading-6">{data.review_remark}</div>
            </div>
          )}

          <div className="card p-5 border-amber-200 bg-amber-50/40">
            <div className="text-xs font-semibold text-amber-700 mb-2">📖 审核要点</div>
            <div className="text-xs text-amber-700 space-y-1.5 leading-6">
              <div>✅ 结构安全：展台高度、承重、吊挂需复核</div>
              <div>✅ 电气规范：接地、线路敷设、功率匹配</div>
              <div>✅ 消防合规：通道宽度、灭火器配置、材料阻燃</div>
              <div className="pt-1 text-amber-600">驳回时需逐项说明补正要求</div>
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
      <AppLayout><DrawingReviewPage /></AppLayout>
    </AuthProvider>
  );
}
