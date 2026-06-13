import React, { useState } from 'react';
import { STATUS_MAP, ROLE_MAP, ATTCH_CAT, statusColor, warnColor, fmtDate, type RecordDetail, type EvidenceSummary } from '../types';
import { panelStyle, secTitle } from './Layout';

const ACTION_LABEL: Record<string, string> = {
  CREATE: '新建登记',
  SUBMIT: '提交审核',
  REVIEW_PASS: '审核通过',
  REVIEW_RETURN: '审核退回补正',
  RESUBMIT: '重新提交',
  APPROVE_PASS: '复核通过',
  APPROVE_RETURN: '复核退回补正',
  ARCHIVE: '归档',
  MARK_OVERDUE: '标记逾期',
  OVERDUE_PUSH: '逾期推进',
  BATCH_OVERDUE_PUSH: '批量逾期推进',
};

export default function DetailModal({ detail, onClose, curRole, curUser, onAction }: any) {
  const [action, setAction] = useState<string>('');
  const [comment, setComment] = useState<string>('');
  const [newAtts, setNewAtts] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const r = detail.record;
  const ev: EvidenceSummary | null = detail.evidence_summary || detail.evidence || null;
  const perm = detail.permission || { can_view: true, can_act: false, denied_reason: null, allowed_actions: [] };
  const can_view = !!perm.can_view;

  const atts: any[] = detail.attachments ?? [];
  const procs: any[] = detail.process_records ?? [];
  const notes: any[] = detail.audit_notes ?? [];
  const excs: any[] = detail.exceptions ?? [];

  const actionConfigs: Record<string, { label: string; color: string; need_comment?: boolean }> = {
    SUBMIT: { label: '提交审核', color: '#2563eb' },
    RESUBMIT: { label: '重新提交（补正后）', color: '#7c3aed' },
    REVIEW_PASS: { label: '审核通过 → 待复核', color: '#10b981' },
    REVIEW_RETURN: { label: '审核退回补正', color: '#dc2626', need_comment: true },
    APPROVE_PASS: { label: '复核通过 → 归档', color: '#10b981' },
    APPROVE_RETURN: { label: '复核退回补正', color: '#dc2626', need_comment: true },
    ARCHIVE: { label: '归档', color: '#059669' },
  };

  const allowed_actions = can_view ? (perm.allowed_actions || []) : [];
  const available = allowed_actions.map((k: string) => ({
    k,
    ...actionConfigs[k],
  })).filter(Boolean);

  const addAtt = () => {
    if (!can_view) return;
    setNewAtts([...newAtts, { category: 'APPOINTMENT', file_name: '', file_url: `/uploads/${r.id}/att-${Date.now()}` }]);
  };
  const remAtt = (i: number) => {
    const n = [...newAtts]; n.splice(i, 1); setNewAtts(n);
  };
  const updAtt = (i: number, k: string, v: string) => {
    const n = [...newAtts]; (n[i] as any)[k] = v; setNewAtts(n);
  };

  const run = async () => {
    if (!action || !can_view) return;
    const cfg = actionConfigs[action] || {};
    if (cfg.need_comment && !comment.trim()) {
      alert('退回操作必须填写补正原因');
      return;
    }
    setSubmitting(true);
    try {
      await onAction(r.id, action, comment || undefined, newAtts.length ? newAtts : undefined);
    } finally { setSubmitting(false); }
  };

  const evRow = (key: 'appointment' | 'course' | 'prescription' | 'followup_effect', cat: string, label: string) => {
    if (!ev) return null;
    const item = ev[key];
    if (!item) return null;
    return (
      <EvidenceRow
        ok={item.ok}
        cat={cat}
        note={item.note}
        label={label}
        uploadedAt={item.uploaded_at}
        expireDate={item.expire_date}
        daysRemaining={item.days_remaining}
        daysSince={item.days_since_upload}
      />
    );
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: 'min(1220px, 96vw)', maxHeight: '93vh',
        background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.25)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        <div style={{
          padding: '18px 24px', borderBottom: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: 'linear-gradient(135deg,#f8fafc,#f1f5f9)',
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#111827' }}>复诊记录详情 · 办理处理</div>
              <span style={{ padding: '3px 10px', borderRadius: 4, fontSize: 12, color: '#fff', background: statusColor(r.status) }}>
                {STATUS_MAP[r.status] || r.status}
              </span>
              {can_view && <span style={{
                padding: '3px 8px', borderRadius: 4, fontSize: 11,
                background: '#eef2ff', color: '#4f46e5', fontWeight: 600,
              }}>版本 v{r.version}</span>}
            </div>
            <div style={{ fontSize: 13, color: '#6b7280', marginTop: 6 }}>
              {r.id} · <b style={{ color: '#111827' }}>{r.patient_name}</b>
              {r.patient_id_card ? ` · ${r.patient_id_card}` : ''}
              {can_view && r.contact_phone ? ` · ${r.contact_phone}` : ''}
              {can_view && r.clinic_area ? ` · 📍 ${r.clinic_area}` : ''}
            </div>
          </div>
          <button onClick={onClose} style={{
            border: 'none', background: 'none', fontSize: 22, cursor: 'pointer',
            color: '#94a3b8', padding: '4px 8px',
          }}>✕</button>
        </div>

        {!can_view && (
          <div style={{
            padding: 36, display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', gap: 16, flex: 1,
          }}>
            <div style={{ fontSize: 56 }}>🚫</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#991b1b' }}>无权查看该复诊记录详情</div>
            <div style={{
              padding: 14, borderRadius: 8, background: '#fef2f2',
              border: '1px solid #fca5a5', color: '#991b1b',
              fontSize: 13, fontWeight: 500, maxWidth: 500, textAlign: 'center',
            }}>
              {perm.denied_reason || '当前角色无权限查看该记录'}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>
              当前角色：<b>{ROLE_MAP[curRole] || curRole}</b>，处理人：<b>{curUser?.name || '-'}</b>
              <br />如需查看该记录详情，请联系对应处理人或上级管理员。
            </div>
          </div>
        )}

        {can_view && (
        <div style={{
          flex: 1, overflowY: 'auto', padding: 20,
          display: 'grid', gridTemplateColumns: '1fr 340px', gap: 16,
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={panelStyle}>
              <div style={secTitle}>📋 基本信息</div>
              <div style={{ padding: '0 20px 20px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px 28px', fontSize: 13 }}>
                  <InfoItem k="患者姓名" v={r.patient_name} />
                  <InfoItem k="下次复诊日" v={r.next_follow_up_date} highlight />
                  <InfoItem k="身份证" v={r.patient_id_card || '-'} />
                  <InfoItem k="联系电话" v={r.contact_phone || '-'} />
                  <InfoItem k="初诊诊断" v={r.initial_diagnosis} />
                  <InfoItem k="复诊方案" v={r.follow_up_plan} />
                  <InfoItem k="建档人" v={r.created_by} />
                  <InfoItem k="建档时间" v={fmtDate(r.created_at)} />
                  <InfoItem k="当前负责角色" v={r.current_responsible_role ? ROLE_MAP[r.current_responsible_role] : '—'} />
                  <InfoItem k="当前处理人" v={r.current_handler || '—'} />
                  <InfoItem k="退回次数" v={`${r.return_count} 次`} bad={r.return_count > 0} />
                  <InfoItem k="重新提交" v={`${r.resubmit_count} 次`} warn={r.resubmit_count > 0} />
                  <InfoItem k="审核截止" v={r.review_deadline || '—'} />
                  <InfoItem k="复核截止" v={r.approval_deadline || '—'} />
                </div>
              </div>
            </div>

            <div style={panelStyle}>
              <div style={secTitle}>🔄 处理流程 · 处理顺序（step_order）</div>
              <div style={{ padding: '8px 24px 20px' }}>
                {procs.length === 0 && <div style={{ color: '#cbd5e1' }}>暂无流程记录</div>}
                {procs.map((p: any, idx: number) => (
                  <TimelineItem key={p.id} p={p} last={idx === procs.length - 1} />
                ))}
              </div>
            </div>

            <div style={panelStyle}>
              <div style={secTitle}>📝 补正动作 · 异常原因（审计备注 · 异常日志）</div>
              <div style={{ padding: '0 20px 20px' }}>
                {notes.length === 0 && excs.length === 0 && (
                  <div style={{ color: '#94a3b8', padding: 16, textAlign: 'center' }}>无补正或异常记录</div>
                )}
                {notes.map((n: any) => (
                  <div key={n.id} style={{
                    padding: 12, borderLeft: '3px solid #f59e0b',
                    margin: '10px 0', background: '#fffbeb', borderRadius: 6, fontSize: 13,
                  }}>
                    <div style={{ color: '#92400e', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>📝 {n.note_type}</span>
                      <span style={{ fontWeight: 400, fontSize: 11, color: '#a16207' }}>{fmtDate(n.created_at)} · {n.operator_id}</span>
                    </div>
                    <div style={{ color: '#78350f', marginTop: 4 }}>{n.content}</div>
                  </div>
                ))}
                {excs.map((e: any) => (
                  <div key={e.id} style={{
                    padding: 12, borderLeft: '3px solid #dc2626',
                    margin: '10px 0', background: '#fef2f2', borderRadius: 6, fontSize: 12,
                  }}>
                    <div style={{ color: '#991b1b', fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                      <span>⚠️ {e.error_code} · 尝试：{ACTION_LABEL[e.attempted_action] || e.attempted_action}</span>
                      <span style={{ fontWeight: 400, fontSize: 11, color: '#b91c1c' }}>{fmtDate(e.created_at)}</span>
                    </div>
                    <div style={{ color: '#7f1d1d', marginTop: 4, fontSize: 13 }}>{e.error_message}</div>
                    <div style={{ fontSize: 11, color: '#991b1b', marginTop: 4 }}>
                      操作人：{e.operator_id}（{ROLE_MAP[e.operator_role]}）
                      {e.batch_id && <span> · 批次 {String(e.batch_id).slice(0, 8)}…</span>}
                    </div>
                    <div style={{ fontSize: 10, color: '#b91c1c', marginTop: 3, fontStyle: 'italic' }}>
                      * 异常日志仅作为证据留存，真实处理结果以「处理流程」为准
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={panelStyle}>
              <div style={secTitle}>📎 附件 / 证据材料</div>
              <div style={{
                padding: '0 20px 20px', display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10,
              }}>
                {atts.length === 0 && <div style={{ color: '#cbd5e1', gridColumn: '1 / -1' }}>暂无附件</div>}
                {atts.map((a: any) => (
                  <div key={a.id} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: 10, borderRadius: 6, border: '1px solid #e5e7eb', background: '#fafafa',
                  }}>
                    <div style={{
                      width: 38, height: 38, borderRadius: 6,
                      background: '#2563eb18', color: '#2563eb',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 700, fontSize: 16,
                    }}>📄</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, color: '#111827', fontSize: 13,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        title={a.file_name}
                      >{a.file_name}</div>
                      <div style={{ color: '#6b7280', fontSize: 11, marginTop: 2, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{
                          background: '#eef2ff', color: '#4f46e5', padding: '1px 6px',
                          borderRadius: 3,
                        }}>{ATTCH_CAT[a.category] || a.category}</span>
                        <span>{a.uploaded_by}</span>
                        {a.expire_date && (
                          <span style={{
                            color: '#f59e0b', fontWeight: 500,
                          }}>有效期至 {a.expire_date}</span>
                        )}
                      </div>
                      <div style={{ color: '#94a3b8', fontSize: 10, marginTop: 2 }}>{fmtDate(a.uploaded_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, position: 'sticky', top: 0 }}>
            <div style={panelStyle}>
              <div style={secTitle}>🔍 证据摘要（接口校验项）</div>
              <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {evRow('appointment', 'APPOINTMENT', '复诊预约材料')}
                {evRow('course', 'COURSE', '疗程记录')}
                {evRow('prescription', 'PRESCRIPTION', '处方笺（药房确认）')}
                {evRow('followup_effect', 'FOLLOWUP_EFFECT', '效果回访证据')}
              </div>
            </div>

            <div style={panelStyle}>
              <div style={secTitle}>⚡ 当前办理操作（按角色权限）</div>
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {available.length === 0 && (
                  <div style={{
                    color: '#94a3b8', fontSize: 13, textAlign: 'center', padding: 16,
                    border: '1px dashed #e5e7eb', borderRadius: 6,
                  }}>
                    当前角色<br />
                    <b style={{ color: '#374151', fontSize: 14 }}>{ROLE_MAP[curRole] || curRole}</b><br />
                    <span style={{ fontSize: 11 }}>在此状态下无可用操作</span>
                  </div>
                )}
                {available.map((a) => (
                  <button key={a.k} onClick={() => setAction(a.k)}
                    style={{
                      padding: '11px 14px', borderRadius: 6, cursor: 'pointer', fontSize: 13,
                      fontWeight: 600, transition: 'all .2s',
                      ...(action === a.k
                        ? { background: a.color, color: '#fff', border: 'none', boxShadow: `0 4px 14px ${a.color}55` }
                        : { background: '#fff', color: a.color, border: `1.5px solid ${a.color}55` }),
                    }}>
                    {a.label}
                  </button>
                ))}
                {action && (
                  <div style={{
                    marginTop: 4, padding: 14, border: '1.5px dashed #d1d5db',
                    borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 10,
                    background: '#f9fafb',
                  }}>
                    <div style={{
                      fontSize: 12, color: '#374151', lineHeight: 1.7,
                      padding: 10, borderRadius: 6, background: '#fff',
                      border: '1px solid #e5e7eb',
                    }}>
                      <div>操作：<b style={{ color: '#111827' }}>{ACTION_LABEL[action] || action}</b></div>
                      <div>操作人：<b>{curUser?.name || '-'} </b>（{ROLE_MAP[curRole]}）</div>
                      <div>版本校验：<b>v{r.version}</b>（若与服务端不一致将被拦截）</div>
                      <div>记录当前：<b style={{ color: statusColor(r.status) }}>{STATUS_MAP[r.status]}</b></div>
                    </div>
                    {(action === 'REVIEW_RETURN' || action === 'APPROVE_RETURN') && (
                      <textarea
                        placeholder="请填写退回 / 补正原因（必填）"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        rows={3}
                        style={{
                          border: '1px solid #d1d5db', borderRadius: 6,
                          padding: 10, fontSize: 13, outline: 'none', resize: 'vertical',
                          fontFamily: 'inherit',
                        }}
                      />
                    )}
                    <div>
                      <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 6 }}>
                        补充附件证据（可选）：
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {newAtts.map((a: any, i: number) => (
                          <div key={i} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                            <select
                              value={a.category}
                              onChange={(e) => updAtt(i, 'category', e.target.value)}
                              style={{
                                padding: '5px 6px', fontSize: 12,
                                border: '1px solid #d1d5db', borderRadius: 4,
                              }}
                            >
                              <option value="APPOINTMENT">复诊预约</option>
                              <option value="COURSE">疗程记录</option>
                              <option value="FOLLOWUP_EFFECT">效果回访</option>
                              <option value="PRESCRIPTION">处方笺</option>
                              <option value="MEDICAL">病历摘要</option>
                            </select>
                            <input
                              placeholder="文件名"
                              value={a.file_name}
                              onChange={(e) => updAtt(i, 'file_name', e.target.value)}
                              style={{
                                flex: 1, padding: '5px 8px', fontSize: 12,
                                border: '1px solid #d1d5db', borderRadius: 4, outline: 'none',
                              }}
                            />
                            <button
                              onClick={() => remAtt(i)}
                              style={{
                                border: 'none', background: 'none', cursor: 'pointer',
                                color: '#dc2626', fontSize: 18, padding: '0 4px',
                              }}
                            >×</button>
                          </div>
                        ))}
                        <button
                          onClick={addAtt}
                          style={{
                            border: '1px dashed #cbd5e1', background: '#fff',
                            color: '#6b7280', padding: '6px 10px', borderRadius: 4,
                            fontSize: 12, cursor: 'pointer', width: 'fit-content',
                          }}
                        >+ 添加附件</button>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button
                        onClick={() => { setAction(''); setComment(''); setNewAtts([]); }}
                        style={{
                          flex: 1, padding: '9px 12px', borderRadius: 6, border: '1px solid #d1d5db',
                          background: '#fff', color: '#374151', cursor: 'pointer',
                          fontSize: 13, fontWeight: 500,
                        }}
                      >取消</button>
                      <button
                        onClick={run}
                        disabled={submitting}
                        style={{
                          flex: 2, padding: '9px 12px', borderRadius: 6, border: 'none',
                          background: '#111827', color: '#fff', cursor: submitting ? 'progress' : 'pointer',
                          fontSize: 13, fontWeight: 600,
                          opacity: submitting ? 0.7 : 1,
                        }}
                      >{submitting ? '执行中...' : '确认提交办理'}</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}

function InfoItem({ k, v, highlight, bad, warn }: any) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px dashed #f1f5f9' }}>
      <div style={{ color: '#6b7280', fontSize: 12 }}>{k}</div>
      <div style={{
        fontWeight: highlight ? 700 : 500,
        color: bad ? '#dc2626' : warn ? '#f59e0b' : highlight ? '#2563eb' : '#111827',
        textAlign: 'right', maxWidth: '60%', wordBreak: 'break-all',
      }}>{v}</div>
    </div>
  );
}

function TimelineItem({ p, last }: any) {
  return (
    <div style={{ display: 'flex', gap: 12, paddingBottom: last ? 0 : 12, position: 'relative' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{
          width: 30, height: 30, borderRadius: '50%',
          background: '#2563eb', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 12, fontWeight: 700, flexShrink: 0,
          zIndex: 1,
        }}>{p.step_order}</div>
        {!last && <div style={{ width: 2, flex: 1, background: '#e5e7eb', margin: '2px 0' }} />}
      </div>
      <div style={{ flex: 1, paddingBottom: last ? 0 : 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{
            fontWeight: 600, color: '#111827', fontSize: 13,
            padding: '2px 10px', borderRadius: 4, background: '#eef2ff', color: '#4f46e5',
          }}>{ACTION_LABEL[p.action] || p.action}</div>
          {p.from_status && (
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              {STATUS_MAP[p.from_status] || p.from_status}
              <span style={{ margin: '0 4px' }}>→</span>
              <span style={{
                padding: '1px 6px', borderRadius: 3,
                background: statusColor(p.to_status), color: '#fff',
              }}>{STATUS_MAP[p.to_status] || p.to_status}</span>
            </span>
          )}
        </div>
        <div style={{
          color: '#374151', fontSize: 12, marginTop: 6,
          display: 'flex', flexWrap: 'wrap', gap: 12,
        }}>
          <span>👤 {p.operator_name}（{ROLE_MAP[p.operator_role]}）</span>
          <span>🆔 {p.operator_id}</span>
          <span style={{ color: '#94a3b8' }}>🕐 {fmtDate(p.created_at)}</span>
        </div>
        {p.comment && (
          <div style={{
            marginTop: 6, padding: 8, borderRadius: 6,
            background: '#f9fafb', border: '1px solid #e5e7eb',
            fontSize: 12, color: '#374151',
          }}>💬 {p.comment}</div>
        )}
      </div>
    </div>
  );
}

function EvidenceRow({ ok, cat, note, label, uploadedAt, expireDate, daysRemaining, daysSince }: any) {
  return (
    <div style={{
      display: 'flex', gap: 10, alignItems: 'flex-start',
      padding: 8, borderRadius: 6, background: ok ? '#ecfdf5' : '#fef2f2',
      border: `1px solid ${ok ? '#a7f3d0' : '#fecaca'}`,
    }}>
      <div style={{
        width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
        background: ok ? '#10b981' : '#dc2626',
        color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 700,
      }}>{ok ? '✓' : '✕'}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: ok ? '#059669' : '#dc2626' }}>
          {label || ATTCH_CAT[cat] || cat}
        </div>
        <div style={{ fontSize: 11, color: '#374151', marginTop: 2 }}>{note}</div>
        {(uploadedAt || expireDate) && (
          <div style={{ fontSize: 10, color: '#6b7280', marginTop: 3, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {uploadedAt && <span>上传：{fmtDate(uploadedAt)}</span>}
            {typeof daysSince === 'number' && <span>已上传 {daysSince} 天</span>}
            {expireDate && <span>有效期至：{expireDate}</span>}
            {typeof daysRemaining === 'number' && (
              <span style={{
                color: daysRemaining < 0 ? '#dc2626' : daysRemaining <= 3 ? '#f59e0b' : '#6b7280',
                fontWeight: 500,
              }}>
                {daysRemaining < 0 ? `已过期 ${-daysRemaining} 天` : `剩余 ${daysRemaining} 天`}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
