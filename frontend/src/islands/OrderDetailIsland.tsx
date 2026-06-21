import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import {
  STATUS_LABEL, STAGE_LABEL, LEVEL_LABEL, ROLE_LABEL, REASON_LABEL,
  type KnowledgeOrder, type AuditTrail, type EvidenceFile, type EvidenceType, type User, type UserRole
} from '../types';
import dayjs from 'dayjs';

const EVIDENCE_TYPE_LABEL: Record<EvidenceType, string> = {
  SCREENSHOT: '截图', LOG: '日志', AUDIO: '录音', DOCUMENT: '文档', OTHER: '其他',
};

const STAGE_FLOW: { stage: string; label: string; role: UserRole; roleLabel: string; targetStatus: string }[] = [
  { stage: 'REGISTER', label: '登记', role: 'CS_AGENT', roleLabel: '客服坐席', targetStatus: 'PENDING_AUDIT' },
  { stage: 'VERIFY', label: '过程核验', role: 'QC_SUPERVISOR', roleLabel: '质检主管', targetStatus: 'AUDIT_PASSED' },
  { stage: 'ARCHIVE', label: '复核归档', role: 'CS_MANAGER', roleLabel: '客服经理', targetStatus: 'SYNCED' },
];

const NEXT_STAGE_ROLE: Record<string, UserRole> = {
  REGISTER: 'QC_SUPERVISOR',
  VERIFY: 'CS_MANAGER',
};

const ROLE_ALLOWED_STAGE: Record<UserRole, string[]> = {
  CS_AGENT: ['REGISTER'],
  QC_SUPERVISOR: ['VERIFY'],
  CS_MANAGER: ['ARCHIVE'],
  ADMIN: ['REGISTER', 'VERIFY', 'ARCHIVE'],
};

