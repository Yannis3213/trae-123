import { useEffect, useState } from 'react';
import { api, STATUS_LABELS, STATUS_COLORS } from '../lib/api';
import { useRequireAuth } from './AuthContext';

function getQueryParam(name: string): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

export function PrescriptionReview() {
  useRequireAuth();
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [remark, setRemark] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const resp = await api.reviewList();
      setList(resp.list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (list.length > 0) {
      const orderIdParam = getQueryParam('order_id');
      if (orderIdParam) {
        const oid = parseInt(orderIdParam, 10);
        const found = list.find((o) => o.id === oid);
        if (found) {
          loadDetail(oid);
        }
      }
    }
  }, [list]);

  const loadDetail = async (id: number) => {
    setSelectedId(id);
    const d = await api.orderDetail(id);
    setDetail(d);
    setRemark('');
  };

  const doReview = async (passed: boolean) => {
    if (!selectedId) return;
    if (!confirm(`确定审核${passed ? '通过' : '不通过'}？`)) return;
    try {
      await api.reviewSubmit(selectedId, passed, remark);
      alert('操作成功');
      setDetail(null);
      setSelectedId(null);
      fetchData();
    } catch (e: any) { alert(e.message); }
  };

  return (
    <div style={{ display: 'flex', gap: 16, minHeight: 'calc(100vh - 140px)' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>🔍 处方审核</h2>
          <button onClick={fetchData} style={styles.refreshBtn}>🔄 刷新</button>
        </div>

        <div style={styles.card}>
          {loading ? <div style={styles.empty}>加载中...</div> : list.length === 0 ? (
            <div style={styles.empty}>暂无待审核处方</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {list.map((o) => (
                <div
                  key={o.id}
                  onClick={() => loadDetail(o.id)}
                  style={{
                    ...styles.row,
                    background: selectedId === o.id ? '#eff6ff' : '#fff',
                    borderColor: selectedId === o.id ? '#93c5fd' : '#f1f5f9',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 13, color: '#0f172a', fontWeight: 600 }}>{o.order_no}</span>
                      <span style={{
                        padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 500,
                        background: STATUS_COLORS[o.status as keyof typeof STATUS_COLORS] + '20',
                        color: STATUS_COLORS[o.status as keyof typeof STATUS_COLORS],
                      }}>
                        {STATUS_LABELS[o.status as keyof typeof STATUS_LABELS]}
                      </span>
                      {o.is_missing_evidence && <Tag color="#ef4444">缺证据</Tag>}
                      {o.is_overdue && <Tag color="#f97316">逾期</Tag>}
                      {o.has_status_conflict && <Tag color="#7c3aed">状态冲突</Tag>}
                    </div>
                    <div style={{ fontSize: 13, color: '#334155' }}>
                      <strong>{o.patient_name}</strong> · {o.store_name}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{o.diagnosis}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>¥{o.total_amount.toFixed(2)}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{o.drug_count} 种药品</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div style={{ width: 460, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={styles.card}>{!detail ? (
          <div style={styles.empty}>← 请在左侧选择待审核处方</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 15 }}>{detail.order_no}</h3>
              <a href={`/orders/${detail.id}`} style={{ fontSize: 12, color: '#2563eb' }}>查看完整详情 →</a>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
              <Info label="患者" value={detail.patient_name} />
              <Info label="门店" value={detail.store_name} />
              <Info label="诊断" value={detail.diagnosis} />
              <Info label="医院" value={detail.prescribing_hospital} />
              <Info label="医生" value={detail.prescribing_doctor} />
              <Info label="开具日期" value={detail.prescribing_date} />
            </div>

            <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8 }}>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>处方药品（{(detail.items || []).length} 种）</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(detail.items || []).map((it: any) => (
                  <div key={it.id} style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', color: '#334155' }}>
                    <span>{it.drug_name} × {it.quantity}</span>
                    <span style={{ color: '#64748b' }}>{it.dosage} / {it.frequency}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>
                审核意见（退回时必填）
              </label>
              <textarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                style={styles.textarea}
                placeholder="请输入审核意见..."
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => doReview(false)} style={{ ...styles.btn, flex: 1, background: '#ef4444', borderColor: '#ef4444' }}>
                ✗ 不通过
              </button>
              <button onClick={() => doReview(true)} style={{ ...styles.btn, flex: 1, background: '#10b981', borderColor: '#10b981' }}>
                ✓ 审核通过
              </button>
            </div>

            <a href={`/orders/${detail.id}`} style={styles.backLink}>← 返回处方订单详情</a>
          </div>
        )}</div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: '#94a3b8' }}>{label}</div>
      <div style={{ color: '#0f172a', fontWeight: 500 }}>{value}</div>
    </div>
  );
}
function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return <span style={{
    padding: '2px 7px', borderRadius: 4, fontSize: 11, fontWeight: 500,
    background: color + '15', color, border: `1px solid ${color}30`,
  }}>{children}</span>;
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff', borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    padding: 12, overflow: 'auto',
  },
  row: {
    display: 'flex', gap: 12, padding: 14, borderRadius: 8,
    border: '1px solid #f1f5f9', marginBottom: 8,
    alignItems: 'center', transition: 'all 0.15s',
  },
  empty: { padding: 40, textAlign: 'center', color: '#94a3b8', fontSize: 13 },
  refreshBtn: {
    padding: '7px 14px', borderRadius: 6, border: '1px solid #e2e8f0',
    background: '#fff', cursor: 'pointer', fontSize: 13,
  },
  textarea: {
    width: '100%', minHeight: 70, padding: 10, borderRadius: 6,
    border: '1px solid #e2e8f0', fontSize: 13, resize: 'vertical',
    boxSizing: 'border-box', fontFamily: 'inherit',
  },
  btn: {
    padding: '10px 14px', borderRadius: 6, border: 'none',
    color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  backLink: {
    display: 'block', textAlign: 'center',
    color: '#64748b', textDecoration: 'none', fontSize: 12, marginTop: 6,
  },
};
export default PrescriptionReview;
