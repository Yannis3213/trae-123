import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from '@remix-run/react';
import dayjs from 'dayjs';
import AppLayout from '~/components/AppLayout';
import { AuthProvider, useAuth } from '~/lib/auth-context';
import { api, ApprovalFormBase, ApprovalsListResponse } from '~/lib/api';
import {
  APPROVAL_STATUS, APPROVAL_STATUS_COLORS, APPROVAL_STATUS_NAMES, ApprovalStatus,
  URGENCY_COLORS, URGENCY_NAMES, URGENCY_TEXT_COLORS, UrgencyLevel, ROLES,
  REVIEW_STATUS_COLORS, REVIEW_STATUS_NAMES, ACTION_LABELS, AllowedAction, ALLOWED_ACTIONS
} from '~/lib/constants';
import { toast, ConfirmModal, Modal } from '~/components/Toast';

type Stats = ApprovalsListResponse['stats'];

function ApprovalsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [list, setList] = useState<ApprovalFormBase[]>([]);
  const [stats, setStats] = useState<Stats>({ draft: 0, supplement: 0, pending_review: 0, archived: 0, total: 0 });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const currentStatus = (params.get('status') || 'all') as string;
  const keyword = params.get('keyword') || '';
  const urgency = params.get('urgency') || 'all';
  const page = Number(params.get('page') || 1);
  const pageSize = 20;

  const [selected, setSelected] = useState<number[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [batchAction, setBatchAction] = useState<AllowedAction | null>(null);
  const [batchReason, setBatchReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmPayload, setConfirmPayload] = useState<{ action: AllowedAction; id?: number; content?: string } | null>(null);

  const [form, setForm] = useState({
    exhibition_name: '', booth_no: '', exhibitor_name: '', contact_person: '',
    contact_phone: '', build_area: 0, build_start_date: '', build_end_date: '',
    deadline: '', remark: ''
  });

  const loadData = async () => {
    setLoading(true);
    const res = await api.listApprovals({
      status: currentStatus !== 'all' ? currentStatus : undefined,
      keyword: keyword || undefined,
      urgency: urgency !== 'all' ? urgency : undefined,
      page,
      page_size: pageSize
    });
    setLoading(false);
    if (res.code === 0 && res.data) {
      setList(res.data.list || []);
      setTotal(res.data.total || 0);
      setStats(res.data.stats || { draft: 0, supplement: 0, pending_review: 0, archived: 0, total: 0 });
    } else {
      toast.error(res.message || '加载失败');
    }
  };

  useEffect(() => {
    if (user) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, currentStatus, keyword, urgency, page]);

  const statusGroups = useMemo(() => ([
    { key: 'all', label: '全部', count: stats.total, color: 'from-slate-500 to-slate-600', icon: '📊' },
    { key: 'draft', label: '草稿', count: stats.draft + stats.supplement, color: 'from-gray-500 to-slate-600', icon: '📝' },
    { key: 'pending_review', label: '待复核', count: stats.pending_review, color: 'from-blue-500 to-indigo-600', icon: '⏳' },
    { key: 'archived', label: '已归档', count: stats.archived, color: 'from-emerald-500 to-teal-600', icon: '✅' },
  ]), [stats]);

  const allSelected = list.length > 0 && selected.length === list.filter(x => x.allowed_actions.length > 0).length;

  const toggleAll = () => {
    if (allSelected) {
      setSelected([]);
    } else {
      setSelected(list.filter(x => x.allowed_actions.length > 0).map(x => x.id));
    }
  };

  const toggleOne = (id: number) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleCreate = async () => {
    if (!form.exhibition_name || !form.booth_no || !form.exhibitor_name || !form.deadline) {
      toast.warning('请填写展会名称、展位号、展商名称和截止日期');
      return;
    }
    const res = await api.createApproval({
      ...form,
      build_area: Number(form.build_area) || 0
    });
    if (res.code === 0) {
      toast.success('创建成功');
      setCreateOpen(false);
      setForm({ exhibition_name: '', booth_no: '', exhibitor_name: '', contact_person: '', contact_phone: '', build_area: 0, build_start_date: '', build_end_date: '', deadline: '', remark: '' });
      loadData();
    } else {
      toast.error(res.message || '创建失败');
    }
  };

  const doSingleAction = async (action: AllowedAction, id: number, extra?: any) => {
    let res: any;
    switch (action) {
      case ALLOWED_ACTIONS.SUBMIT:
        res = await api.submitApproval(id); break;
      case ALLOWED_ACTIONS.RESUBMIT:
        res = await api.resubmitApproval(id, extra?.remark); break;
      case ALLOWED_ACTIONS.SUPPLEMENT:
        res = await api.supplementApproval(id, extra?.reason || ''); break;
      case ALLOWED_ACTIONS.PROCESS:
        res = await api.processApproval(id, extra?.remark); break;
      case ALLOWED_ACTIONS.ARCHIVE:
        res = await api.archiveApproval(id, extra?.remark); break;
      case ALLOWED_ACTIONS.RETURN:
        res = await api.returnApproval(id, extra?.reason || ''); break;
      case ALLOWED_ACTIONS.DELETE:
        res = await api.deleteApproval(id); break;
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

  const handleBatchAction = async () => {
    if (!batchAction || selected.length === 0) return;
    const reason = (batchAction === ALLOWED_ACTIONS.SUPPLEMENT || batchAction === ALLOWED_ACTIONS.RETURN) ? batchReason.trim() : undefined;
    const res = await api.batchApprovals(selected, batchAction, reason);
    if (res.code === 0) {
      toast.success(res.message || `批量操作完成：成功${res.data?.success_count ?? 0}，失败${res.data?.fail_count ?? 0}`);
      setBatchAction(null);
      setBatchReason('');
      setSelected([]);
      loadData();
    } else {
      toast.error(res.message || '批量操作失败');
    }
  };

  const availableBatch = useMemo((): AllowedAction[] => {
    if (!user) return [];
    if (user.role === ROLES.REGISTRAR) return [ALLOWED_ACTIONS.DELETE];
    if (user.role === ROLES.SUPERVISOR) return [ALLOWED_ACTIONS.SUPPLEMENT, ALLOWED_ACTIONS.PROCESS];
    if (user.role === ROLES.REVIEWER) return [ALLOWED_ACTIONS.ARCHIVE];
    return [];
  }, [user]);

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statusGroups.map(g => {
          const isActive = currentStatus === g.key;
          return (
            <button
              key={g.key}
              onClick={() => { setParams(p => { p.set('status', g.key); p.set('page', '1'); return p; }); }}
              className={`p-5 rounded-xl text-left transition-all group
                ${isActive
                  ? `bg-gradient-to-br ${g.color} text-white shadow-lg scale-[1.02]`
                  : 'bg-white border border-slate-200 hover:shadow-md hover:border-slate-300'}`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`text-2xl ${isActive ? '' : 'opacity-80'}`}>{g.icon}</div>
                <div className={`text-3xl font-bold ${isActive ? '' : 'text-slate-800'}`}>{g.count}</div>
              </div>
              <div className={`text-sm font-medium ${isActive ? 'text-white/90' : 'text-slate-600'}`}>
                {g.label}
                {g.key === 'draft' && <span className={`ml-1 text-xs ${isActive ? 'text-white/70' : 'text-slate-400'}`}>(含退回补正{stats.supplement})</span>}
              </div>
              <div className={`text-xs mt-1 ${isActive ? 'text-white/70' : 'text-slate-400'}`}>
                {isActive ? '当前筛选中' : '点击筛选'}
              </div>
            </button>
          );
        })}
      </div>

      <div className="card">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <input
                className="input pl-9 w-72"
                placeholder="搜索单号 / 展商 / 展位 / 展会"
                value={keyword}
                onChange={e => setParams(p => { p.set('keyword', e.target.value); p.set('page', '1'); return p; })}
              />
              <span className="absolute left-3 top-2.5 text-slate-400 text-sm">🔍</span>
            </div>
            <select
              className="input w-36"
              value={urgency}
              onChange={e => setParams(p => { p.set('urgency', e.target.value); p.set('page', '1'); return p; })}
            >
              <option value="all">全部预警</option>
              <option value="normal">🟢 正常</option>
              <option value="warning">🟠 临期(2天内)</option>
              <option value="overdue">🔴 已逾期</option>
            </select>

            {selected.length > 0 && availableBatch.length > 0 && (
              <div className="flex items-center gap-2 ml-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200">
                <span className="text-sm text-blue-700">已选 {selected.length} 条</span>
                <select
                  className="input w-auto py-1.5 text-xs h-auto"
                  value={batchAction || ''}
                  onChange={e => {
                    if (!e.target.value) { setBatchAction(null); return; }
                    setBatchAction(e.target.value);
                    if (e.target.value === 'supplement' || e.target.value === 'return') {
                      setConfirmOpen(true);
                    } else {
                      setConfirmPayload({ action: `批量${e.target.value === 'delete' ? '删除' : e.target.value === 'supplement' ? '退回补正' : e.target.value === 'process' ? '办理送审' : '归档'}` });
                      setTimeout(() => setConfirmOpen(true), 0);
                    }
                  }}
                >
                  <option value="">批量操作...</option>
                  {availableBatch.map(a => (
                    <option key={a} value={a}>
                      {a === 'delete' ? '🗑 批量删除草稿' :
                       a === 'supplement' ? '↩ 批量退回补正' :
                       a === 'process' ? '✅ 批量办理送审' :
                       a === 'archive' ? '📦 批量归档' : a}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button className="btn-default" onClick={loadData}>🔄 刷新</button>
            {user?.role === ROLES.REGISTRAR && (
              <button className="btn-primary" onClick={() => setCreateOpen(true)}>＋ 新建审批单</button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 text-left">
                {user?.role !== ROLES.REVIEWER && availableBatch.length > 0 && (
                  <th className="px-4 py-3 w-10">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} className="rounded border-slate-300" />
                  </th>
                )}
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">单号</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">展会 / 展位</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">展商 / 联系人</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">面积</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">截止日期</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">预警</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">状态</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">处理人</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr><td colSpan={10} className="py-12 text-center text-slate-400 text-sm">加载中...</td></tr>
              )}
              {!loading && list.length === 0 && (
                <tr><td colSpan={10} className="py-16 text-center">
                  <div className="text-5xl mb-3 opacity-30">📭</div>
                  <div className="text-sm text-slate-500">暂无符合条件的审批单</div>
                </td></tr>
              )}
              {list.map(item => (
                <tr key={item.id} className="hover:bg-slate-50/60 transition">
                  {user?.role !== ROLES.REVIEWER && availableBatch.length > 0 && (
                    <td className="table-cell">
                      <input
                        type="checkbox"
                        checked={selected.includes(item.id)}
                        disabled={item.allowed_actions.length === 0}
                        onChange={() => toggleOne(item.id)}
                        className="rounded border-slate-300 disabled:opacity-40"
                      />
                    </td>
                  )}
                  <td className="table-cell">
                    <button onClick={() => navigate(`/approvals/${item.id}`)} className="text-blue-600 hover:text-blue-700 font-mono text-xs hover:underline">
                      {item.form_no}
                    </button>
                  </td>
                  <td className="table-cell">
                    <div className="font-medium text-slate-800">{item.exhibition_name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">展位: {item.booth_no}</div>
                  </td>
                  <td className="table-cell">
                    <div className="font-medium text-slate-800">{item.exhibitor_name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{item.contact_person || '-'}</div>
                  </td>
                  <td className="table-cell">{item.build_area || 0} ㎡</td>
                  <td className="table-cell">
                    <div className={`font-medium ${URGENCY_TEXT_COLORS[item.urgency]}`}>{item.deadline}</div>
                    <div className="text-xs text-slate-400 mt-0.5">创建于 {dayjs(item.created_at).format('MM-DD HH:mm')}</div>
                  </td>
                  <td className="table-cell">
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${URGENCY_COLORS[item.urgency]}`}></span>
                      <span className={`text-xs font-medium ${URGENCY_TEXT_COLORS[item.urgency]}`}>
                        {URGENCY_NAMES[item.urgency]}
                      </span>
                    </div>
                  </td>
                  <td className="table-cell">
                    <span className={`badge ${APPROVAL_STATUS_COLORS[item.status]}`}>{item.status_name}</span>
                  </td>
                  <td className="table-cell text-sm text-slate-600">{item.current_handler || item.creator_name || '-'}</td>
                  <td className="table-cell">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        className="px-2 py-1 text-xs rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                        onClick={() => navigate(`/approvals/${item.id}`)}
                      >详情</button>
                      {item.allowed_actions.map(act => {
                        const label = ACTION_LABELS[act] || act;
                        const variant: Record<AllowedAction, string> = {
                          edit: 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100',
                          save_draft: 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100',
                          delete: 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100',
                          archive: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
                          submit: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
                          resubmit: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
                          process: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100',
                          supplement: 'bg-orange-50 text-orange-600 border-orange-200 hover:bg-orange-100',
                          return: 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100',
                        }[act] || 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100';
                        return (
                          <button
                            key={act}
                            className={`px-2 py-1 text-xs rounded border ${variant}`}
                            onClick={() => {
                              if (act === ALLOWED_ACTIONS.DELETE) {
                                setConfirmPayload({ action: ALLOWED_ACTIONS.DELETE, id: item.id, content: `确定删除审批单「${item.form_no}」？此操作不可恢复。` });
                                setConfirmOpen(true);
                              } else if (act === ALLOWED_ACTIONS.SUPPLEMENT || act === ALLOWED_ACTIONS.RETURN) {
                                setConfirmPayload({ action: act, id: item.id });
                                setConfirmOpen(true);
                              } else {
                                doSingleAction(act, item.id);
                              }
                            }}
                          >{label}</button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {total > 0 && (
          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between">
            <div className="text-sm text-slate-500">共 {total} 条，第 {page} / {totalPages || 1} 页</div>
            <div className="flex items-center gap-1">
              <button
                className="btn-default px-3 py-1.5 text-xs"
                disabled={page <= 1}
                onClick={() => setParams(p => { p.set('page', String(page - 1)); return p; })}
              >上一页</button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let p = i + 1;
                if (totalPages > 5) {
                  if (page > 3) p = page - 2 + i;
                  if (p > totalPages) p = totalPages - 4 + i;
                }
                return (
                  <button
                    key={p}
                    disabled={p < 1 || p > totalPages}
                    className={`px-3 py-1.5 text-xs rounded ${page === p ? 'bg-blue-600 text-white' : 'btn-default'}`}
                    onClick={() => setParams(pr => { pr.set('page', String(p)); return pr; })}
                  >{p}</button>
                );
              })}
              <button
                className="btn-default px-3 py-1.5 text-xs"
                disabled={page >= totalPages}
                onClick={() => setParams(p => { p.set('page', String(page + 1)); return p; })}
              >下一页</button>
            </div>
          </div>
        )}
      </div>

      <Modal open={createOpen} title="新建搭建审批单" onClose={() => setCreateOpen(false)}
        width="w-[600px]"
        footer={<>
          <button className="btn-default" onClick={() => setCreateOpen(false)}>取消</button>
          <button className="btn-primary" onClick={handleCreate}>创建</button>
        </>}>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><label className="label">展会名称 *</label>
            <input className="input" value={form.exhibition_name}
              onChange={e => setForm(f => ({ ...f, exhibition_name: e.target.value }))} placeholder="如：2024上海国际汽车展" /></div>
          <div><label className="label">展位号 *</label>
            <input className="input" value={form.booth_no}
              onChange={e => setForm(f => ({ ...f, booth_no: e.target.value }))} placeholder="如：W3-A08" /></div>
          <div><label className="label">搭建面积(㎡)</label>
            <input type="number" className="input" value={form.build_area || ''}
              onChange={e => setForm(f => ({ ...f, build_area: Number(e.target.value) }))} /></div>
          <div className="col-span-2"><label className="label">展商名称 *</label>
            <input className="input" value={form.exhibitor_name}
              onChange={e => setForm(f => ({ ...f, exhibitor_name: e.target.value }))} placeholder="参展公司全称" /></div>
          <div><label className="label">联系人</label>
            <input className="input" value={form.contact_person}
              onChange={e => setForm(f => ({ ...f, contact_person: e.target.value }))} /></div>
          <div><label className="label">联系电话</label>
            <input className="input" value={form.contact_phone}
              onChange={e => setForm(f => ({ ...f, contact_phone: e.target.value }))} /></div>
          <div><label className="label">搭建开始日期</label>
            <input type="date" className="input" value={form.build_start_date}
              onChange={e => setForm(f => ({ ...f, build_start_date: e.target.value }))} /></div>
          <div><label className="label">搭建结束日期</label>
            <input type="date" className="input" value={form.build_end_date}
              onChange={e => setForm(f => ({ ...f, build_end_date: e.target.value }))} /></div>
          <div className="col-span-2"><label className="label">审批截止日期 *</label>
            <input type="date" className="input" value={form.deadline}
              onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))} /></div>
          <div className="col-span-2"><label className="label">备注</label>
            <textarea className="input h-20 resize-none" value={form.remark}
              onChange={e => setForm(f => ({ ...f, remark: e.target.value }))} /></div>
        </div>
      </Modal>

      <Modal
        open={batchAction === ALLOWED_ACTIONS.SUPPLEMENT || batchAction === ALLOWED_ACTIONS.RETURN ? !!batchAction : false}
        title={batchAction === ALLOWED_ACTIONS.SUPPLEMENT ? '批量退回补正原因' : '批量退回原因'}
        onClose={() => { setBatchAction(null); setBatchReason(''); }}
        footer={<>
          <button className="btn-default" onClick={() => { setBatchAction(null); setBatchReason(''); }}>取消</button>
          <button className="btn-primary" onClick={handleBatchAction}>确认提交</button>
        </>}>
        <textarea
          className="input h-28 resize-none"
          placeholder={`请填写${batchAction === ALLOWED_ACTIONS.SUPPLEMENT ? '补正原因（标明缺料项、时间要求）' : '退回原因'}`}
          value={batchReason}
          onChange={e => setBatchReason(e.target.value)}
        />
      </Modal>

      <ConfirmModal
        open={confirmOpen}
        title={confirmPayload?.action === ALLOWED_ACTIONS.DELETE ? '⚠ 删除确认' : '操作确认'}
        content={confirmPayload?.content || (
          (confirmPayload?.action === ALLOWED_ACTIONS.SUPPLEMENT || confirmPayload?.action === ALLOWED_ACTIONS.RETURN)
            ? '请在下一步对话框中填写具体原因'
            : `确定执行${confirmPayload?.action || '此操作'}？`
        )}
        confirmText="确认"
        cancelText="取消"
        type={confirmPayload?.action === ALLOWED_ACTIONS.DELETE ? 'danger' : 'default'}
        onConfirm={() => {
          if (confirmPayload?.action === ALLOWED_ACTIONS.DELETE && confirmPayload.id) {
            doSingleAction(ALLOWED_ACTIONS.DELETE, confirmPayload.id);
          } else if ((confirmPayload?.action === ALLOWED_ACTIONS.SUPPLEMENT || confirmPayload?.action === ALLOWED_ACTIONS.RETURN) && confirmPayload?.id) {
            const reason = prompt(`请填写${confirmPayload.action === ALLOWED_ACTIONS.SUPPLEMENT ? '补正原因' : '退回原因'}：`);
            if (reason) doSingleAction(confirmPayload.action, confirmPayload.id!, { reason });
          } else if (batchAction) {
            if (batchAction !== ALLOWED_ACTIONS.SUPPLEMENT && batchAction !== ALLOWED_ACTIONS.RETURN) {
              handleBatchAction();
            }
          }
          setConfirmPayload(null);
        }}
        onCancel={() => { setConfirmPayload(null); if (!batchAction) setBatchAction(null); }}
      />
    </div>
  );
}

export default function ApprovalsWithLayout() {
  return (
    <AuthProvider>
      <AppLayout><ApprovalsPage /></AppLayout>
    </AuthProvider>
  );
}
