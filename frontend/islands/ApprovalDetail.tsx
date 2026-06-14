import { useState, useEffect } from 'preact/hooks';
import Layout, { PageHeader, Card, StatusBadge, WarningBadge, formatDate } from './AppLayout.tsx';
import { apiFetch, Approval, getUser, STATUS_MAP, ROLE_MAP } from '../utils/api.ts';

export default function ApprovalDetailIsland({ id }: { id: string }) {
  const user = getUser();
  const [data, setData] = useState<Approval | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error'>('success');
  const [remark, setRemark] = useState('');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [activeTab, setActiveTab] = useState('info');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<Approval>(`/approvals/${id}`);
      if (res.code === 0) setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  const showMsg = (msg: string, type: 'success' | 'error' = 'success') => {
    setMessage(msg); setMsgType(type);
    setTimeout(() => setMessage(''), 4000);
  };

  const doTransition = async (to: string, extraBody: any = {}) => {
    if (!data) return;
    const body = { to_status: to, version: data.version, remark: remark || undefined, ...extraBody };
    const res = await apiFetch(`/approvals/${id}/transition`, { method: 'POST', body: JSON.stringify(body) });
    showMsg(res.message, res.code === 0 ? 'success' : 'error');
    if (res.code === 0) {
      setRemark(''); setReason(''); setEvidence('');
      load();
    }
  };

  const doMaterialCheck = async (passed: boolean) => {
    const res = await apiFetch(`/approvals/${id}/material-check`, {
      method: 'POST',
      body: JSON.stringify({ passed, reason: passed ? undefined : reason })
    });
    showMsg(res.message, res.code === 0 ? 'success' : 'error');
    if (res.code === 0) { setReason(''); load(); }
  };

  const doInspection = async (confirmed: boolean) => {
    if (confirmed && !evidence) { alert('巡检确认必须提供证据说明'); return; }
    const res = await apiFetch(`/approvals/${id}/inspection`, {
      method: 'POST',
      body: JSON.stringify({ confirmed, evidence: confirmed ? evidence : undefined, reason: confirmed ? undefined : reason })
    });
    showMsg(res.message, res.code === 0 ? 'success' : 'error');
    if (res.code === 0) { setReason(''); setEvidence(''); load(); }
  };

  const doReturn = async () => {
    if (!reason) { alert('请填写退回原因'); return; }
    const res = await apiFetch(`/approvals/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
    showMsg(res.message, res.code === 0 ? 'success' : 'error');
    if (res.code === 0) { setReason(''); load(); }
  };

  const doResubmit = async () => {
    const res = await apiFetch(`/approvals/${id}/resubmit`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    });
    showMsg(res.message, res.code === 0 ? 'success' : 'error');
    if (res.code === 0) { setRemark(''); load(); }
  };

  const addAuditNote = async () => {
    if (!auditNote.trim()) return;
    const res = await apiFetch(`/approvals/${id}/audit-note`, {
      method: 'POST',
      body: JSON.stringify({ note: auditNote })
    });
    showMsg(res.message, res.code === 0 ? 'success' : 'error');
    if (res.code === 0) { setAuditNote(''); load(); }
  };

  if (loading) return <Layout active="approvals"><PageHeader title="加载中..." /></Layout>;
  if (!data) return <Layout active="approvals"><PageHeader title="审批单不存在" /></Layout>;

  const canActions = getAvailableActions(user, data);

  const timelineSteps = [
    { key: 'pending_accept', label: '待接单' },
    { key: 'accepted', label: '已接单' },
    { key: 'material_approved', label: '资料审核通过' },
    { key: 'inspection_confirmed', label: '巡检确认' },
    { key: 'reviewing', label: '复核中' },
    { key: 'passed', label: '验收通过' },
  ];
  const currentStepIdx = timelineSteps.findIndex(s => s.key === data.status);

  return (
    <Layout active="approvals">
      <PageHeader
        title={`装修审批单 - ${data.approval_no}`}
        subtitle={`版本 V${data.version}  ·  创建于 ${formatDate(data.created_at)}`}
        right={
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <StatusBadge status={data.status} />
            <WarningBadge level={data.warning_level} />
            <button onClick={load} style={{ padding: '7px 14px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#f8fafc', cursor: 'pointer' }}>🔄 刷新</button>
            <a href="/approvals" style={{ padding: '7px 14px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#f8fafc', textDecoration: 'none', color: '#475569', fontSize: 13 }}>← 返回列表</a>
          </div>
        }
      />

      <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
        {message && (
          <div style={{
            padding: 12, borderRadius: 8, marginBottom: 16, border: `1px solid ${msgType === 'success' ? '#a7f3d0' : '#fecaca'}`,
            background: msgType === 'success' ? '#ecfdf5' : '#fef2f2',
            color: msgType === 'success' ? '#059669' : '#dc2626', fontSize: 13
          }}>{message}</div>
        )}

        <Card style={{ marginBottom: 16, padding: 20 }}>
          <div style={{ fontSize: 13, color: '#64748b', marginBottom: 14 }}>状态流转</div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
            {timelineSteps.map((s, idx) => {
              const active = idx <= currentStepIdx || (currentStepIdx === -1 && data.status === 'returned' && s.key === 'pending_accept');
              return (
                <div key={s.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, position: 'relative' }}>
                  {idx < timelineSteps.length - 1 && (
                    <div style={{
                      position: 'absolute', top: 9, left: '50%', width: '100%', height: 2,
                      background: idx < currentStepIdx ? '#10b981' : '#e2e8f0'
                    }} />
                  )}
                  <div style={{
                    width: 20, height: 20, borderRadius: '50%',
                    background: active ? (idx === currentStepIdx ? '#3b82f6' : '#10b981') : '#e2e8f0',
                    color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, fontWeight: 600, zIndex: 1, border: '3px solid #fff',
                    boxShadow: idx === currentStepIdx ? '0 0 0 3px #3b82f644' : 'none'
                  }}>{idx + 1}</div>
                  <div style={{ marginTop: 8, fontSize: 11, color: active ? '#0f172a' : '#94a3b8', fontWeight: active ? 500 : 400 }}>{s.label}</div>
                </div>
              );
            })}
          </div>
          {data.status === 'returned' && (
            <div style={{ marginTop: 14, padding: 10, background: '#fef2f2', color: '#dc2626', borderRadius: 6, fontSize: 12, textAlign: 'center', border: '1px solid #fecaca' }}>
              ⚠️ 当前已退回补正，请客服管家补正材料后重新提交
            </div>
          )}
        </Card>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Card>
              <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0' }}>
                {[
                  { k: 'info', l: '基本信息' },
                  { k: 'material', l: '资料审核' },
                  { k: 'inspection', l: '巡检确认' },
                  { k: 'records', l: '处理记录' },
                  { k: 'audit', l: '审计备注' },
                  { k: 'exceptions', l: '异常原因' },
                ].map(t => (
                  <div key={t.k} onClick={() => setActiveTab(t.k)} style={{
                    padding: '12px 20px', cursor: 'pointer', fontSize: 13,
                    color: activeTab === t.k ? '#3b82f6' : '#64748b',
                    fontWeight: activeTab === t.k ? 600 : 400,
                    borderBottom: activeTab === t.k ? '2px solid #3b82f6' : '2px solid transparent',
                    marginBottom: -1
                  }}>{t.l}</div>
                ))}
              </div>
              <div style={{ padding: 20 }}>
                {activeTab === 'info' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 24px' }}>
                    {[
                      ['审批单号', data.approval_no, true],
                      ['申请人姓名', data.applicant_name],
                      ['房号', data.room_no],
                      ['联系电话', data.phone],
                      ['装修类型', data.decoration_type],
                      ['开工日期', data.start_date],
                      ['竣工日期', data.end_date],
                      ['当前处理人', data.current_handler || '—'],
                      ['材料审核', data.materials_checked ? '✅ 已审核' : '⚠️ 未审核'],
                      ['巡检确认', data.inspection_confirmed ? '✅ 已确认' : '⚠️ 未确认'],
                      ['处理截止', formatDate(data.deadline)],
                      ['更新时间', formatDate(data.updated_at)],
                    ].map(([k, v, mono]) => (
                      <div key={k as string}>
                        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>{k}</div>
                        <div style={{ fontSize: 13, color: '#0f172a', fontFamily: mono ? 'monospace' : 'inherit' }}>{v}</div>
                      </div>
                    ))}
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>装修说明</div>
                      <div style={{ fontSize: 13, color: '#0f172a', padding: 10, background: '#f8fafc', borderRadius: 6 }}>{data.description || '—'}</div>
                    </div>
                    {data.attachments && data.attachments.length > 0 && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>附件材料（{data.attachments.length}）</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {data.attachments.map(a => (
                            <span key={a.id} style={{
                              padding: '6px 12px', background: '#eff6ff', color: '#3b82f6',
                              borderRadius: 6, fontSize: 12, border: '1px solid #bfdbfe'
                            }}>📎 {a.file_name}</span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'material' && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                      <span style={{ fontSize: 13 }}>资料审核状态：</span>
                      <StatusBadge status={data.materials_checked ? 'material_approved' : 'pending_accept'} />
                    </div>
                    {user?.role === 'auditor' && data.status === 'accepted' && !data.materials_checked && (
                      <div style={{ padding: 14, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: 13, marginBottom: 10, color: '#0f172a' }}>执行资料审核</div>
                        <textarea placeholder="不通过时请填写原因" onInput={(e: any) => setReason(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13, minHeight: 70, boxSizing: 'border-box', marginBottom: 10 }} />
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button onClick={() => doMaterialCheck(true)} style={btnBlue}>审核通过</button>
                          <button onClick={() => doMaterialCheck(false)} style={btnRed}>不通过 / 退回</button>
                        </div>
                      </div>
                    )}
                    {data.records?.filter(r => r.action === 'material_check').map(r => (
                      <div key={r.id} style={recordItem}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 500 }}>{r.operator_name || r.operator}</span>
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>{ROLE_MAP[r.operator_role] || r.operator_role}</span>
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{r.remark}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>{formatDate(r.created_at)}</div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'inspection' && (
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                      <span style={{ fontSize: 13 }}>巡检确认状态：</span>
                      <StatusBadge status={data.inspection_confirmed ? 'inspection_confirmed' : 'pending_accept'} />
                    </div>
                    {user?.role === 'auditor' && data.status === 'material_approved' && !data.inspection_confirmed && (
                      <div style={{ padding: 14, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: 13, marginBottom: 10, color: '#0f172a' }}>执行现场巡检</div>
                        <textarea placeholder="巡检证据 / 现场照片说明（必填）" onInput={(e: any) => setEvidence(e.target.value)} style={textareaStyle} />
                        <div style={{ margin: '8px 0' }} />
                        <textarea placeholder="不通过时填写问题描述" onInput={(e: any) => setReason(e.target.value)} style={textareaStyle} />
                        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                          <button onClick={() => doInspection(true)} style={btnBlue}>巡检确认通过</button>
                          <button onClick={() => doInspection(false)} style={btnRed}>记录问题</button>
                        </div>
                      </div>
                    )}
                    {data.records?.filter(r => r.action === 'inspection').map(r => (
                      <div key={r.id} style={recordItem}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 500 }}>{r.operator_name || r.operator}</span>
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>{ROLE_MAP[r.operator_role] || r.operator_role}</span>
                          {r.evidence_provided ? <span style={tagGreen}>证据已上传</span> : null}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{r.remark}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>{formatDate(r.created_at)}</div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'records' && (
                  <div>
                    {(data.records || []).length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>暂无处理记录</div>
                    ) : (
                      (data.records || []).map(r => (
                        <div key={r.id} style={recordItem}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{actionLabel(r.action)}</span>
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>V{r.version}</span>
                            {r.from_status && r.to_status && (
                              <span style={{ fontSize: 11, color: '#64748b' }}>
                                {STATUS_MAP[r.from_status]} → {STATUS_MAP[r.to_status]}
                              </span>
                            )}
                            {r.evidence_required ? <span style={tagBlue}>需证据</span> : null}
                            {r.evidence_provided ? <span style={tagGreen}>证据已提供</span> : null}
                          </div>
                          <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                            <span style={{ color: '#3b82f6' }}>{r.operator_name || r.operator}</span>
                            <span style={{ color: '#94a3b8' }}> · {ROLE_MAP[r.operator_role] || r.operator_role}</span>
                          </div>
                          {r.remark && <div style={{ fontSize: 12, color: '#64748b', marginTop: 6, padding: '8px 10px', background: '#f8fafc', borderRadius: 4 }}>{r.remark}</div>}
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>{formatDate(r.created_at)}</div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'audit' && (
                  <div>
                    <div style={{ marginBottom: 14, display: 'flex', gap: 10 }}>
                      <textarea placeholder="添加审计备注..." value={auditNote} onInput={(e: any) => setAuditNote(e.target.value)} style={{ ...textareaStyle, margin: 0, flex: 1 }} />
                      <button onClick={addAuditNote} style={btnBlue}>添加</button>
                    </div>
                    {(data.auditNotes || []).length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>暂无审计备注</div>
                    ) : (
                      (data.auditNotes || []).map(n => (
                        <div key={n.id} style={recordItem}>
                          <div style={{ fontSize: 13, color: '#0f172a' }}>{n.note}</div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                            {n.operator_name || n.operator} · {formatDate(n.created_at)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {activeTab === 'exceptions' && (
                  <div>
                    {(data.exceptions || []).length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>无异常记录</div>
                    ) : (
                      (data.exceptions || []).map(e => (
                        <div key={e.id} style={{
                          ...recordItem,
                          borderLeft: `3px solid ${e.resolved ? '#10b981' : '#ef4444'}`
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: e.resolved ? '#059669' : '#dc2626' }}>
                              {exceptionLabel(e.exception_type)}
                            </span>
                            {e.resolved ? <span style={tagGreen}>已解决</span> : <span style={tagRed}>未解决</span>}
                          </div>
                          <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>{e.reason}</div>
                          {e.responsible_person && (
                            <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 4 }}>
                              📌 责任人：{e.responsible_person}
                            </div>
                          )}
                          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                            创建：{formatDate(e.created_at)}
                            {e.resolved_at ? ` · 解决：${formatDate(e.resolved_at)}` : ''}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </Card>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Card style={{ padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 14, color: '#0f172a' }}>⚡ 快捷操作</div>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                当前角色：<span style={{ color: '#3b82f6', fontWeight: 500 }}>{user?.roleName}</span>
              </div>

              {canActions.length === 0 ? (
                <div style={{ padding: 14, background: '#f8fafc', borderRadius: 6, color: '#94a3b8', fontSize: 12, textAlign: 'center' }}>
                  当前角色在该状态下暂无可执行操作
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {canActions.includes('accept') && (
                    <button onClick={() => doTransition('accepted')} style={actionBtn}>📥 接单</button>
                  )}
                  {canActions.includes('material_approved') && (
                    <button onClick={() => doTransition('material_approved')} style={actionBtn}>📑 资料审核通过</button>
                  )}
                  {canActions.includes('inspection_confirmed') && (
                    <button onClick={() => {
                      const evd = prompt('请输入巡检证据说明：');
                      if (evd) { setEvidence(evd); doTransition('inspection_confirmed', { evidence: evd }); }
                    }} style={actionBtn}>🔍 巡检确认</button>
                  )}
                  {canActions.includes('reviewing') && (
                    <button onClick={() => doTransition('reviewing')} style={actionBtn}>⏫ 提交复核</button>
                  )}
                  {canActions.includes('passed') && (
                    <button onClick={() => doTransition('passed')} style={{ ...actionBtn, background: 'linear-gradient(135deg,#10b981,#059669)' }}>✅ 复核通过 / 验收归档</button>
                  )}
                  {canActions.includes('return') && (
                    <button onClick={() => {
                      const r = prompt('请填写退回原因：');
                      if (r) { setReason(r); doReturn(); }
                    }} style={{ ...actionBtn, background: 'linear-gradient(135deg,#ef4444,#dc2626)' }}>↩️ 退回补正</button>
                  )}
                  {canActions.includes('resubmit') && (
                    <button onClick={() => {
                      const r = prompt('请输入补正说明：');
                      if (r !== null) { setRemark(r); doResubmit(); }
                    }} style={{ ...actionBtn, background: 'linear-gradient(135deg,#8b5cf6,#7c3aed)' }}>📤 重新提交</button>
                  )}
                </div>
              )}

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #f1f5f9' }}>
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>处理备注（流转时附带）</div>
                <textarea placeholder="可填写处理说明..." onInput={(e: any) => setRemark(e.target.value)} style={{ ...textareaStyle, minHeight: 60, margin: 0 }} />
              </div>
            </Card>

            <Card style={{ padding: 18 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: '#0f172a' }}>🔔 到期预警</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <WarningBadge level={data.warning_level} />
                <span style={{ fontSize: 13, color: '#475569' }}>截止：{formatDate(data.deadline)}</span>
              </div>
              {data.exceptions && data.exceptions.filter(x => !x.resolved).length > 0 && (
                <div style={{ marginTop: 10 }}>
                  {data.exceptions.filter(x => !x.resolved).map(e => (
                    <div key={e.id} style={{
                      padding: 10, background: '#fef2f2', borderRadius: 6,
                      marginBottom: 6, border: '1px solid #fecaca'
                    }}>
                      <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 500 }}>{exceptionLabel(e.exception_type)}</div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>{e.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </Layout>
  );
}

function getAvailableActions(user: any, data: Approval): string[] {
  if (!user) return [];
  const actions: string[] = [];
  const s = data.status;
  const r = user.role;
  if (r === 'auditor') {
    if (s === 'pending_accept') actions.push('accept');
    if ((s === 'accepted' || s === 'material_approved') && data.materials_checked) actions.push('material_approved');
    if (s === 'material_approved' && data.materials_checked) actions.push('inspection_confirmed');
    if (s === 'inspection_confirmed') actions.push('reviewing');
    if (['accepted', 'material_approved', 'inspection_confirmed'].includes(s)) actions.push('return');
  }
  if (r === 'reviewer') {
    if (s === 'reviewing') actions.push('passed');
    if (s === 'reviewing') actions.push('return');
  }
  if (r === 'registrar') {
    if (s === 'returned') actions.push('resubmit');
  }
  return actions;
}

function actionLabel(a: string): string {
  const map: Record<string, string> = {
    create: '📝 创建审批单',
    accept: '📥 接单',
    transition: '🔄 状态流转',
    material_check: '📑 资料审核',
    inspection: '🔍 巡检确认',
    'return': '↩️ 退回补正',
    resubmit: '📤 重新提交',
    batch_transition: '⚡ 批量处理',
  };
  return map[a] || a;
}

function exceptionLabel(t: string): string {
  const map: Record<string, string> = {
    material_missing: '📎 材料缺失',
    timeout: '⏰ 节点超时',
    inspection_failed: '🔍 巡检不通过',
    returned_correction: '↩️ 退回补正',
    status_conflict: '⚠️ 状态冲突',
  };
  return map[t] || t;
}

const recordItem = { padding: '12px 0', borderBottom: '1px solid #f1f5f9' };
const btnBlue = { padding: '8px 16px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 500 };
const btnRed = { padding: '8px 16px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 500 };
const actionBtn = { padding: '10px 14px', border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500, color: '#fff', background: 'linear-gradient(135deg,#3b82f6,#2563eb)', textAlign: 'left' };
const textareaStyle = { width: '100%', padding: 10, borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13, minHeight: 60, boxSizing: 'border-box' as const, marginBottom: 8 };
const tagGreen = { fontSize: 11, padding: '2px 8px', borderRadius: 4, background: '#d1fae5', color: '#059669' };
const tagRed = { fontSize: 11, padding: '2px 8px', borderRadius: 4, background: '#fee2e2', color: '#dc2626' };
const tagBlue = { fontSize: 11, padding: '2px 8px', borderRadius: 4, background: '#dbeafe', color: '#2563eb' };
