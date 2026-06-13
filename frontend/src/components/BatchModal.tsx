import React, { useMemo, useState } from 'react';
import { STATUS_MAP, ROLE_MAP, type RecordListItem } from '../types';
import { statusColor } from '../types';

export default function BatchModal({ selectedIds, records, curRole, onClose, onRun }: any) {
  const selRecs = records.filter((r: RecordListItem) => selectedIds.has(r.record.id));
  const [action, setAction] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const actionsByRole: Record<string, any[]> = {
    REGISTRAR: [
      { k: 'SUBMIT', label: '批量提交审核', color: '#2563eb', allow: ['DRAFT', 'RETURNED'] },
    ],
    SUPERVISOR: [
      { k: 'REVIEW_PASS', label: '批量审核通过', color: '#10b981', allow: ['PENDING_REVIEW', 'RESUBMITTED'] },
      { k: 'REVIEW_RETURN', label: '批量审核退回', color: '#dc2626', allow: ['PENDING_REVIEW', 'RESUBMITTED'] },
    ],
    REVIEWER: [
      { k: 'APPROVE_PASS', label: '批量复核通过并归档', color: '#10b981', allow: ['PENDING_APPROVAL'] },
      { k: 'APPROVE_RETURN', label: '批量复核退回', color: '#dc2626', allow: ['PENDING_APPROVAL'] },
    ],
  };

  const availActions = useMemo(() => {
    return (actionsByRole[curRole] || []).map((a: any) => {
      const applicable = selRecs.filter((r: RecordListItem) =>
        r.can_act && a.allow.includes(r.record.status)
      );
      return { ...a, applicableCount: applicable.length, applicableIds: applicable.map((r: RecordListItem) => r.record.id) };
    });
  }, [curRole, selRecs]);

  const selectedAction = availActions.find((a: any) => a.k === action);

  const run = async () => {
    if (!selectedAction) return;
    if (selectedAction.k.endsWith('RETURN') && !comment.trim()) {
      alert('批量退回必须填写原因');
      return;
    }
    if (selectedAction.applicableCount === 0) {
      alert('所选记录中无符合条件的记录');
      return;
    }
    setSubmitting(true);
    try {
      await onRun(action, comment || undefined);
    } finally { setSubmitting(false); }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: 'min(780px, 94vw)', background: '#fff', borderRadius: 12,
        boxShadow: '0 20px 60px rgba(0,0,0,.25)',
        display: 'flex', flexDirection: 'column', maxHeight: '90vh', overflow: 'hidden',
      }}>
        <div style={{
          padding: '16px 22px', borderBottom: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: 'linear-gradient(135deg,#fffbeb,#fef3c7)',
        }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#92400e' }}>⚡ 批量处理</div>
          <button onClick={onClose} style={{
            border: 'none', background: 'none', fontSize: 20, cursor: 'pointer', color: '#6b7280',
          }}>✕</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, color: '#374151', marginBottom: 8, fontWeight: 500 }}>
              选择批量动作（仅对符合状态条件的记录执行）：
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {availActions.map((a: any) => (
                <div key={a.k} onClick={() => setAction(a.k)} style={{
                  padding: 12, borderRadius: 8, cursor: 'pointer',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  transition: 'all .15s',
                  ...(action === a.k
                    ? { background: a.color, color: '#fff', boxShadow: `0 4px 14px ${a.color}44` }
                    : { background: '#fafafa', border: `1.5px solid ${a.color}55`, color: a.color }),
                }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{a.label}</div>
                    <div style={{ fontSize: 11, marginTop: 2, opacity: 0.8 }}>
                      适用状态：{a.allow.map((s: string) => STATUS_MAP[s]).join(' / ')}
                    </div>
                  </div>
                  <div style={{
                    fontSize: 18, fontWeight: 800,
                    padding: '4px 10px', borderRadius: 6,
                    background: action === a.k ? '#ffffff22' : a.color + '18',
                  }}>
                    {a.applicableCount}/{selRecs.length}
                  </div>
                </div>
              ))}
              {availActions.length === 0 && (
                <div style={{ color: '#94a3b8', padding: 20, textAlign: 'center', fontSize: 13 }}>
                  当前角色 {ROLE_MAP[curRole] || curRole} 无批量操作
                </div>
              )}
            </div>
          </div>

          {selectedAction && (
            <>
              {selectedAction.k.endsWith('RETURN') && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 13, color: '#374151', marginBottom: 6, fontWeight: 500 }}>
                    退回补正原因 <span style={{ color: '#dc2626' }}>*</span>
                  </div>
                  <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)}
                    placeholder="请输入退回原因，将写入每条记录的审计备注"
                    style={{
                      width: '100%', boxSizing: 'border-box' as const,
                      padding: 10, borderRadius: 6, border: '1px solid #d1d5db',
                      fontSize: 13, outline: 'none', resize: 'vertical' as const,
                      fontFamily: 'inherit',
                    }} />
                </div>
              )}
              <div style={{
                padding: 12, background: '#f9fafb', borderRadius: 8,
                border: '1px solid #e5e7eb', maxHeight: 260, overflowY: 'auto',
              }}>
                <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8, fontWeight: 500 }}>
                  记录列表（共 {selRecs.length} 条）
                </div>
                {selRecs.map((r: RecordListItem) => {
                  const statusOk = selectedAction.allow.includes(r.record.status);
                  const ok = r.can_act && statusOk;
                  const reason = !r.can_act
                    ? (r.denied_reason || '不可办理')
                    : (!statusOk ? '状态不符' : '');
                  return (
                    <div key={r.record.id} style={{
                      display: 'flex', justifyContent: 'space-between',
                      padding: '6px 8px', fontSize: 12,
                      borderBottom: '1px solid #f1f5f9',
                      opacity: ok ? 1 : 0.55,
                    }}>
                      <div>
                        <span style={{ color: '#111827', fontWeight: 500 }}>{r.record.patient_name}</span>
                        <span style={{ color: '#94a3b8', marginLeft: 8 }}>{r.record.id}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{
                          fontSize: 10, padding: '1px 6px', borderRadius: 3,
                          background: statusColor(r.record.status), color: '#fff',
                        }}>{STATUS_MAP[r.record.status]}</span>
                        <span style={{
                          fontSize: 11, fontWeight: 600,
                          color: ok ? '#059669' : '#b91c1c',
                        }}>
                          {ok ? '✓ 可执行' : `✕ ${reason}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
        <div style={{
          padding: '14px 22px', borderTop: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'flex-end', gap: 10, background: '#f9fafb',
        }}>
          <button onClick={onClose} style={{
            padding: '8px 16px', borderRadius: 6, border: '1px solid #d1d5db',
            background: '#fff', color: '#374151', cursor: 'pointer', fontSize: 13,
          }}>取消</button>
          <button onClick={run} disabled={!selectedAction || submitting}
            style={{
              padding: '8px 20px', borderRadius: 6, border: 'none',
              background: selectedAction?.color || '#9ca3af',
              color: '#fff', cursor: (!selectedAction || submitting) ? 'not-allowed' : 'pointer',
              fontSize: 13, fontWeight: 600,
              opacity: (!selectedAction || submitting) ? 0.6 : 1,
            }}>
            {submitting ? '执行中...' : `确认执行 (${selectedAction?.applicableCount ?? 0})`}
          </button>
        </div>
      </div>
    </div>
  );
}
