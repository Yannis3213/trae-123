import React, { useState } from 'react';
import { STATUS_MAP, ROLE_MAP, type RecordListItem } from '../types';
import { statusColor, warnColor } from '../types';

export default function OverduePushModal({ records, onClose, onRun, curRole }: any) {
  const odue = records.filter((r: RecordListItem) => r.record.status === 'OVERDUE');
  const canActList = odue.filter((r: RecordListItem) => r.can_act);
  const [submitting, setSubmitting] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const run = async () => {
    if (confirmText.trim() !== '确认批量逾期推进') {
      alert('请输入确认文本：确认批量逾期推进');
      return;
    }
    if (canActList.length === 0) {
      alert('没有可办理的逾期记录');
      return;
    }
    setSubmitting(true);
    try { await onRun(); } finally { setSubmitting(false); }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: 'min(720px, 94vw)', background: '#fff', borderRadius: 12,
        boxShadow: '0 20px 60px rgba(0,0,0,.3)', overflow: 'hidden',
        display: 'flex', flexDirection: 'column', maxHeight: '90vh',
      }}>
        <div style={{
          padding: '16px 22px', borderBottom: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: 'linear-gradient(135deg,#fef2f2,#fee2e2)',
        }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: '#991b1b' }}>
            🚨 批量逾期推进（当前角色：{ROLE_MAP[curRole] || curRole}）
          </div>
          <button onClick={onClose} style={{
            border: 'none', background: 'none', fontSize: 20, cursor: 'pointer', color: '#6b7280',
          }}>✕</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
          <div style={{
            padding: 14, borderRadius: 8, background: '#fef2f2',
            border: '1.5px solid #fecaca', color: '#7f1d1d', fontSize: 13,
            marginBottom: 14, lineHeight: 1.7,
          }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>⚠️ 拦截规则说明：</div>
            <ul style={{ margin: '4px 0 4px 20px', padding: 0 }}>
              <li>批量逾期推进必须由 <b>中医馆复核负责人（院区主任）</b> 执行</li>
              <li>只有 <b>已逾期（OVERDUE）</b> 状态的记录可参与</li>
              <li>记录处于「待审核」逾期 → 推进到「待复核」（院区主任负责）</li>
              <li>记录处于「待复核」逾期 → <span style={{ color: '#dc2626' }}>跨角色拦截（不可由其他角色代推进）</span>，必须主任亲自办理</li>
              <li>每条结果将逐条写入「成功/失败原因」，异常日志仅作证据</li>
            </ul>
          </div>

          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: '#374151', marginBottom: 8 }}>
              待推进逾期记录（共 {odue.length} 条，可办理 <b style={{ color: '#059669' }}>{canActList.length}</b> 条）
            </div>
            <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
              {odue.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>无逾期记录</div>}
              {odue.map((r: RecordListItem) => (
                <div key={r.record.id} style={{
                  padding: '8px 12px', borderBottom: '1px solid #f1f5f9',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12,
                  opacity: r.can_act ? 1 : 0.55,
                  background: r.can_act ? '#fff' : '#fafafa',
                }}>
                  <div>
                    <span style={{ fontWeight: 600, color: '#111827' }}>{r.record.patient_name}</span>
                    <span style={{ color: '#94a3b8', marginLeft: 8 }}>{r.record.id}</span>
                    <div style={{ color: '#6b7280', marginTop: 2 }}>{r.record.initial_diagnosis}</div>
                    {!r.can_act && r.denied_reason && (
                      <div style={{ color: '#b91c1c', marginTop: 3, fontSize: 11, fontWeight: 500 }}>
                        ✕ {r.denied_reason}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div>
                      <span style={{
                        fontSize: 10, padding: '1px 6px', borderRadius: 3,
                        background: statusColor('OVERDUE'), color: '#fff',
                      }}>已逾期</span>
                      {r.warn && (
                        <span style={{
                          marginLeft: 6, fontSize: 10, padding: '1px 6px', borderRadius: 3,
                          background: warnColor('OVERDUE') + '18', color: warnColor('OVERDUE'),
                        }}>
                          逾期 {Math.abs(r.warn.days_left)} 天
                        </span>
                      )}
                    </div>
                    <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 4 }}>
                      处理人：{r.record.current_handler || '-'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 500, color: '#374151', marginBottom: 6 }}>
              请输入确认文本以执行：<span style={{ color: '#dc2626', fontWeight: 600 }}>确认批量逾期推进</span>
            </div>
            <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)}
              placeholder="请输入确认文本"
              style={{
                width: '100%', boxSizing: 'border-box' as const,
                padding: '8px 12px', fontSize: 13, borderRadius: 6,
                border: '1px solid #d1d5db', outline: 'none',
              }} />
          </div>
        </div>
        <div style={{
          padding: '14px 22px', borderTop: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'flex-end', gap: 10, background: '#f9fafb',
        }}>
          <button onClick={onClose} style={{
            padding: '8px 16px', borderRadius: 6, border: '1px solid #d1d5db',
            background: '#fff', color: '#374151', cursor: 'pointer', fontSize: 13,
          }}>取消</button>
          <button onClick={run}
            disabled={canActList.length === 0 || submitting || confirmText.trim() !== '确认批量逾期推进'}
            style={{
              padding: '8px 20px', borderRadius: 6, border: 'none',
              background: '#dc2626', color: '#fff',
              cursor: (canActList.length === 0 || submitting || confirmText.trim() !== '确认批量逾期推进')
                ? 'not-allowed' : 'pointer',
              fontSize: 13, fontWeight: 600,
              opacity: (canActList.length === 0 || submitting || confirmText.trim() !== '确认批量逾期推进') ? 0.6 : 1,
            }}>
            {submitting ? '执行中...' : `确认推进 ${canActList.length} 条`}
          </button>
        </div>
      </div>
    </div>
  );
}
