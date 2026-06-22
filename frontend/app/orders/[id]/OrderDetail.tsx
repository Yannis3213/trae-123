'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth';
import { useOrderRefresh } from '../../../lib/orderRefresh';
import api, { GuestOrder, Evidence } from '../../../lib/api';

function fmtDate(s: string | null) {
  if (!s) return '-';
  return new Date(s).toLocaleString('zh-CN');
}

function statusBadge(s: string) {
  if (s === '待确认') return <span className="badge badge-pending">待确认</span>;
  if (s === '异常') return <span className="badge badge-abnormal">异常</span>;
  if (s === '已复查') return <span className="badge badge-reviewed">已复查</span>;
  return <span className="badge">{s}</span>;
}

function stepBadge(done: boolean, active: boolean, label: string) {
  const cls = done ? 'badge-step-done' : active ? 'badge-step-active' : 'badge-step-todo';
  return (
    <div className="flex items-center gap-2">
      <span className={`badge ${cls} w-7 h-7 justify-center`}>
        {done ? '✓' : active ? '→' : ' '}
      </span>
      <div className="text-xs">
        <div className={`font-medium ${done ? 'text-success' : active ? 'text-primary' : 'text-slate-500'}`}>{label}</div>
      </div>
    </div>
  );
}

interface EvidenceEditorProps {
  title: string;
  evidence: Evidence[];
  onChange: (e: Evidence[]) => void;
  disabled?: boolean;
}
function EvidenceEditor({ title, evidence, onChange, disabled }: EvidenceEditorProps) {
  const addItem = () => onChange([...evidence, { type: '', url: '', note: '' }]);
  const updItem = (i: number, k: keyof Evidence, v: string) => {
    const next = [...evidence];
    next[i] = { ...next[i], [k]: v };
    onChange(next);
  };
  const rmItem = (i: number) => onChange(evidence.filter((_, idx) => idx !== i));

  return (
    <div className="card">
      <div className="card-header !py-3">
        <span className="text-sm font-semibold text-slate-700">{title}</span>
        {!disabled && (
          <button type="button" onClick={addItem} className="btn-outline !py-1 text-xs">
            + 添加凭证
          </button>
        )}
      </div>
      <div className="card-body space-y-2">
        {evidence.length === 0 && (
          <div className="text-xs text-slate-400 py-2 text-center">暂无凭证</div>
        )}
        {evidence.map((it, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 items-start border border-slate-100 p-2 rounded">
            <div className="col-span-3">
              <label className="label !text-[11px]">类型</label>
              <input
                className="input !py-1 !text-xs"
                value={it.type}
                disabled={disabled}
                onChange={(e) => updItem(i, 'type', e.target.value)}
                placeholder="身份证/预订单..."
              />
            </div>
            <div className="col-span-4">
              <label className="label !text-[11px]">凭证URL</label>
              <input
                className="input !py-1 !text-xs"
                value={it.url || ''}
                disabled={disabled}
                onChange={(e) => updItem(i, 'url', e.target.value)}
                placeholder="/ev/xxx"
              />
            </div>
            <div className="col-span-4">
              <label className="label !text-[11px]">备注</label>
              <input
                className="input !py-1 !text-xs"
                value={it.note || ''}
                disabled={disabled}
                onChange={(e) => updItem(i, 'note', e.target.value)}
                placeholder="说明"
              />
            </div>
            {!disabled && (
              <div className="col-span-1 pt-6">
                <button onClick={() => rmItem(i)} className="text-red-500 text-xs hover:underline">删除</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OrderDetail({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const { refreshTrigger, triggerRefresh } = useOrderRefresh();
  const [order, setOrder] = useState<GuestOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'process' | 'evidence' | 'audit' | 'appeal'>('process');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [bookingEv, setBookingEv] = useState<Evidence[]>([]);
  const [checkinEv, setCheckinEv] = useState<Evidence[]>([]);
  const [checkoutEv, setCheckoutEv] = useState<Evidence[]>([]);
  const [checkinDate, setCheckinDate] = useState('');
  const [checkoutDate, setCheckoutDate] = useState('');
  const [roomNo, setRoomNo] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [remark, setRemark] = useState('');

  const [appealOpen, setAppealOpen] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealEvidence, setAppealEvidence] = useState<Evidence[]>([]);
  const [rejectReason, setRejectReason] = useState('');

  const loadOrder = () => {
    setLoading(true);
    api
      .get<any, any>(`/orders/${id}`)
      .then((r: any) => {
        if (r) {
          const o: GuestOrder = r.data;
          setOrder(o);
          setBookingEv(o.booking_evidence || []);
          setCheckinEv(o.check_in_evidence || []);
          setCheckoutEv(o.check_out_evidence || []);
          setRoomNo(o.room_no || '');
        }
      })
      .catch((e: any) => setMsg({ type: 'err', text: e.message || '加载失败' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (user) loadOrder();
  }, [id, user, refreshTrigger]);

  const showMsg = (t: 'ok' | 'err', text: string) => {
    setMsg({ type: t, text });
    setTimeout(() => setMsg(null), 3500);
  };

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    try {
      await fn();
      showMsg('ok', okMsg);
      triggerRefresh();
    } catch (e: any) {
      showMsg('err', e.message || '操作失败');
    }
  };

  const actConfirmBooking = () => runAction(async () => {
    await api.post<any, any>(`/orders/${id}/confirm-booking`, { evidence: bookingEv });
  }, '预订确认成功');

  const actRegisterCheckin = () => runAction(async () => {
    await api.post<any, any>(`/orders/${id}/register-checkin`, {
      evidence: checkinEv,
      check_in_date: checkinDate || new Date().toISOString(),
      room_no: roomNo,
    });
  }, '入住登记成功');

  const actSettleCheckout = () => runAction(async () => {
    await api.post<any, any>(`/orders/${id}/settle-checkout`, {
      evidence: checkoutEv,
      check_out_date: checkoutDate || new Date().toISOString(),
      paid_amount: paidAmount || undefined,
    });
  }, '退房结算成功');

  const actHandle = (action: string) => runAction(async () => {
    await api.post<any, any>(`/orders/${id}/handle`, { action, remark });
    setRemark('');
  }, action === 'return_correct' ? '已退回补正' : action === 'resolve' ? '异常已解除' : '办理完成');

  const actReview = (action: string) => runAction(async () => {
    await api.post<any, any>(`/orders/${id}/review`, { action, remark });
    setRemark('');
  }, action === 'archive' ? '已复核归档' : action === 'mark_abnormal' ? '已标记异常' : '已退回重审');

  const actCorrect = () => runAction(async () => {
    const body: any = { remark };
    if (order && (!order.booking_confirmed || bookingEv.length > 0)) body.booking_evidence = bookingEv;
    if (order && (!order.check_in_registered || checkinEv.length > 0)) body.check_in_evidence = checkinEv;
    if (order && (!order.check_out_settled || checkoutEv.length > 0)) body.check_out_evidence = checkoutEv;
    if (roomNo) body.room_no = roomNo;
    if (paidAmount) body.paid_amount = paidAmount;
    await api.post<any, any>(`/orders/${id}/correct`, body);
    setRemark('');
  }, '补正提交成功');

  const actSubmitAppeal = () => runAction(async () => {
    if (!appealReason.trim()) throw new Error('请填写申诉理由');
    await api.post<any, any>(`/orders/${id}/appeals`, {
      reason: appealReason.trim(),
      evidence: appealEvidence,
    });
    setAppealOpen(false);
    setAppealReason('');
    setAppealEvidence([]);
  }, '申诉提交成功');

  const actAppealAction = (appealId: number, action: 'accept' | 'reject' | 'approve' | 'resubmit') => {
    runAction(async () => {
      if (action === 'accept') await api.post<any, any>(`/appeals/${appealId}/accept`, {});
      else if (action === 'reject') {
        if (!rejectReason.trim()) throw new Error('请填写驳回理由');
        await api.post<any, any>(`/appeals/${appealId}/reject`, { reason: rejectReason });
        setRejectReason('');
      } else if (action === 'approve') await api.post<any, any>(`/appeals/${appealId}/approve`, {});
      else if (action === 'resubmit') {
        await api.post<any, any>(`/appeals/${appealId}/resubmit`, {
          reason: appealReason || undefined,
          evidence: appealEvidence.length ? appealEvidence : undefined,
        });
        setAppealReason('');
        setAppealEvidence([]);
      }
    }, action === 'accept' ? '申诉已受理' : action === 'reject' ? '已驳回补正' : action === 'approve' ? '申诉通过' : '申诉再次提交成功');
  };

  if (loading || !order) {
    return (
      <div className="card">
        <div className="card-body text-center text-slate-400 py-12">{loading ? '加载中...' : '订单不存在'}</div>
      </div>
    );
  }

  const isRegistrar = user?.role === 'registrar';
  const isAuditor = user?.role === 'auditor';
  const isReviewer = user?.role === 'reviewer';
  const reviewed = order.status === '已复查';

  const currentHandler = order.current_handler || '';
  const myHandlerName = isRegistrar ? '住客登记员' : isAuditor ? '住客审核主管' : isReviewer ? '酒店集团复核负责人' : '';
  const isMyTurn = currentHandler === myHandlerName;
  const auditorCanHandle = isAuditor && currentHandler === '住客审核主管';
  const reviewerCanHandle = isReviewer && (
    currentHandler === '酒店集团复核负责人' ||
    (order.status === '异常' && currentHandler === '住客审核主管')
  );

  return (
    <div className="space-y-4">
      {msg && (
        <div className={`card-body !px-4 !py-3 rounded-md border ${msg.type === 'ok' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
          {msg.text}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="text-slate-500 hover:text-slate-700 text-sm">← 返回列表</button>
            <div>
              <div className="text-xs text-slate-500">住客订单</div>
              <div className="text-lg font-semibold text-slate-800 flex items-center gap-3">
                <span className="font-mono text-sm">{order.order_no}</span>
                {statusBadge(order.status)}
                <span className="text-xs text-slate-400 font-normal">v{order.version}</span>
              </div>
            </div>
          </div>
          <div className="text-right text-xs text-slate-500 space-y-0.5">
            <div>发起: {order.created_by} · {fmtDate(order.created_at)}</div>
            <div>
              当前处理人:
              {isMyTurn ? (
                <span className="text-green-700 font-semibold ml-1">👉 {currentHandler}（我的待办）</span>
              ) : (
                <span className="text-slate-700 font-medium ml-1">{currentHandler || '无（已归档）'}</span>
              )}
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
            <div><div className="label">客人姓名</div><div className="text-sm font-medium">{order.guest_name}</div></div>
            <div><div className="label">身份证</div><div className="text-sm font-mono">{order.id_card || '-'}</div></div>
            <div><div className="label">联系电话</div><div className="text-sm">{order.phone || '-'}</div></div>
            <div><div className="label">房型 / 房号</div><div className="text-sm">{order.room_type || '-'}{order.room_no ? ` / ${order.room_no}` : ''}</div></div>
            <div><div className="label">计划入住</div><div className="text-sm">{order.planned_check_in ? fmtDate(order.planned_check_in) : '-'}</div></div>
            <div><div className="label">计划退房</div><div className="text-sm">{order.planned_check_out ? fmtDate(order.planned_check_out) : '-'}</div></div>
            <div><div className="label">实际入住</div><div className="text-sm">{order.check_in_date ? fmtDate(order.check_in_date) : <span className="text-slate-400">未登记</span>}</div></div>
            <div><div className="label">实际退房</div><div className="text-sm">{order.check_out_date ? fmtDate(order.check_out_date) : <span className="text-slate-400">未结算</span>}</div></div>
            <div><div className="label">订单总额</div><div className="text-sm font-semibold">¥{order.total_amount.toFixed(0)}</div></div>
            <div><div className="label">已收金额</div><div className="text-sm font-semibold">¥{order.paid_amount.toFixed(0)}</div></div>
            <div><div className="label">逾期天数</div><div className={`text-sm ${order.overdue_days > 0 ? 'text-danger font-semibold' : ''}`}>{order.overdue_days} 天</div></div>
            <div><div className="label">审计备注</div><div className="text-sm text-slate-600">{order.audit_remark || '-'}</div></div>
          </div>

          {order.abnormal_reason && (
            <div className="mb-5 px-4 py-3 bg-red-50 border border-red-200 rounded-md">
              <div className="text-xs font-semibold text-red-700 mb-1">⚠️ 异常原因</div>
              <div className="text-sm text-red-800">{order.abnormal_reason}</div>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 py-3 border-y border-slate-100 mb-4">
            <div className="flex items-center gap-6">
              {stepBadge(order.booking_confirmed, !order.booking_confirmed && isRegistrar && !reviewed, '① 预订确认')}
              <div className="h-px flex-1 w-12 bg-slate-200"></div>
              {stepBadge(order.check_in_registered, order.booking_confirmed && !order.check_in_registered && isRegistrar && !reviewed, '② 入住登记')}
              <div className="h-px flex-1 w-12 bg-slate-200"></div>
              {stepBadge(order.check_out_settled, order.check_in_registered && !order.check_out_settled && isRegistrar && !reviewed, '③ 退房结算')}
            </div>
            <div className="text-xs text-slate-500">住客订单主流程（前厅接待负责推进）</div>
          </div>

          <div className="flex gap-2 mb-2 border-b border-slate-200">
            {[
              { k: 'process', l: '办理操作' },
              { k: 'evidence', l: '凭证证据' },
              { k: 'appeal', l: `异常申诉${(order.appeals?.length || 0) ? ` (${order.appeals!.length})` : ''}` },
              { k: 'audit', l: '审计轨迹' },
            ].map((t) => (
              <button
                key={t.k}
                onClick={() => setTab(t.k as any)}
                className={`px-4 py-2 text-sm -mb-px border-b-2 transition ${tab === t.k ? 'border-primary text-primary font-medium' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
              >
                {t.l}
              </button>
            ))}
          </div>

          {tab === 'process' && (
            <div className="pt-4 space-y-5">
              {!reviewed && !isMyTurn && !auditorCanHandle && !reviewerCanHandle && (
                <div className="card border-slate-200 bg-slate-50">
                  <div className="card-header !py-3">
                    <span className="text-sm font-semibold text-slate-500">⏳ 等待处理</span>
                    <span className="text-xs text-slate-400">
                      当前处理人: {currentHandler || '无'}
                    </span>
                  </div>
                  <div className="card-body text-sm text-slate-500">
                    该订单当前不由您处理，请等待 <span className="font-medium text-slate-700">{currentHandler}</span> 完成相关操作后再继续。
                    您可以在下方查看凭证、审计轨迹和申诉记录。
                  </div>
                </div>
              )}

              {!reviewed && isRegistrar && isMyTurn && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="card">
                    <div className="card-header !py-3">
                      <span className="text-sm font-semibold">① 预订确认</span>
                      {order.booking_confirmed && <span className="badge badge-reviewed">已完成</span>}
                    </div>
                    <div className="card-body space-y-2">
                      <div className="text-xs text-slate-500 mb-2">前厅接待 · 确认预订信息并上传凭证</div>
                      <EvidenceEditor title="" evidence={bookingEv} onChange={setBookingEv} disabled={order.booking_confirmed} />
                      <button onClick={actConfirmBooking} disabled={order.booking_confirmed} className="btn-primary w-full">
                        {order.booking_confirmed ? '已确认预订' : '确认预订信息'}
                      </button>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header !py-3">
                      <span className="text-sm font-semibold">② 入住登记</span>
                      {order.check_in_registered && <span className="badge badge-reviewed">已完成</span>}
                    </div>
                    <div className="card-body space-y-2">
                      <div className="text-xs text-slate-500 mb-2">前厅接待 · 登记入住并核验证件</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="label !text-xs">房号</label>
                          <input className="input !py-1.5" value={roomNo} disabled={order.check_in_registered} onChange={(e) => setRoomNo(e.target.value)} />
                        </div>
                        <div>
                          <label className="label !text-xs">入住时间</label>
                          <input type="datetime-local" className="input !py-1.5" value={checkinDate} disabled={order.check_in_registered} onChange={(e) => setCheckinDate(e.target.value ? new Date(e.target.value).toISOString() : '')} />
                        </div>
                      </div>
                      <EvidenceEditor title="" evidence={checkinEv} onChange={setCheckinEv} disabled={order.check_in_registered} />
                      <button onClick={actRegisterCheckin} disabled={order.check_in_registered || !order.booking_confirmed} className="btn-primary w-full">
                        {!order.booking_confirmed ? '请先确认预订' : order.check_in_registered ? '已完成入住登记' : '办理入住登记'}
                      </button>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header !py-3">
                      <span className="text-sm font-semibold">③ 退房结算</span>
                      {order.check_out_settled && <span className="badge badge-reviewed">已完成</span>}
                    </div>
                    <div className="card-body space-y-2">
                      <div className="text-xs text-slate-500 mb-2">前厅接待 · 结算费用并上传凭证</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="label !text-xs">已收金额</label>
                          <input type="number" className="input !py-1.5" value={paidAmount} placeholder={String(order.paid_amount)} disabled={order.check_out_settled} onChange={(e) => setPaidAmount(e.target.value)} />
                        </div>
                        <div>
                          <label className="label !text-xs">退房时间</label>
                          <input type="datetime-local" className="input !py-1.5" value={checkoutDate} disabled={order.check_out_settled} onChange={(e) => setCheckoutDate(e.target.value ? new Date(e.target.value).toISOString() : '')} />
                        </div>
                      </div>
                      <EvidenceEditor title="" evidence={checkoutEv} onChange={setCheckoutEv} disabled={order.check_out_settled} />
                      <button onClick={actSettleCheckout} disabled={order.check_out_settled || !order.check_in_registered} className="btn-primary w-full">
                        {!order.check_in_registered ? '请先办理入住' : order.check_out_settled ? '已完成退房结算' : '办理退房结算'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!reviewed && isRegistrar && order.status === '异常' && order.current_handler === '住客登记员' && (
                <div className="card border-amber-300 bg-amber-50/40">
                  <div className="card-header !py-3">
                    <span className="text-sm font-semibold text-amber-800">📝 补正提交（登记员）</span>
                    <span className="badge badge-pending">退回补正中</span>
                  </div>
                  <div className="card-body space-y-3">
                    <div className="text-xs text-slate-600">订单被标记异常或退回，请补充/修正以下信息后提交。</div>
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      <EvidenceEditor title="预订凭证（可更新）" evidence={bookingEv} onChange={setBookingEv} />
                      <EvidenceEditor title="入住凭证（可更新）" evidence={checkinEv} onChange={setCheckinEv} />
                      <EvidenceEditor title="退房凭证（可更新）" evidence={checkoutEv} onChange={setCheckoutEv} />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="label !text-xs">房号（可修正）</label>
                        <input className="input" value={roomNo} onChange={(e) => setRoomNo(e.target.value)} />
                      </div>
                      <div>
                        <label className="label !text-xs">收款金额（可修正）</label>
                        <input type="number" className="input" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
                      </div>
                      <div>
                        <label className="label !text-xs">补正说明</label>
                        <input className="input" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="简要说明补正内容" />
                      </div>
                    </div>
                    <button onClick={actCorrect} className="btn-warning">提交补正</button>
                  </div>
                </div>
              )}

              {!reviewed && auditorCanHandle && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="card border-purple-300 bg-purple-50/50 ring-2 ring-purple-400/30">
                    <div className="card-header !py-3">
                      <span className="text-sm font-semibold text-purple-800">🛎️ 住客审核主管办理</span>
                      <span className="badge bg-purple-100 text-purple-700">👉 主管待办</span>
                    </div>
                    <div className="card-body space-y-3">
                      <div className="text-xs text-slate-600">办理操作：办理通过提交复核；或退回登记员补正；异常状态下可解除异常。</div>
                      <div>
                        <label className="label !text-xs">办理备注</label>
                        <textarea className="input" rows={2} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="填写办理意见..." />
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        {order.status === '待确认' && (
                          <button onClick={() => actHandle('approve')} className="btn-success">
                            办理通过 → 提交值班经理复核
                          </button>
                        )}
                        <button onClick={() => actHandle('return_correct')} className="btn-warning">
                          退回补正（至登记员）
                        </button>
                        {order.status === '异常' && (
                          <button onClick={() => actHandle('resolve')} className="btn-primary">
                            确认异常解除
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {!reviewed && reviewerCanHandle && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="card border-amber-300 bg-amber-50/50 ring-2 ring-amber-400/30">
                    <div className="card-header !py-3">
                      <span className="text-sm font-semibold text-amber-800">✅ 酒店集团复核负责人</span>
                      <span className="badge bg-amber-100 text-amber-700">👉 复核待办</span>
                    </div>
                    <div className="card-body space-y-3">
                      <div className="text-xs text-slate-600">复核操作：归档完成；退回主管重审；或标记异常（退回主管处理）。</div>
                      <div>
                        <label className="label !text-xs">复核备注</label>
                        <textarea className="input" rows={2} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="填写复核意见..." />
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        <button onClick={() => actReview('archive')} disabled={order.status === '异常'} className="btn-success">
                          复核通过 → 归档
                        </button>
                        <button onClick={() => actReview('return_correct')} className="btn-outline">
                          退回主管重审
                        </button>
                        <button onClick={() => actReview('mark_abnormal')} className="btn-danger">
                          标记异常 → 退回主管
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {reviewed && (
                <div className="card-body text-center text-slate-500 py-10">
                  <div className="text-4xl mb-3">📦</div>
                  <div className="text-sm">订单已归档（状态：已复查），所有操作已完成。</div>
                </div>
              )}
            </div>
          )}

          {tab === 'evidence' && (
            <div className="pt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
              <EvidenceEditor title="预订确认凭证" evidence={bookingEv} onChange={() => {}} disabled />
              <EvidenceEditor title="入住登记凭证" evidence={checkinEv} onChange={() => {}} disabled />
              <EvidenceEditor title="退房结算凭证" evidence={checkoutEv} onChange={() => {}} disabled />
            </div>
          )}

          {tab === 'appeal' && (
            <div className="pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">异常申诉记录（提交 → 受理 → 驳回补正 → 再次提交）</h3>
                {(isRegistrar || isAuditor) && order.status === '异常' && !reviewed && isMyTurn && (
                  <button onClick={() => setAppealOpen(true)} className="btn-primary !py-1.5 text-xs">
                    + 发起异常申诉
                  </button>
                )}
              </div>

              {appealOpen && (
                <div className="card border-blue-200 bg-blue-50/40">
                  <div className="card-header !py-3">
                    <span className="text-sm font-semibold">发起申诉</span>
                    <button onClick={() => setAppealOpen(false)} className="text-xs text-slate-500 hover:underline">取消</button>
                  </div>
                  <div className="card-body space-y-3">
                    <div>
                      <label className="label">申诉理由</label>
                      <textarea className="input" rows={3} value={appealReason} onChange={(e) => setAppealReason(e.target.value)} placeholder="详细说明异常产生原因及处理情况..." />
                    </div>
                    <EvidenceEditor title="申诉凭证" evidence={appealEvidence} onChange={setAppealEvidence} />
                    <button onClick={actSubmitAppeal} className="btn-primary">提交申诉</button>
                  </div>
                </div>
              )}

              {(order.appeals?.length || 0) === 0 && (
                <div className="text-center text-slate-400 py-8 text-sm">暂无申诉记录</div>
              )}
              {order.appeals?.map((a) => (
                <div key={a.id} className="card">
                  <div className="card-header !py-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-primary">{a.appeal_no}</span>
                      {a.appeal_status === '待受理' && <span className="badge badge-appeal-pending">待受理</span>}
                      {a.appeal_status === '已受理' && <span className="badge badge-appeal-accepted">已受理</span>}
                      {a.appeal_status === '驳回补正' && <span className="badge badge-appeal-reject">驳回补正</span>}
                      {a.appeal_status === '申诉通过' && <span className="badge badge-appeal-approved">申诉通过</span>}
                      {a.resubmit_count > 0 && <span className="text-xs text-slate-500">第 {a.resubmit_count + 1} 次提交</span>}
                    </div>
                    <div className="text-xs text-slate-500">
                      {a.submitter_role} · {a.submitter} · {fmtDate(a.created_at)}
                    </div>
                  </div>
                  <div className="card-body space-y-3 text-sm">
                    <div>
                      <div className="label !text-xs !mb-0.5">申诉理由</div>
                      <div className="text-slate-700">{a.appeal_reason}</div>
                    </div>
                    {a.evidence.length > 0 && (
                      <div>
                        <div className="label !text-xs !mb-0.5">申诉凭证</div>
                        <div className="flex flex-wrap gap-2">
                          {a.evidence.map((e, i) => (
                            <span key={i} className="text-xs px-2 py-1 rounded bg-slate-100 text-slate-700">
                              {e.type}{e.note ? `（${e.note}）` : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {a.acceptor && (
                      <div className="text-xs text-slate-600">受理人: {a.acceptor}</div>
                    )}
                    {a.reject_reason && (
                      <div className="p-3 bg-orange-50 border border-orange-200 rounded">
                        <div className="text-xs font-semibold text-orange-700 mb-1">驳回补正理由</div>
                        <div className="text-sm text-orange-800">{a.reject_reason}</div>
                      </div>
                    )}

                    <div className="flex gap-2 flex-wrap pt-2 border-t border-slate-100">
                      {isReviewer && a.appeal_status === '待受理' && (
                        <button onClick={() => actAppealAction(a.id, 'accept')} className="btn-success !py-1.5 text-xs">
                          受理申诉
                        </button>
                      )}
                      {isReviewer && (a.appeal_status === '待受理' || a.appeal_status === '已受理') && (
                        <>
                          <div className="flex-1 min-w-[200px]">
                            <input
                              className="input !py-1.5 text-xs"
                              placeholder="驳回理由..."
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                            />
                          </div>
                          <button onClick={() => actAppealAction(a.id, 'reject')} className="btn-danger !py-1.5 text-xs">
                            驳回补正
                          </button>
                        </>
                      )}
                      {isReviewer && a.appeal_status === '已受理' && (
                        <button onClick={() => actAppealAction(a.id, 'approve')} className="btn-primary !py-1.5 text-xs">
                          审批通过（恢复待确认）
                        </button>
                      )}
                      {((isRegistrar && a.submitter_role === '住客登记员') || (isAuditor && (a.submitter_role === '住客审核主管' || a.submitter_role === '住客登记员'))) && a.appeal_status === '驳回补正' && isMyTurn && (
                        <>
                          <input
                            className="input !py-1.5 text-xs flex-1 min-w-[200px]"
                            placeholder="补充说明（再次提交）"
                            value={appealReason}
                            onChange={(e) => setAppealReason(e.target.value)}
                          />
                          <button onClick={() => actAppealAction(a.id, 'resubmit')} className="btn-warning !py-1.5 text-xs">
                            再次提交
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'audit' && (
            <div className="pt-4">
              <div className="flow-root">
                <ol className="relative border-l-2 border-slate-200 ml-3 space-y-5">
                  {order.audit_trails?.map((t, i) => (
                    <li key={t.id} className="ml-6">
                      <span className="absolute -left-3 flex items-center justify-center w-6 h-6 rounded-full bg-white border-2 border-slate-300 text-xs font-bold text-slate-600">
                        {order.audit_trails!.length - i}
                      </span>
                      <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-slate-800">{t.action}</span>
                              {t.from_status && t.to_status && t.from_status !== t.to_status && (
                                <span className="text-xs text-slate-500">
                                  {statusBadge(t.from_status)} <span className="mx-1">→</span> {statusBadge(t.to_status)}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              {t.operator_role} · {t.operator} · {fmtDate(t.created_at)}
                            </div>
                          </div>
                        </div>
                        {t.remark && (
                          <div className="text-sm text-slate-700 mt-2 bg-white p-2 rounded border border-slate-100">
                            {t.remark}
                          </div>
                        )}
                        {t.evidence && t.evidence.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {t.evidence.map((e, idx) => (
                              <span key={idx} className="text-[11px] px-2 py-1 rounded bg-primary/10 text-primary">
                                📎 {e.type}{e.note ? `：${e.note}` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
