import { useEffect, useState } from 'react';
import { api, STATUS_LABELS } from '../lib/api';
import { useRequireAuth } from './AuthContext';

export function AuditLog() {
  useRequireAuth();
  const [trails, setTrails] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchData = async () => {
    setLoading(true);
    try {
      const resp = await api.auditTrails(undefined, page, 100);
      setTrails(resp.list);
      setTotal(resp.total);
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, [page]);

  const STATUS_LABEL = (s: any) => STATUS_LABELS[s as keyof typeof STATUS_LABELS] || s || '-';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>📜 审计轨迹</h2>
        <button onClick={fetchData} style={styles.refreshBtn}>🔄 刷新</button>
      </div>

      <div style={styles.card}>
        {loading ? (
          <div style={styles.empty}>加载中...</div>
        ) : trails.length === 0 ? (
          <div style={styles.empty}>暂无操作记录</div>
        ) : (
          <div style={{ overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  <th style={styles.th}>时间</th>
                  <th style={styles.th}>订单</th>
                  <th style={styles.th}>操作</th>
                  <th style={styles.th}>操作人</th>
                  <th style={styles.th}>状态变化</th>
                  <th style={styles.th}>备注</th>
                </tr>
              </thead>
              <tbody>
                {trails.map((t) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={styles.td}>{t.created_at?.replace('T', ' ').slice(0, 16)}</td>
                    <td style={{ ...styles.td, fontFamily: 'monospace' }}>
                      {t.order_no ? (
                        <a href={`/orders/${t.order_id}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                          {t.order_no}
                        </a>
                      ) : `#${t.order_id}`}
                      {t.patient_name && <div style={{ fontSize: 11, color: '#94a3b8' }}>{t.patient_name}</div>}
                    </td>
                    <td style={styles.td}>
                      <strong>{t.action_label || t.action}</strong>
                    </td>
                    <td style={styles.td}>{t.operator_name}</td>
                    <td style={styles.td}>
                      {t.from_status && t.to_status && t.from_status !== t.to_status ? (
                        <span>
                          <span style={{ color: '#64748b' }}>{STATUS_LABEL(t.from_status)}</span>
                          <span style={{ margin: '0 6px', color: '#94a3b8' }}>→</span>
                          <strong>{STATUS_LABEL(t.to_status)}</strong>
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>-</span>
                      )}
                    </td>
                    <td style={{ ...styles.td, color: '#475569', maxWidth: 320 }}>
                      {t.remark || <span style={{ color: '#94a3b8' }}>-</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center' }}>
        共 {total} 条记录
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff', borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    overflow: 'hidden',
  },
  th: {
    padding: '12px', textAlign: 'left', fontWeight: 600,
    color: '#475569', fontSize: 12, borderBottom: '1px solid #e2e8f0',
    whiteSpace: 'nowrap',
  },
  td: {
    padding: '12px', color: '#334155', fontSize: 13, verticalAlign: 'top',
  },
  empty: { padding: 40, textAlign: 'center', color: '#94a3b8', fontSize: 13 },
  refreshBtn: {
    padding: '7px 14px', borderRadius: 6, border: '1px solid #e2e8f0',
    background: '#fff', cursor: 'pointer', fontSize: 13,
  },
};
export default AuditLog;
