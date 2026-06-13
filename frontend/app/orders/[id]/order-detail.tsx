'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Info,
  FileText,
  ShieldCheck,
  History,
  Package,
  CalendarClock,
  Send,
  Users,
} from 'lucide-react';
import {
  apiGetOrder,
  apiProcessOrder,
  apiListEquipments,
  apiWarningQueue,
} from '@/lib/api';
import { useAuthStore, roleActionMap } from '@/lib/auth';
import {
  statusColorMap,
  warningColorMap,
  warningTextMap,
  roleColorMap,
  formatDateTime,
  formatDate,
} from '@/lib/utils';
import {
  OrderDetail as OrderDetailT,
  Equipment,
  WarningQueueItem,
  OrderProcessReq,
  AttachmentCreate,
  LossRecordCreate,
} from '@/types';

const TABS = [
  { key: 'base', label: '基本信息', icon: FileText },
  { key: 'equipment', label: '设备/预约/损耗', icon: Package },
  { key: 'records', label: '处理记录', icon: History },
  { key: 'audit', label: '审计备注', icon: ShieldCheck },
];

export default function OrderDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const { user } = useAuthStore();
  const [order, setOrder] = useState<OrderDetailT | null>(null);
  const [equips, setEquips] = useState<Equipment[]>([]);
  const [warnings, setWarnings] = useState<WarningQueueItem[]>([]);
  const [tab, setTab] = useState('base');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState('');

  // 表单
  const [action, setAction] = useState<string>('');
  const [comment, setComment] = useState('');
  const [rectificationReason, setRectificationReason] = useState('');
  const [returnOpinion, setReturnOpinion] = useState('');
  const [acceptanceComment, setAcceptanceComment] = useState('');
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([]);
  const [evidenceInput, setEvidenceInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentCreate[]>([]);
  const [lossRecords, setLossRecords] = useState<LossRecordCreate[]>([]);
  const [startUse, setStartUse] = useState(false);
  const [endUse, setEndUse] = useState(false);

  const orderId = parseInt(id, 10);

  const load = async () => {
    setLoading(true);
    try {
      const [o, e, w] = await Promise.all([
        apiGetOrder(orderId),
        apiListEquipments(),
        apiWarningQueue(),
      ]);
      setOrder(o);
      setEquips(e);
      setWarnings(w);
      const qsAction = search.get('action');
      if (qsAction) setAction(qsAction);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [orderId]);

  const availableActions = useMemo(() => {
    if (!order || !user) return [];
    if (user.role === '教务主管' || user.role === '校务负责人') {
      if (order.current_handler?.id !== user.id) return [];
    }
    if (user.role === '招生顾问') {
      if (order.created_by?.id !== user.id) return [];
    }
    return roleActionMap[user.role]?.[order.status] || [];
  }, [order, user]);

  const needRectify = action === 'return_rectify' || action === 'acceptance_return';
  const needResubmit = action === 'resubmit';
  const needAcceptance = action === 'acceptance_pass' || action === 'acceptance_return';
  const needEvidence = action !== 'cancel' && action !== 'reject';

  const addEvidence = () => {
    const v = evidenceInput.trim();
    if (!v) return;
    setEvidenceUrls((p) => [...p, v]);
    setEvidenceInput('');
  };

  const addAttachment = () => {
    const name = `附件${attachments.length + 1}.pdf`;
    const url = `https://demo.edu/upload/${Date.now()}-${attachments.length}.pdf`;
    setAttachments((p) => [
      ...p,
      { file_name: name, file_url: url, file_type: 'pdf', evidence_type: '实训材料' },
    ]);
  };

  const addLoss = () => {
    setLossRecords((p) => [
      ...p,
      {
        equipment_name: order?.equipment_name || '',
        loss_type: '正常损耗',
        loss_description: '',
        loss_level: '一般',
        quantity: 1,
        estimated_value: 0,
        handler_comment: '',
      },
    ]);
  };

  const doProcess = async () => {
    if (!order || !action) return;
    setProcessing(true);
    setProcessError('');
    const req: OrderProcessReq = {
      action,
      version: order.version,
      comment,
      rectification_reason: rectificationReason,
      return_opinion: returnOpinion,
      acceptance_comment: acceptanceComment,
      evidence_urls: evidenceUrls,
      attachments,
      loss_records: lossRecords,
      start_use: startUse,
      end_use: endUse,
    };
    try {
      await apiProcessOrder(orderId, req);
      const fresh = await apiGetOrder(orderId);
      setOrder(fresh);
      useAuthStore.getState().bumpDataVersion();
      setAction('');
      setComment('');
      setRectificationReason('');
      setReturnOpinion('');
      setAcceptanceComment('');
      setEvidenceUrls([]);
      setAttachments([]);
      setLossRecords([]);
      setStartUse(false);
      setEndUse(false);
      setTab('records');
    } catch (e: any) {
      setProcessError(e.message || '处理失败');
      const fresh = await apiGetOrder(orderId).catch(() => null);
      if (fresh) setOrder(fresh);
    } finally {
      setProcessing(false);
    }
  };

  if (!order) {
    return (
      <div className="card p-12 text-center text-gray-400">
        {loading ? '加载中...' : '单据不存在'}
      </div>
    );
  }

  const warningItem = warnings.find((w) => w.id === order.id);

  return (
    <div className="space-y-5">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/orders" className="btn-ghost !px-2">
            <ArrowLeft size={18} />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold text-gray-900">{order.title}</h2>
              <span className={`badge ${statusColorMap[order.status]}`}>
                {order.status}
              </span>
              <span className={`badge ${warningColorMap[order.warning_level]}`}>
                {order.warning_level}
              </span>
              {warningItem && (
                <span className={`text-xs ${warningTextMap[warningItem.warning_level]}`}>
                  {warningItem.days_left >= 0
                    ? `距归还剩${warningItem.days_left}天`
                    : `已逾期${-warningItem.days_left}天`}
                </span>
              )}
              <span className="tag">v{order.version}</span>
            </div>
            <div className="text-xs text-gray-500 mt-1 flex items-center gap-3">
              <span>单号：{order.order_no}</span>
              <span>
                发起：<span className={`badge ${roleColorMap[order.created_by.role]}`} style={{ border: 'none' }}>
                  {order.created_by.full_name}
                </span>
              </span>
              <span>
                当前处理：
                {order.current_handler ? (
                  <span className={`badge ${roleColorMap[order.current_handler.role]}`} style={{ border: 'none' }}>
                    {order.current_handler.full_name}
                  </span>
                ) : (
                  <span className="text-gray-400">无</span>
                )}
              </span>
            </div>
          </div>
        </div>
        <button className="btn-ghost" onClick={load}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          刷新
        </button>
      </div>

      {/* Audit banner - rectification/return */}
      {(order.rectification_reason || order.return_opinion) && (
        <div className="p-4 rounded-xl bg-orange-50 border border-orange-200">
          <div className="flex items-start gap-2">
            <AlertCircle size={18} className="text-orange-600 mt-0.5" />
            <div className="flex-1 text-sm">
              <div className="font-semibold text-orange-800 mb-1">
                补正/退回历史（进入审计）
              </div>
              {order.return_opinion && (
                <div className="text-orange-700 mb-1">
                  <b>退回意见：</b>
                  {order.return_opinion}
                </div>
              )}
              {order.rectification_reason && (
                <div className="text-orange-700">
                  <b>补正原因：</b>
                  {order.rectification_reason}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left: Content tabs */}
        <div className="xl:col-span-2 space-y-4">
          {/* Tabs */}
          <div className="card p-2 flex gap-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
                  tab === t.key
                    ? 'bg-brand-600 text-white'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <t.icon size={16} />
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'base' && (
            <div className="card p-6 space-y-6">
              <Section title="借用基本信息" icon={<FileText size={16} />}>
                <Grid>
                  <Field label="借用班级" value={order.borrower_class} />
                  <Field label="借用人" value={order.borrower_name} />
                  <Field label="联系电话" value={order.borrower_phone || '-'} />
                  <Field label="设备名称" value={order.equipment_name} />
                  <Field label="设备型号" value={order.equipment_model || '-'} />
                  <Field label="借用数量" value={`${order.quantity} 台/套`} />
                </Grid>
              </Section>

              <Section title="使用时间" icon={<CalendarClock size={16} />}>
                <Grid>
                  <Field label="预计开始" value={formatDateTime(order.expected_start)} />
                  <Field label="预计结束" value={formatDateTime(order.expected_end)} />
                </Grid>
              </Section>

              <Section title="实训用途与方案" icon={<Info size={16} />}>
                <div className="p-3 rounded-lg bg-gray-50 border border-gray-100 text-sm text-gray-700 whitespace-pre-wrap">
                  {order.purpose}
                </div>
              </Section>

              <Section title="证据材料（已提供）" icon={<FileText size={16} />}>
                {order.evidence_urls.length === 0 && order.attachments.length === 0 ? (
                  <div className="text-sm text-gray-400 flex items-center gap-2">
                    <AlertCircle size={14} /> 暂无材料（流转关键节点会被后端拦截）
                  </div>
                ) : (
                  <div className="space-y-2">
                    {order.evidence_urls.map((u, i) => (
                      <a
                        key={i}
                        href={u}
                        target="_blank"
                        className="flex items-center gap-2 text-sm text-brand-600 hover:underline"
                      >
                        <FileText size={14} /> {u}
                      </a>
                    ))}
                    {order.attachments.map((a) => (
                      <a
                        key={a.id}
                        href={a.file_url}
                        target="_blank"
                        className="flex items-center gap-2 text-sm text-brand-600 hover:underline"
                      >
                        <FileText size={14} />
                        {a.file_name}
                        <span className="tag">{a.evidence_type}</span>
                      </a>
                    ))}
                  </div>
                )}
              </Section>

              {order.acceptance_comment && (
                <Section title="验收结论" icon={<CheckCircle2 size={16} />}>
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 whitespace-pre-wrap">
                    {order.acceptance_comment}
                  </div>
                </Section>
              )}
            </div>
          )}

          {tab === 'equipment' && (
            <div className="card p-6 space-y-6">
              <Section title="匹配的实训设备" icon={<Package size={16} />}>
                {equips.filter((e) => e.name === order.equipment_name).length === 0 ? (
                  <div className="text-sm text-gray-400">设备库中未登记此设备，请先入库。</div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>编号</th>
                          <th>名称</th>
                          <th>型号</th>
                          <th>位置</th>
                          <th>可用/总数</th>
                          <th>状态</th>
                        </tr>
                      </thead>
                      <tbody>
                        {equips
                          .filter((e) => e.name === order.equipment_name)
                          .map((e) => (
                            <tr key={e.id}>
                              <td className="font-mono text-xs">{e.code}</td>
                              <td>{e.name}</td>
                              <td>{e.model}</td>
                              <td>{e.location}</td>
                              <td>
                                {e.available_quantity}/{e.total_quantity}
                              </td>
                              <td>
                                <span className="tag">{e.status}</span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              <Section title="预约使用记录" icon={<CalendarClock size={16} />}>
                {order.reservations.length === 0 ? (
                  <div className="text-sm text-gray-400">尚未关联预约</div>
                ) : (
                  <div className="space-y-2">
                    {order.reservations.map((r) => {
                      const eq = equips.find((e) => e.id === r.equipment_id);
                      return (
                        <div
                          key={r.id}
                          className="p-3 rounded-lg border border-gray-100 bg-gray-50 text-sm"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-medium">
                              {eq ? `${eq.code} ${eq.name}` : `设备#${r.equipment_id}`}
                            </span>
                            <span className="tag">数量 ×{r.reserved_quantity}</span>
                          </div>
                          <div className="text-xs text-gray-600 flex flex-wrap gap-3">
                            <span>
                              预约：{formatDate(r.reserve_start)} ~ {formatDate(r.reserve_end)}
                            </span>
                            <span>
                              实际起：{r.actual_start ? formatDate(r.actual_start) : '未开始'}
                            </span>
                            <span>
                              实际止：{r.actual_end ? formatDate(r.actual_end) : '未结束'}
                            </span>
                          </div>
                          {r.remarks && (
                            <div className="mt-1 text-xs text-gray-500">备注：{r.remarks}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Section>

              <Section title="损耗登记" icon={<AlertCircle size={16} />}>
                {order.loss_records.length === 0 ? (
                  <div className="text-sm text-gray-400">暂无损耗登记</div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>设备</th>
                          <th>类型</th>
                          <th>等级</th>
                          <th>数量</th>
                          <th>估值</th>
                          <th>登记人</th>
                          <th>描述</th>
                        </tr>
                      </thead>
                      <tbody>
                        {order.loss_records.map((l) => (
                          <tr key={l.id}>
                            <td>{l.equipment_name}</td>
                            <td>{l.loss_type}</td>
                            <td>
                              <span className="tag">{l.loss_level}</span>
                            </td>
                            <td>{l.quantity}</td>
                            <td>¥{l.estimated_value.toFixed(2)}</td>
                            <td>{l.registered_by || '-'}</td>
                            <td className="text-xs text-gray-600">{l.loss_description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>
            </div>
          )}

          {tab === 'records' && (
            <div className="card p-6">
              <Timeline records={order.processing_records} />
            </div>
          )}

          {tab === 'audit' && (
            <div className="card p-6">
              {order.audit_notes.length === 0 ? (
                <div className="text-sm text-gray-400">暂无审计备注</div>
              ) : (
                <div className="space-y-3">
                  {order.audit_notes.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-lg border border-gray-100 bg-gray-50"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="badge bg-brand-50 text-brand-700 border-brand-100">
                          {a.note_type}
                        </span>
                        <div className="text-xs text-gray-500 flex items-center gap-2">
                          <Users size={12} />
                          {a.created_by} · {formatDateTime(a.created_at)}
                        </div>
                      </div>
                      <div className="text-sm text-gray-800 mb-2">{a.content}</div>
                      {Object.keys(a.detail || {}).length > 0 && (
                        <pre className="text-[11px] bg-white border border-gray-100 p-2 rounded text-gray-600 overflow-x-auto">
                          {JSON.stringify(a.detail, null, 2)}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Processing panel */}
        <div className="space-y-4">
          <div className="card p-5 sticky top-20">
            <div className="flex items-center gap-2 mb-4">
              <Send size={18} className="text-brand-600" />
              <h3 className="font-semibold text-gray-900">办理动作</h3>
              <span className="text-xs text-gray-400 ml-auto">v{order.version}</span>
            </div>

            {processError && (
              <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle size={14} className="mt-0.5" />
                {processError}
              </div>
            )}

            {availableActions.length === 0 ? (
              <div className="p-4 rounded-lg bg-gray-50 border border-gray-100 text-sm text-gray-500 flex items-start gap-2">
                <Info size={16} />
                当前状态下无可用办理动作（可能：单据已完结、非当前处理人、或角色不匹配）。
              </div>
            ) : (
              <>
                <div className="mb-4">
                  <label className="label">选择动作</label>
                  <div className="space-y-2">
                    {availableActions.map((a) => (
                      <button
                        key={a.action}
                        onClick={() => setAction(a.action)}
                        className={`w-full text-left p-3 rounded-lg border transition text-sm ${
                          action === a.action
                            ? 'border-brand-500 bg-brand-50 text-brand-800 ring-1 ring-brand-300'
                            : 'border-gray-200 hover:border-brand-200 hover:bg-brand-50/40'
                        }`}
                      >
                        <div className="font-medium">{a.label}</div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          action = {a.action}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {action && (
                  <div className="space-y-3">
                    <div>
                      <label className="label">办理意见</label>
                      <textarea
                        className="textarea"
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="可选，填写办理说明"
                      />
                    </div>

                    {needRectify && (
                      <>
                        <div>
                          <label className="label text-orange-700">退回意见（必填）</label>
                          <textarea
                            className="textarea border-orange-200 focus:ring-orange-400"
                            rows={2}
                            value={returnOpinion}
                            onChange={(e) => setReturnOpinion(e.target.value)}
                            placeholder="例如：材料清单不完整，请补充安全培训证明"
                          />
                        </div>
                        <div>
                          <label className="label text-orange-700">补正原因（必填）</label>
                          <textarea
                            className="textarea border-orange-200 focus:ring-orange-400"
                            rows={2}
                            value={rectificationReason}
                            onChange={(e) => setRectificationReason(e.target.value)}
                            placeholder="明确告知需要补正的材料或信息"
                          />
                        </div>
                      </>
                    )}

                    {needResubmit && (
                      <div>
                        <label className="label text-brand-700">补正说明（必填）</label>
                        <textarea
                          className="textarea border-brand-200 focus:ring-brand-400"
                          rows={2}
                          value={rectificationReason}
                          onChange={(e) => setRectificationReason(e.target.value)}
                          placeholder="说明已补正的材料或纠正信息"
                        />
                      </div>
                    )}

                    {needAcceptance && action === 'acceptance_pass' && (
                      <div>
                        <label className="label text-emerald-700">验收结论（必填）</label>
                        <textarea
                          className="textarea border-emerald-200 focus:ring-emerald-400"
                          rows={2}
                          value={acceptanceComment}
                          onChange={(e) => setAcceptanceComment(e.target.value)}
                          placeholder="设备完好情况、学生出勤、实训报告、损耗情况等"
                        />
                      </div>
                    )}

                    {needEvidence && (
                      <>
                        <div>
                          <label className="label">补充证据链接</label>
                          <div className="flex gap-2 mb-2">
                            <input
                              className="input"
                              value={evidenceInput}
                              onChange={(e) => setEvidenceInput(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addEvidence())}
                              placeholder="粘贴链接如 https://.../report.pdf"
                            />
                            <button className="btn-ghost" onClick={addEvidence}>
                              添加
                            </button>
                          </div>
                          {evidenceUrls.length > 0 && (
                            <div className="space-y-1">
                              {evidenceUrls.map((u, i) => (
                                <div
                                  key={i}
                                  className="flex items-center justify-between p-2 rounded bg-gray-50 text-xs text-gray-700"
                                >
                                  <span className="truncate">{u}</span>
                                  <button
                                    onClick={() =>
                                      setEvidenceUrls((p) => p.filter((_, j) => j !== i))
                                    }
                                    className="text-rose-500"
                                  >
                                    <XCircle size={14} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="label mb-0">附件模拟</label>
                            <button className="text-xs text-brand-600 hover:underline" onClick={addAttachment}>
                              + 添加附件
                            </button>
                          </div>
                          {attachments.length === 0 && (
                            <div className="text-xs text-gray-400">
                              点击添加会生成演示附件（用于证据校验）
                            </div>
                          )}
                          {attachments.map((a, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-between p-2 rounded bg-gray-50 text-xs text-gray-700 mb-1"
                            >
                              <span>{a.file_name}</span>
                              <button
                                onClick={() => setAttachments((p) => p.filter((_, j) => j !== i))}
                                className="text-rose-500"
                              >
                                <XCircle size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {(action === 'confirm_use' || action === 'register_return') && (
                      <div className="flex items-center gap-3 p-2 rounded bg-gray-50 text-xs">
                        {action === 'confirm_use' && (
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={startUse}
                              onChange={(e) => setStartUse(e.target.checked)}
                            />
                            同时记录实际取用时间
                          </label>
                        )}
                        {action === 'register_return' && (
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={endUse}
                              onChange={(e) => setEndUse(e.target.checked)}
                            />
                            同时记录实际归还时间
                          </label>
                        )}
                      </div>
                    )}

                    {(action === 'register_return' || action === 'acceptance_pass') && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="label mb-0">损耗登记（可选）</label>
                          <button className="text-xs text-brand-600 hover:underline" onClick={addLoss}>
                            + 登记损耗
                          </button>
                        </div>
                        {lossRecords.map((l, i) => (
                          <div
                            key={i}
                            className="p-3 rounded-lg border border-gray-100 mb-2 space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-gray-600">损耗 #{i + 1}</span>
                              <button
                                className="text-rose-500 text-xs"
                                onClick={() =>
                                  setLossRecords((p) => p.filter((_, j) => j !== i))
                                }
                              >
                                移除
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <select
                                className="select"
                                value={l.loss_type}
                                onChange={(e) =>
                                  setLossRecords((p) =>
                                    p.map((x, j) => (j === i ? { ...x, loss_type: e.target.value } : x)),
                                  )
                                }
                              >
                                {['正常损耗', '异常损坏', '配件丢失', '人为损坏'].map((t) => (
                                  <option key={t}>{t}</option>
                                ))}
                              </select>
                              <select
                                className="select"
                                value={l.loss_level}
                                onChange={(e) =>
                                  setLossRecords((p) =>
                                    p.map((x, j) => (j === i ? { ...x, loss_level: e.target.value } : x)),
                                  )
                                }
                              >
                                {['一般', '较重', '严重'].map((t) => (
                                  <option key={t}>{t}</option>
                                ))}
                              </select>
                              <input
                                className="input"
                                placeholder="数量"
                                type="number"
                                value={l.quantity}
                                onChange={(e) =>
                                  setLossRecords((p) =>
                                    p.map((x, j) => (j === i ? { ...x, quantity: +e.target.value } : x)),
                                  )
                                }
                              />
                              <input
                                className="input"
                                placeholder="估值 ¥"
                                type="number"
                                value={l.estimated_value}
                                onChange={(e) =>
                                  setLossRecords((p) =>
                                    p.map((x, j) => (j === i ? { ...x, estimated_value: +e.target.value } : x)),
                                  )
                                }
                              />
                            </div>
                            <textarea
                              className="textarea"
                              rows={2}
                              placeholder="损耗描述（必填）"
                              value={l.loss_description}
                              onChange={(e) =>
                                setLossRecords((p) =>
                                  p.map((x, j) => (j === i ? { ...x, loss_description: e.target.value } : x)),
                                )
                              }
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t border-gray-100 space-y-2">
                      <div className="text-xs text-gray-500 flex items-start gap-1">
                        <ShieldCheck size={12} className="mt-0.5" />
                        提交时后端会校验：角色权限、当前状态、版本号、必填证据、补正原因、退回意见、上一处理人结果；
                        异常将拦截进审计备注。
                      </div>
                      <button
                        className="btn-primary w-full py-2.5"
                        onClick={doProcess}
                        disabled={processing}
                      >
                        {processing ? '处理中...' : '提交办理'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  title, icon, children,
}: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-3 text-gray-900 font-semibold text-sm">
        {icon}
        {title}
      </div>
      {children}
    </div>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">{children}</div>;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className="text-sm text-gray-800">{value}</div>
    </div>
  );
}

function Timeline({ records }: { records: any[] }) {
  if (!records.length)
    return <div className="text-sm text-gray-400">暂无处理记录</div>;
  const sorted = [...records].sort(
    (a, b) => new Date(a.processed_at).getTime() - new Date(b.processed_at).getTime(),
  );
  return (
    <div className="relative pl-8">
      <div className="absolute left-2.5 top-2 bottom-2 w-px bg-gray-200" />
      {sorted.map((r) => (
        <div key={r.id} className="relative mb-6 last:mb-0">
          <div className="absolute -left-6 top-1 w-4 h-4 rounded-full bg-white border-2 border-brand-500" />
          <div className="p-4 rounded-lg bg-gray-50 border border-gray-100">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="font-semibold text-gray-900 text-sm">{r.action}</span>
              <span className="tag">v{r.version}</span>
              {r.from_status && (
                <span className={`badge ${statusColorMap[r.from_status]}`}>
                  {r.from_status}
                </span>
              )}
              {r.to_status && r.from_status && (
                <span className="text-gray-400 text-xs">→</span>
              )}
              {r.to_status && (
                <span className={`badge ${statusColorMap[r.to_status]}`}>
                  {r.to_status}
                </span>
              )}
              <span className="ml-auto text-xs text-gray-500 flex items-center gap-1">
                <span className={`badge ${roleColorMap[r.operator.role]}`} style={{ border: 'none' }}>
                  {r.operator.full_name}
                </span>
                <span>{formatDateTime(r.processed_at)}</span>
              </span>
            </div>
            {r.comment && (
              <div className="text-sm text-gray-700 mb-2 whitespace-pre-wrap">{r.comment}</div>
            )}
            <div className="flex flex-wrap gap-2 text-[11px]">
              {r.evidence_required && (
                <span className={`badge ${r.evidence_provided ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                  {r.evidence_provided ? '✓' : '✗'} 证据材料
                </span>
              )}
              <span
                className={`badge ${r.rectification_checked ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-50 text-gray-500 border-gray-200'}`}
              >
                {r.rectification_checked ? '✓' : '○'} 补正校验
              </span>
              <span
                className={`badge ${r.previous_result_checked ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}
              >
                {r.previous_result_checked ? '✓' : '✗'} 上一节点结果
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
