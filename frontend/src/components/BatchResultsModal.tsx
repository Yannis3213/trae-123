import React from 'react';
import { STATUS_MAP, type BatchResultItem } from '../types';

export default function BatchResultsModal({ results, onClose }: any) {
  const success = results.filter((r: BatchResultItem) => r.success).length;
  const fail = results.filter((r: BatchResultItem) => !r.success).length;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        width: 'min(780px, 94vw)', background: '#fff', borderRadius: 12,
        boxShadow: '0 20px 60px rgba(0,0,0,.3)', overflow: 'hidden',
        display: 'flex', flexDirection: 'column', maxHeight: '86vh',
      }}>
        <div style={{
          padding: '18px 24px', borderBottom: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: success === results.length ? 'linear-gradient(135deg,#ecfdf5,#d1fae5)' :
            fail === results.length ? 'linear-gradient(135deg,#fef2f2,#fee2e2)' :
            'linear-gradient(135deg,#fffbeb,#fef3c7)',
        }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#111827' }}>
              📋 批量执行结果汇总
            </div>
            <div style={{ marginTop: 8, display: 'flex', gap: 18, fontSize: 13 }}>
              <span style={{ color: '#374151' }}>总数：<b>{results.length}</b></span>
              <span style={{ color: '#059669' }}>成功：<b>{success}</b></span>
              <span style={{ color: '#dc2626' }}>失败：<b>{fail}</b></span>
            </div>
          </div>
          <button onClick={onClose} style={{
            border: 'none', background: '#111827', color: '#fff',
            padding: '8px 18px', borderRadius: 6, fontSize: 13, cursor: 'pointer', fontWeight: 500,
          }}>关闭</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
              <tr style={{ background: '#f9fafb' }}>
                <th style={{
                  padding: '12px', textAlign: 'left', borderBottom: '2px solid #e5e7eb',
                  fontWeight: 600, color: '#374151', whiteSpace: 'nowrap', fontSize: 12,
                }}>记录ID / 患者</th>
                <th style={{
                  padding: '12px', textAlign: 'left', borderBottom: '2px solid #e5e7eb',
                  fontWeight: 600, color: '#374151', width: 90, fontSize: 12,
                }}>结果</th>
                <th style={{
                  padding: '12px', textAlign: 'left', borderBottom: '2px solid #e5e7eb',
                  fontWeight: 600, color: '#374151', fontSize: 12,
                }}>新状态 / 版本</th>
                <th style={{
                  padding: '12px', textAlign: 'left', borderBottom: '2px solid #e5e7eb',
                  fontWeight: 600, color: '#374151', fontSize: 12,
                }}>说明（真实处理结果以此为准）</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r: BatchResultItem, idx: number) => (
                <tr key={idx} style={{
                  background: idx % 2 ? '#fafafa' : '#fff',
                }}>
                  <td style={{ padding: '12px', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ fontWeight: 600, color: '#111827' }}>{r.record_id}</div>
                    <div style={{ color: '#6b7280', fontSize: 12, marginTop: 2 }}>{r.patient_name}</div>
                  </td>
                  <td style={{ padding: '12px', borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600,
                      background: r.success ? '#10b98118' : '#dc262618',
                      color: r.success ? '#059669' : '#dc2626',
                      border: `1px solid ${r.success ? '#6ee7b7' : '#fca5a5'}`,
                    }}>
                      <span style={{ fontSize: 14 }}>{r.success ? '✓' : '✕'}</span>
                      {r.success ? '成功' : '失败'}
                    </span>
                  </td>
                  <td style={{ padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: 12 }}>
                    {r.success && r.result ? (
                      <>
                        <div style={{ color: '#111827', fontWeight: 500 }}>
                          {STATUS_MAP[r.result] || r.result}
                        </div>
                        {r.version && <div style={{ color: '#6b7280', marginTop: 2 }}>v{r.version}</div>}
                      </>
                    ) : r.result === 'failed' ? (
                      <span style={{ color: '#94a3b8' }}>未变更</span>
                    ) : <span style={{ color: '#cbd5e1' }}>-</span>}
                  </td>
                  <td style={{ padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: 12 }}>
                    {r.success ? (
                      <span style={{ color: '#059669' }}>操作成功，状态已变更</span>
                    ) : (
                      <div style={{ color: '#dc2626' }}>
                        <div style={{ fontWeight: 500, marginBottom: 2 }}>❌ 拦截原因：</div>
                        <div style={{ padding: 6, background: '#fef2f2', borderRadius: 4 }}>
                          {r.error}
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{
          padding: '10px 20px', borderTop: '1px solid #e5e7eb',
          background: '#f9fafb', fontSize: 11, color: '#6b7280',
        }}>
          💡 说明：接口层会逐个校验角色、状态、版本、必填证据等。所有拦截结果都会写入异常日志，但真实处理结果以上表为准。
        </div>
      </div>
    </div>
  );
}