export default function OrderDetailIsland({ orderId }: { orderId: string }) {
  const user = useAppStore(s => s.user);
  const upsertOrder = useAppStore(s => s.upsertOrder);
  const orderMap = useAppStore(s => s.orderMap);
  const bumpTick = useAppStore(s => s.bumpTick);
  const showToast = useAppStore(s => s.showToast);
  const pageTick = useAppStore(s => s.pageTick);

  const [order, setOrder] = useState<KnowledgeOrder | null>(orderMap[orderId] || null);
  const [audit, setAudit] = useState<AuditTrail[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const [advNote, setAdvNote] = useState('');
  const [advNextHandler, setAdvNextHandler] = useState('');
  const [advAnomaly, setAdvAnomaly] = useState('');
  const [advancing, setAdvancing] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [editRunning, setEditRunning] = useState(false);

  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [evForm, setEvForm] = useState({ fileName: '', storedName: '', evidenceType: 'SCREENSHOT' as EvidenceType, description: '' });

  const load = async () => {
    setLoading(true);
    try {
      const [o, a, us] = await Promise.all([
        api.orders.get(orderId) as Promise<KnowledgeOrder>,
        api.orders.audit(orderId) as Promise<AuditTrail[]>,
        api.users() as Promise<User[]>,
      ]);
      setOrder(o);
      setAudit(a);
      setUsers(us);
      upsertOrder(o);
    } catch (e: any) {
      showToast('error', e.message || '加载详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [orderId, pageTick]);

  if (loading) return <div className="card"><div className="empty">加载知识修订单详情…</div></div>;
  if (!order) return <div className="card"><div className="empty"><div className="emoji">⚠️</div>知识修订单不存在</div></div>;

  const curStageIdx = STAGE_FLOW.findIndex(s => s.stage === order.stage);

  const nameOf = (id?: string) => users.find(u => u.id === id)?.displayName || id?.slice(0, 8) || '-';

  const canAdvance = useMemo(() => {
    if (!user) return false;
    if (order.status === 'SYNCED') return false;
    return (ROLE_ALLOWED_STAGE[user.role] || []).includes(order.stage);
  }, [user, order.status, order.stage]);

  const recommendedNext = useMemo(() => {
    if (!order.stage) return [] as User[];
    const nextRole = NEXT_STAGE_ROLE[order.stage];
    if (!nextRole) return [] as User[];
    return users.filter(u => u.role === nextRole && u.active !== false);
  }, [order.stage, users]);

  useEffect(() => {
    if (!canAdvance) return;
    const nextRole = NEXT_STAGE_ROLE[order.stage];
    if (!nextRole) {
      setAdvNextHandler('');
      return;
    }
    if (advNextHandler) {
      const curUser = users.find(u => u.id === advNextHandler);
      if (!curUser || curUser.role !== nextRole) {
        const def = users.find(u => u.role === nextRole);
        setAdvNextHandler(def?.id || '');
      }
    } else {
      const def = users.find(u => u.role === nextRole);
      if (def) setAdvNextHandler(def.id);
    }
    // eslint-disable-next-line
  }, [order.stage, canAdvance, users.length]);

  const nextHandlerOptions = useMemo(() => {
    if (!order.stage) return [] as User[];
    const nextRole = NEXT_STAGE_ROLE[order.stage];
    if (!nextRole) return [] as User[];
    return users.filter(u => u.role === nextRole && u.active !== false);
  }, [order.stage, users]);

  const editNextHandlerOptions = useMemo(() => {
    if (!order.stage) return [] as User[];
    const nextRole = NEXT_STAGE_ROLE[order.stage];
    if (!nextRole) return [] as User[];
    return users.filter(u => u.role === nextRole && u.active !== false);
  }, [order.stage, users]);

  const nextStageLabel = () => {
    if (order.status === 'PENDING_AUDIT' && order.stage === 'REGISTER') return '推进至 审核通过（质检主管核验）';
    if (order.status === 'PENDING_AUDIT' && order.stage === 'VERIFY') return '推进至 审核通过（流转到客服经理待归档）';
    if (order.status === 'AUDIT_PASSED') return '推进至 已同步（客服经理归档）';
    return '已完成，无需推进';
  };

  const advance = async () => {
    if (!order) return;
    setAdvancing(true);
    try {
      const evidences: any[] = [];
      if (evidenceOpen && evForm.fileName && evForm.storedName) {
        evidences.push({ ...evForm });
      }
      const r = await api.orders.advance(order.id, {
        version: order.version,
        note: advNote,
        nextHandlerId: advNextHandler || undefined,
        anomalyNote: advAnomaly || order.anomalyNote || undefined,
        evidences: evidences.length ? evidences : undefined,
      });
      setOrder(r);
      upsertOrder(r);
      setAudit(prev => [
        { id: 'local', orderId: r.id, action: 'ADVANCE', before: { status: order.status, stage: order.stage }, after: { status: r.status, stage: r.stage, nextHandlerId: r.nextHandlerId, verifiedById: r.verifiedById, archivedById: r.archivedById }, note: `【${user?.displayName}】将【${order.stage}】推进到【${r.status}】`, actorName: user?.displayName, actorRole: user?.role, createdAt: new Date().toISOString() } as any,
        ...prev,
      ]);
      const msg = r.stage === 'ARCHIVE'
        ? `已推进到复核归档环节（下一处理人：${nameOf(r.nextHandlerId)}），月底队列已同步`
        : (r.status === 'SYNCED'
            ? `已完成归档（归档人：${nameOf(r.archivedById)}），月底队列已标记完成`
            : (r.stage === 'VERIFY'
                ? `已推进到核验环节（下一处理人：${nameOf(r.nextHandlerId)}，核验人将由质检主管在VERIFY环节写入）`
                : `已推进到下一环节（下一处理人：${nameOf(r.nextHandlerId)}）`));
      showToast('success', msg);
      setAdvNote(''); setAdvAnomaly(''); setEvidenceOpen(false);
      bumpTick();
      setTimeout(async () => {
        try {
          const a = await api.orders.audit(order.id) as AuditTrail[];
          setAudit(a);
        } catch {}
      }, 200);
    } catch (e: any) {
      showToast('error', `推进失败：${e.message || '未知错误'}`);
      setTimeout(() => load(), 300);
    } finally {
      setAdvancing(false);
    }
  };

  const openEdit = () => {
    if (!order) return;
    const nextRole = NEXT_STAGE_ROLE[order.stage];
    let safeNextHandler = order.nextHandlerId || '';
    if (safeNextHandler && nextRole) {
      const curUser = users.find(u => u.id === safeNextHandler);
      if (!curUser || curUser.role !== nextRole) {
        safeNextHandler = '';
      }
    } else if (safeNextHandler && !nextRole) {
      safeNextHandler = '';
    }
    setEditForm({
      title: order.title,
      content: order.content,
      knowledgeCategory: order.knowledgeCategory || '',
      warningLevel: order.warningLevel,
      deadline: order.deadline || '',
      ownerId: order.ownerId || '',
      nextHandlerId: safeNextHandler,
      anomalyNote: order.anomalyNote || '',
      version: order.version,
    });
    setEditOpen(true);
  };

  const submitEdit = async () => {
    if (!order) return;
    setEditRunning(true);
    try {
      const r = await api.orders.update(order.id, editForm);
      setOrder(r);
      upsertOrder(r);
      showToast('success', '修订单信息已更新，列表、月底队列已同步刷新');
      setEditOpen(false);
      bumpTick();
    } catch (e: any) {
      showToast('error', `更新失败：${e.message || '未知错误'}`);
    } finally {
      setEditRunning(false);
    }
  };

  const addEvidence = async () => {
    if (!order) return;
    if (!evForm.fileName || !evForm.storedName) return showToast('error', '请填写证据文件信息');
    setEditRunning(true);
    try {
      const r = await api.orders.update(order.id, {
        evidences: [{ ...evForm }],
        version: order.version,
      });
      setOrder(r);
      upsertOrder(r);
      showToast('success', '证据已补齐，可继续推进（月底队列同步）');
      setEvForm({ fileName: '', storedName: '', evidenceType: 'SCREENSHOT', description: '' });
      setEvidenceOpen(false);
      bumpTick();
    } catch (e: any) {
      showToast('error', e.message || '上传证据失败');
    } finally {
      setEditRunning(false);
    }
  };

  const currentStageFlow = STAGE_FLOW.find(s => s.stage === order.stage);

  return (
    <div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, marginBottom: 18, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 320 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
              <code style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 4 }}>{order.orderNo}</code>
              <span className={`tag status-${order.status}`}>{STATUS_LABEL[order.status]}</span>
              <span className={`tag stage-${order.stage}`}>{STAGE_LABEL[order.stage]}</span>
              <span className={`tag level-${order.warningLevel}`}>{LEVEL_LABEL[order.warningLevel]}</span>
              {order.hasEvidence || order.evidences?.length ? <span className="tag green">证据已提交</span> : <span className="tag red">缺证据</span>}
              <span className="tag gray">v{order.version}</span>
              {user && <span className="tag cyan">我的角色：{ROLE_LABEL[user.role]}</span>}
            </div>
            <h2 style={{ margin: 0 }}>{order.title}</h2>
            <div className="card-sub" style={{ marginTop: 6 }}>
              登记于 {dayjs(order.createdAt).format('YYYY-MM-DD HH:mm')} · 最后更新 {dayjs(order.updatedAt).format('YYYY-MM-DD HH:mm')}
              {order.deadline && <> · 截止 <strong style={{ color: order.deadline < new Date().toISOString().slice(0, 10) ? '#991b1b' : '#1f2937' }}>{order.deadline}</strong></>}
            </div>
            {order.lastFailureReason && (
              <div className="banner error" style={{ marginTop: 10 }}>
                <div>
                  <strong>上次推进失败：</strong>
                  <span className="tag red" style={{ marginRight: 6 }}>{REASON_LABEL[order.lastFailureReason] || order.lastFailureReason}</span>
                  {order.lastFailureMessage}
                </div>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={load}>🔄 刷新</button>
            <button onClick={openEdit}>✏️ 编辑信息</button>
            <button className="primary" disabled={!canAdvance || advancing} onClick={advance} title={!canAdvance ? (order.status === 'SYNCED' ? '已完成，无需推进' : `当前岗位【${ROLE_LABEL[user?.role as any] || ''}】只可操作【${(ROLE_ALLOWED_STAGE[user?.role as any] || []).map(x => STAGE_LABEL[x as any]).join('/') || '-'}】环节，当前为【${STAGE_LABEL[order.stage]}】`) : ''}>
              {order.status === 'SYNCED' ? '✅ 已归档' : `▶️ ${nextStageLabel()}`}
            </button>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            {STAGE_FLOW.map((s, idx) => {
              const done = (idx < curStageIdx) || order.status === 'SYNCED';
              const active = idx === curStageIdx && order.status !== 'SYNCED';
              return (
                <div key={s.stage} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: done ? '#065f46' : (active ? '#1d4ed8' : '#6b7280'), fontWeight: active ? 600 : 400 }}>
                  {done ? '✅' : active ? '🔄' : '⏳'} {s.label}
                  <span style={{ display: 'block', fontSize: 11, marginTop: 2, color: active ? '#1d4ed8' : '#6b7280' }}>
                    {s.roleLabel}{s === currentStageFlow && active && canAdvance && <> · 您可操作</>}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="progress" style={{ height: 10 }}>
            <div className="bar" style={{ width: `${order.status === 'SYNCED' ? 100 : (curStageIdx < 0 ? 0 : (curStageIdx + 1) / 3 * 100)}%` }} />
          </div>
        </div>

        <div className="meta-row">
          <div className="meta-item"><div className="k">分类</div><div className="v">{order.knowledgeCategory || '-'}</div></div>
          <div className="meta-item"><div className="k">责任人</div><div className="v">{nameOf(order.ownerId)}</div></div>
          <div className="meta-item"><div className="k">下一处理人</div><div className="v" style={{ fontWeight: canAdvance ? 600 : 400, color: nextHandlerOptions.length ? '#1d4ed8' : '#374151' }}>
            {nameOf(order.nextHandlerId)}
            {nextHandlerOptions.length > 0 && order.nextHandlerId && <span className="tag blue" style={{ marginLeft: 6, fontSize: 10 }}>待处理</span>}
            {!nextHandlerOptions.length && order.status === 'SYNCED' && <span className="tag green" style={{ marginLeft: 6, fontSize: 10 }}>已完成</span>}
          </div></div>
          <div className="meta-item"><div className="k">登记人</div><div className="v">{nameOf(order.registeredById)} {order.registeredAt && <span style={{ fontSize: 11, color: '#6b7280' }}>@ {dayjs(order.registeredAt).format('MM-DD')}</span>}</div></div>
          <div className="meta-item"><div className="k">核验人(verifiedBy)</div><div className="v" style={{ color: order.verifiedById ? '#065f46' : '#9ca3af' }}>
            {order.verifiedById
              ? `${nameOf(order.verifiedById)} @ ${dayjs(order.verifiedAt as any).format('MM-DD')}`
              : (order.stage === 'REGISTER' || order.stage === 'VERIFY'
                  ? <span style={{ color: '#9ca3af' }}>（VERIFY环节由质检主管写入）</span>
                  : <span style={{ color: '#9ca3af' }}>待核验</span>)}
          </div></div>
          <div className="meta-item"><div className="k">归档人(archivedBy)</div><div className="v" style={{ color: order.archivedById ? '#065f46' : '#9ca3af' }}>
            {order.archivedById
              ? `${nameOf(order.archivedById)} @ ${dayjs(order.archivedAt as any).format('MM-DD')}`
              : (order.stage !== 'ARCHIVE' && order.status !== 'SYNCED'
                  ? <span style={{ color: '#9ca3af' }}>（ARCHIVE环节由客服经理写入）</span>
                  : <span style={{ color: '#9ca3af' }}>待归档</span>)}
          </div></div>
          <div className="meta-item"><div className="k">预警等级</div><div className="v"><span className={`tag level-${order.warningLevel}`}>{LEVEL_LABEL[order.warningLevel]}</span></div></div>
          <div className="meta-item"><div className="k">当前环节</div><div className="v"><span className={`tag stage-${order.stage}`}>{STAGE_LABEL[order.stage]}</span></div></div>
        </div>

        {order.anomalyNote && (
          <div className="banner warn" style={{ marginTop: 16 }}>
            <div><strong>⚠️ 异常说明：</strong>{order.anomalyNote}</div>
          </div>
        )}
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-title">详细内容</div>
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, padding: '12px', background: '#f8fafc', borderRadius: 8, border: '1px solid var(--border)' }}>
            {order.content}
          </div>
        </div>

        <div className="card">
          <div className="card-title">
            证据清单
            <span className="card-sub">{order.evidences?.length || 0} 个证据文件</span>
            <button className="sm" style={{ float: 'right' }} onClick={() => setEvidenceOpen(v => !v)}>{evidenceOpen ? '取消' : '➕ 补齐证据'}</button>
          </div>
          {evidenceOpen && (
            <div style={{ marginBottom: 14, padding: 12, background: '#f8fafc', border: '1px dashed var(--border)', borderRadius: 8 }}>
              <div className="form-row">
                <div>
                  <label>显示文件名</label>
                  <input value={evForm.fileName} onChange={e => setEvForm(s => ({ ...s, fileName: e.target.value }))} placeholder="如：通话截图.png" />
                </div>
                <div>
                  <label>存储名（模拟）</label>
                  <input value={evForm.storedName} onChange={e => setEvForm(s => ({ ...s, storedName: e.target.value || `${Date.now()}.dat` }))} placeholder="自动生成或输入" />
                </div>
              </div>
              <div className="form-row">
                <div>
                  <label>证据类型</label>
                  <select value={evForm.evidenceType} onChange={e => setEvForm(s => ({ ...s, evidenceType: e.target.value as EvidenceType }))}>
                    {Object.entries(EVIDENCE_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label>描述</label>
                  <input value={evForm.description} onChange={e => setEvForm(s => ({ ...s, description: e.target.value }))} />
                </div>
              </div>
              <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button className="sm" onClick={() => setEvidenceOpen(false)}>取消</button>
                <button className="sm primary" onClick={addEvidence} disabled={editRunning}>提交证据</button>
              </div>
            </div>
          )}
          {(!order.evidences || order.evidences.length === 0) && (
            <div className="empty" style={{ padding: 20 }}><div className="emoji">📎</div>暂未上传证据，推进前请补齐</div>
          )}
          {order.evidences?.map((ev: EvidenceFile) => (
            <div key={ev.id} style={{ padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 8, display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 600 }}>
                  📄 {ev.fileName}
                  <span className="tag cyan" style={{ marginLeft: 8 }}>{EVIDENCE_TYPE_LABEL[ev.evidenceType] || ev.evidenceType}</span>
                  <span className={`tag ${ev.verifyStatus === 'verified' ? 'green' : 'yellow'}`} style={{ marginLeft: 6 }}>{ev.verifyStatus === 'verified' ? '已核验' : '待核验'}</span>
                </div>
                {ev.description && <div style={{ fontSize: 12, color: 'var(--text-light)' }}>{ev.description}</div>}
                <div style={{ fontSize: 11, color: 'var(--text-light)', marginTop: 4 }}>上传人 {nameOf(ev.uploadedById)} · {dayjs(ev.createdAt).format('MM-DD HH:mm')}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-title">
            推进 / 流转操作
            <span className="card-sub">按岗位权限：登记(客服坐席) → 核验(质检主管) → 归档(客服经理)</span>
          </div>
          {order.status === 'SYNCED' ? (
            <div className="banner success"><div>✅ 该知识修订单已归档（已同步）。月底队列已标记为 <strong>DONE</strong>（完成）。如需修改请通过申诉流程重新登记。</div></div>
          ) : (
            <>
              <div className="banner info">
                <div>
                  当前环节：<strong>{STAGE_LABEL[order.stage]}</strong>（应处理岗位：<strong style={{ color: '#1d4ed8' }}>{currentStageFlow?.roleLabel || '-'}</strong>）<br />
                  {canAdvance
                    ? <span style={{ color: '#065f46' }}>✅ 您的岗位【{ROLE_LABEL[user?.role as any]}】有权在本环节操作</span>
                    : <span style={{ color: '#991b1b' }}>❌ 您的岗位【{ROLE_LABEL[user?.role as any] || '未登录'}】无权在【{STAGE_LABEL[order.stage]}】环节操作；请找相应岗位处理（{currentStageFlow?.roleLabel}）</span>}
                  <br />
                  下一目标状态：{nextStageLabel()}
                </div>
              </div>
              <label>操作备注（将写入审计轨迹 before/after）</label>
              <textarea value={advNote} onChange={e => setAdvNote(e.target.value)} placeholder={`例如：【${STAGE_LABEL[order.stage]}】环节核查通过，资料齐全`} />
              <div className="form-row">
                <div>
                  <label>下一处理人（按岗位自动推荐，同步写回月底队列责任人）</label>
                  <select value={advNextHandler} onChange={e => setAdvNextHandler(e.target.value)} disabled={!nextHandlerOptions.length}>
                    {nextHandlerOptions.length === 0
                      ? <option value="">（本操作后将完成归档，无下一处理人）</option>
                      : nextHandlerOptions.map(u => <option key={u.id} value={u.id}>⭐ {u.displayName} - {ROLE_LABEL[u.role]}（{NEXT_STAGE_ROLE[order.stage] === u.role ? '推荐岗位' : u.role}）</option>)}
                  </select>
                  {nextHandlerOptions.length > 0 && (
                    <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>⭐ 仅显示下一目标岗位【{ROLE_LABEL[NEXT_STAGE_ROLE[order.stage] as any]}】的人员（系统强制校验岗位匹配）</div>
                  )}
                </div>
                <div>
                  <label>异常说明（将同步到列表和月底队列）</label>
                  <input value={advAnomaly} onChange={e => setAdvAnomaly(e.target.value)} placeholder={order.anomalyNote || '例如：客户资料少一页，已电话确认补齐'} />
                </div>
              </div>
              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ fontSize: 12, color: '#6b7280' }}>
                  提交后将：① REGISTER→流转nextHandler / VERIFY→写verifiedBy / ARCHIVE→写archivedBy ② 更新nextHandlerId ③ 同步月底队列状态/责任人/预警 ④ 写审计轨迹
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button disabled={!canAdvance || advancing} onClick={advance} className="primary">
                    {advancing ? '提交中…' : `提交并推进 → ${STATUS_LABEL[currentStageFlow?.targetStatus as any] || nextStageLabel()}`}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-title">审计轨迹（前后状态 / 异常说明 / 失败原因）</div>
          {audit.length === 0 ? <div className="empty" style={{ padding: 16 }}>暂无操作记录</div> : (
            <div className="timeline">
              {audit.map(t => (
                <div key={t.id} className="timeline-item">
                  <div className="t">{dayjs(t.createdAt).format('YYYY-MM-DD HH:mm:ss')}</div>
                  <div className="n">
                    <span className={`tag ${t.action === 'ADVANCE_FAILED' ? 'red' : (t.action === 'ADVANCE' ? 'green' : (t.action === 'BATCH_ADVANCE' ? 'cyan' : 'blue'))}`}>{t.action}</span>
                    {t.actorName && <span style={{ marginLeft: 6 }}>{t.actorName}</span>}
                    {t.actorRole && <span className="tag gray" style={{ marginLeft: 6 }}>{ROLE_LABEL[t.actorRole as any] || t.actorRole}</span>}
                  </div>
                  <div className="d">{t.note}</div>
                  {t.before && typeof t.before === 'object' && Object.keys(t.before).length > 0 && (
                    <div style={{ marginTop: 4, padding: '4px 8px', background: '#fef2f2', borderRadius: 4, fontSize: 11, color: '#991b1b' }}>
                      <strong>Before：</strong>{JSON.stringify(t.before)}
                    </div>
                  )}
                  {t.after && typeof t.after === 'object' && Object.keys(t.after).length > 0 && (
                    <div style={{ marginTop: 4, padding: '4px 8px', background: '#f0fdf4', borderRadius: 4, fontSize: 11, color: '#065f46' }}>
                      <strong>After：</strong>{JSON.stringify(t.after)}
                    </div>
                  )}
                  {t.detail && typeof t.detail === 'object' && Object.keys(t.detail).length > 0 && (
                    <div style={{ marginTop: 4, padding: 6, background: '#f8fafc', borderRadius: 4, fontSize: 11 }}>
                      {JSON.stringify(t.detail)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {editOpen && (
        <Modal title="✏️ 编辑修订单信息（将同步月底队列）" onClose={() => setEditOpen(false)}>
          <div className="form-row">
            <div>
              <label>分类</label>
              <select value={editForm.knowledgeCategory} onChange={e => setEditForm(s => ({ ...s, knowledgeCategory: e.target.value }))}>
                <option>理赔管理</option><option>核保核赔</option><option>保全业务</option><option>产品规则</option><option>投诉处理</option><option>其他</option>
              </select>
            </div>
            <div>
              <label>预警等级</label>
              <select value={editForm.warningLevel} onChange={e => setEditForm(s => ({ ...s, warningLevel: e.target.value }))}>
                {Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <label>标题</label>
          <input value={editForm.title} onChange={e => setEditForm(s => ({ ...s, title: e.target.value }))} />
          <label>详细内容</label>
          <textarea value={editForm.content} onChange={e => setEditForm(s => ({ ...s, content: e.target.value }))} />
          <div className="form-row">
            <div>
              <label>责任人</label>
              <select value={editForm.ownerId || ''} onChange={e => setEditForm(s => ({ ...s, ownerId: e.target.value }))}>
                <option value="">未指派</option>
                {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
              </select>
            </div>
            <div>
              <label>下一处理人（仅目标岗位可选择，系统强制校验）</label>
              <select value={editForm.nextHandlerId || ''} onChange={e => setEditForm(s => ({ ...s, nextHandlerId: e.target.value }))} disabled={!editNextHandlerOptions.length}>
                <option value="">（系统自动分配）</option>
                {editNextHandlerOptions.map(u => <option key={u.id} value={u.id}>⭐ {u.displayName} - {ROLE_LABEL[u.role]}</option>)}
              </select>
              {editNextHandlerOptions.length > 0 && (
                <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>⭐ 仅【{ROLE_LABEL[NEXT_STAGE_ROLE[order.stage] as any]}】可作为【{STAGE_LABEL[order.stage]}】环节的下一处理人</div>
              )}
              {!editNextHandlerOptions.length && (
                <div style={{ fontSize: 11, color: '#991b1b', marginTop: 4 }}>当前环节无下一处理人（归档后即完成）</div>
              )}
            </div>
          </div>
          <div className="form-row">
            <div>
              <label>截止时间</label>
              <input type="date" value={editForm.deadline || ''} onChange={e => setEditForm(s => ({ ...s, deadline: e.target.value }))} />
            </div>
            <div>
              <label>异常说明</label>
              <input value={editForm.anomalyNote || ''} onChange={e => setEditForm(s => ({ ...s, anomalyNote: e.target.value }))} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            <button onClick={() => setEditOpen(false)}>取消</button>
            <button className="primary" disabled={editRunning} onClick={submitEdit}>{editRunning ? '提交中…' : '保存（乐观锁版本 v' + (order?.version || 1) + '）'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, maxWidth: 720, width: '100%', maxHeight: '88vh', overflowY: 'auto', boxShadow: 'var(--shadow-lg)' }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>{title}</strong>
          <button className="sm" onClick={onClose}>✕</button>
        </div>
        <div style={{ padding: 20 }}>{children}</div>
      </div>
    </div>
  );
}
