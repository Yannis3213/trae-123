import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import {
  STATUS_LABEL, STAGE_LABEL, LEVEL_LABEL, ROLE_LABEL,
  type KnowledgeOrder, type AuditTrail, type EvidenceFile, type EvidenceType, type User
} from '../types';
import dayjs from 'dayjs';

const EVIDENCE_TYPE_LABEL: Record<EvidenceType, string> = {
  SCREENSHOT: '截图', LOG: '日志', AUDIO: '录音', DOCUMENT: '文档', OTHER: '其他',
};

const STAGE_FLOW: { stage: string; label: string; role: string }[] = [
  { stage: 'REGISTER', label: '登记（待审核）', role: '客服坐席' },
  { stage: 'VERIFY', label: '过程核验（审核通过）', role: '质检主管' },
  { stage: 'ARCHIVE', label: '复核归档（已同步）', role: '客服经理' },
];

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

  const canAdvance = () => {
    if (!user) return false;
    const allowMap: Record<string, string[]> = {
      CS_AGENT: ['REGISTER'],
      QC_SUPERVISOR: ['VERIFY'],
      CS_MANAGER: ['ARCHIVE', 'VERIFY'],
      ADMIN: ['REGISTER', 'VERIFY', 'ARCHIVE'],
    };
    return (allowMap[user.role] || []).includes(order.stage);
  };

  const nextStageLabel = () => {
    if (order.status === 'PENDING_AUDIT') return '推进至 审核通过（质检主管核验）';
    if (order.status === 'AUDIT_PASSED') return '推进至 已同步（客服经理归档）';
    return '已完成，无需推进';
  };

  const advance = async () => {
    if (!order) return;
    setAdvancing(true);
    try {
      const evidences: any[] = [];
      // 如有待提交的证据，带过去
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
        { id: 'local', orderId: r.id, action: 'ADVANCE', before: null, after: { status: r.status }, note: `【${user?.displayName}】手动刷新前显示的本地状态`, actorName: user?.displayName, actorRole: user?.role, createdAt: new Date().toISOString() } as any,
        ...prev,
      ]);
      showToast('success', `状态已推进：${STATUS_LABEL[r.status]}（下一处理人已同步写回）`);
      setAdvNote(''); setAdvAnomaly(''); setAdvNextHandler(''); setEvidenceOpen(false);
      bumpTick();
      // 异步刷新审计轨迹
      setTimeout(async () => {
        try {
          const a = await api.orders.audit(order.id) as AuditTrail[];
          setAudit(a);
        } catch {}
      }, 200);
    } catch (e: any) {
      showToast('error', `推进失败：${e.message || '未知错误'}`);
    } finally {
      setAdvancing(false);
    }
  };

  const openEdit = () => {
    if (!order) return;
    setEditForm({
      title: order.title,
      content: order.content,
      knowledgeCategory: order.knowledgeCategory || '',
      warningLevel: order.warningLevel,
      deadline: order.deadline || '',
      ownerId: order.ownerId || '',
      nextHandlerId: order.nextHandlerId || '',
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
      showToast('success', '修订单信息已更新，列表将同步刷新');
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
      showToast('success', '证据已补齐并同步至列表');
      setEvForm({ fileName: '', storedName: '', evidenceType: 'SCREENSHOT', description: '' });
      setEvidenceOpen(false);
      bumpTick();
    } catch (e: any) {
      showToast('error', e.message || '上传证据失败');
    } finally {
      setEditRunning(false);
    }
  };

  return (
    <div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, marginBottom: 18, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
              <code style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: 4 }}>{order.orderNo}</code>
              <span className={`tag status-${order.status}`}>{STATUS_LABEL[order.status]}</span>
              <span className={`tag stage-${order.stage}`}>{STAGE_LABEL[order.stage]}</span>
              <span className={`tag level-${order.warningLevel}`}>{LEVEL_LABEL[order.warningLevel]}</span>
              {order.hasEvidence || order.evidences?.length ? <span className="tag green">证据已提交</span> : <span className="tag red">缺证据</span>}
              <span className="tag gray">v{order.version}</span>
            </div>
            <h2 style={{ margin: 0 }}>{order.title}</h2>
            <div className="card-sub" style={{ marginTop: 6 }}>
              登记于 {dayjs(order.createdAt).format('YYYY-MM-DD HH:mm')} · 最后更新 {dayjs(order.updatedAt).format('YYYY-MM-DD HH:mm')}
              {order.deadline && <> · 截止 <strong style={{ color: order.deadline < new Date().toISOString().slice(0, 10) ? '#991b1b' : '#1f2937' }}>{order.deadline}</strong></>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={load}>🔄 刷新</button>
            <button onClick={openEdit}>✏️ 编辑信息</button>
            <button className="primary" disabled={!canAdvance()} onClick={advance} title={!canAdvance() ? `当前岗位${ROLE_LABEL[user?.role as any] || ''}无权在${STAGE_LABEL[order.stage]}环节推进` : ''}>
              {order.status === 'SYNCED' ? '已归档' : `▶️ ${nextStageLabel()}`}
            </button>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            {STAGE_FLOW.map(s => (
              <div key={s.stage} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: '#6b7280' }}>{s.label}<br /><span style={{ fontSize: 10 }}>{s.role}</span></div>
            ))}
          </div>
          <div className="progress" style={{ height: 10 }}>
            <div className="bar" style={{ width: `${order.status === 'SYNCED' ? 100 : (curStageIdx < 0 ? 0 : (curStageIdx + 1) / 3 * 100)}%` }} />
          </div>
        </div>

        <div className="meta-row">
          <div className="meta-item"><div className="k">分类</div><div className="v">{order.knowledgeCategory || '-'}</div></div>
          <div className="meta-item"><div className="k">责任人</div><div className="v">{nameOf(order.ownerId)}</div></div>
          <div className="meta-item"><div className="k">下一处理人</div><div className="v">{nameOf(order.nextHandlerId)}</div></div>
          <div className="meta-item"><div className="k">登记人</div><div className="v">{nameOf(order.registeredById)}</div></div>
          <div className="meta-item"><div className="k">核验人</div><div className="v">{order.verifiedAt ? `${nameOf(order.verifiedById)} @ ${dayjs(order.verifiedAt).format('MM-DD')}` : '-'}</div></div>
          <div className="meta-item"><div className="k">归档人</div><div className="v">{order.archivedAt ? `${nameOf(order.archivedById)} @ ${dayjs(order.archivedAt).format('MM-DD')}` : '-'}</div></div>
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
            <span className="card-sub">按岗位权限：登记→核验→归档</span>
          </div>
          {order.status === 'SYNCED' ? (
            <div className="banner success"><div>✅ 该知识修订单已归档（已同步）。如需修改请通过申诉流程重新登记。</div></div>
          ) : (
            <>
              <div className="banner info">
                <div>
                  当前环节：<strong>{STAGE_LABEL[order.stage]}</strong>（{canAdvance() ? <span style={{ color: '#065f46' }}>您可操作</span> : <span style={{ color: '#991b1b' }}>当前岗位无权操作</span>}）<br />
                  下一步：{nextStageLabel()}
                </div>
              </div>
              <label>操作备注（将写入审计轨迹）</label>
              <textarea value={advNote} onChange={e => setAdvNote(e.target.value)} placeholder={`例如：【${STAGE_LABEL[order.stage]}】环节核查通过，资料齐全`} />
              <div className="form-row">
                <div>
                  <label>下一处理人（同步写回列表和月底队列）</label>
                  <select value={advNextHandler} onChange={e => setAdvNextHandler(e.target.value)}>
                    <option value="">按流程自动流转</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
                  </select>
                </div>
                <div>
                  <label>异常说明（将同步到列表）</label>
                  <input value={advAnomaly} onChange={e => setAdvAnomaly(e.target.value)} placeholder={order.anomalyNote || '例如：客户资料少一页'} />
                </div>
              </div>
              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button disabled={!canAdvance() || advancing} onClick={advance} className="primary">
                  {advancing ? '提交中…' : `提交并推进 → ${nextStageLabel()}`}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="card">
          <div className="card-title">审计轨迹</div>
          {audit.length === 0 ? <div className="empty" style={{ padding: 16 }}>暂无操作记录</div> : (
            <div className="timeline">
              {audit.map(t => (
                <div key={t.id} className="timeline-item">
                  <div className="t">{dayjs(t.createdAt).format('YYYY-MM-DD HH:mm:ss')}</div>
                  <div className="n">
                    <span className="tag blue">{t.action}</span>
                    {t.actorName && <span style={{ marginLeft: 6 }}>{t.actorName}</span>}
                    {t.actorRole && <span className="tag gray" style={{ marginLeft: 6 }}>{ROLE_LABEL[t.actorRole as any] || t.actorRole}</span>}
                  </div>
                  <div className="d">{t.note}</div>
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
        <Modal title="✏️ 编辑修订单信息" onClose={() => setEditOpen(false)}>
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
              <label>下一处理人</label>
              <select value={editForm.nextHandlerId || ''} onChange={e => setEditForm(s => ({ ...s, nextHandlerId: e.target.value }))}>
                <option value="">自动</option>
                {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
              </select>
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
