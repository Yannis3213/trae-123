import { useEffect, useState } from 'react';
import { api, STATUS_LABELS, STATUS_COLORS } from '../lib/api';
import { useRequireAuth } from './AuthContext';

function getQueryParam(name: string): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

export function CustomerPickup() {
  useRequireAuth();
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [form, setForm] = useState({ name: '', idCard: '', phone: '' });
  const [returnReason, setReturnReason] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const resp = await api.pickupList();
      setList(resp.list);
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    if (list.length > 0) {
      const orderIdParam = getQueryParam('order_id');
      if (orderIdParam) {
        const oid = parseInt(orderIdParam, 10);
        const found = list.find((o) => o.id === oid);
        if (found) {
          selectItem(found);
        }
      }
    }
  }, [list]);

  const selectItem = (it: any) => {
    setSelectedId(it.id);
    setSelected(it);
    if (it.pickup) {
      setForm({ name: it.pickup.customer_name || '', idCard: it.pickup.id_card || '', phone: it.pickup.phone || '' });
    } else {
      setForm({ name: it.patient_name || '', idCard: it.patient_id_card || '', phone: it.patient_phone || '' });
    }
    setReturnReason('');
  };

  const doConfirm = async () => {
    if (!form.name) { alert('请输入取药人姓名'); return; }
    if (!selectedId) return;
    try {
      await api.pickupConfirm(selectedId, {
        customer_name: form.name,
        id_card: form.idCard,
        phone: form.phone,
      });
      alert('取药确认成功');
      fetchData();
    } catch (e: any) { alert(e.message); }
  };

  const doReturn = async () => {
    if (!returnReason) { alert('请输入退回原因'); return; }
    if (!selectedId) return;
    if (!confirm('确定登记药品退回？')) return;
    try {
      await api.pickupReturn(selectedId, returnReason);
      alert('退回登记成功');
      fetchData();
    } catch (e: any) { alert(e.message); }
  };

  return (
    <div style={{ display: 'flex', gap: 16, minHeight: 'calc(100vh - 140px)' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>🤝 顾客取药</h2>
          <button onClick={fetchData} style={styles.refreshBtn}>🔄 刷新</button>
        </div>

        <div style={styles.card}>
          {loading ? <div style={styles.empty}>加载中...</div> : list.length === 0 ? (
            <div style={styles.empty}>暂无可取药处方</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {list.map((o) => {
                const picked = o.pickup && !o.pickup.is_returned;
                const returned = o.pickup && o.pickup.is_returned;
                return (
                  <div
                    key={o.id}
                    onClick={() => selectItem(o)}
                    style={{
                      ...styles.row,
                      background: selectedId === o.id ? '#eff6ff' : '#fff',
                      borderColor: selectedId === o.id ? '#93c5fd' : '#f1f5f9',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{o.order_no}</span>
                        <span style={{
                          padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 500,
                          background: STATUS_COLORS[o.status as keyof typeof STATUS_COLORS] + '20',
                          color: STATUS_COLORS[o.status as keyof typeof STATUS_COLORS],
                        }}>
                          {STATUS_LABELS[o.status as keyof typeof STATUS_LABELS]}
                        </span>
                        {picked && <Tag color="#10b981">已取药</Tag>}
                        {returned && <Tag color="#f59e0b">已退回</Tag>}
                      </div>
                      <div style={{ fontSize: 13, color: '#334155' }}>
                        <strong>{o.patient_name}</strong> · {o.store_name}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{o.patient_phone}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>¥{o.total_amount.toFixed(2)}</div>
                      {o.pickup && <div style={{ fontSize: 11, color: '#64748b' }}>{o.pickup.customer_name}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div style={{ width: 420, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={styles.card}>
          {!selected ? (
            <div style={styles.empty}>← 请在左侧选择处方订单</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>{selected.order_no}</h3>
                <a href={`/orders/${selected.id}`} style={{ fontSize: 12, color: '#2563eb' }}>订单详情 →</a>
              </div>

              <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, fontSize: 13 }}>
                <div><strong>患者：</strong>{selected.patient_name}</div>
                <div style={{ marginTop: 4 }}><strong>电话：</strong>{selected.patient_phone}</div>
                <div style={{ marginTop: 4 }}><strong>门店：</strong>{selected.store_name}</div>
                <div style={{ marginTop: 4 }}><strong>金额：</strong><span style={{ color: '#ef4444', fontWeight: 600 }}>¥{selected.total_amount.toFixed(2)}</span></div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Field label="取药人姓名 *">
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={styles.input} />
                </Field>
                <Field label="身份证号">
                  <input value={form.idCard} onChange={(e) => setForm({ ...form, idCard: e.target.value })} style={styles.input} />
                </Field>
                <Field label="联系电话">
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={styles.input} />
                </Field>
              </div>

              <button onClick={doConfirm} style={styles.primaryBtn}>
                ✓ 确认取药
              </button>

              {selected.pickup && !selected.pickup.is_returned && (
                <div style={{ padding: 12, background: '#fffbeb', borderRadius: 8, border: '1px solid #fde68a' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#b45309', marginBottom: 6 }}>登记药品退回</div>
                  <textarea
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="请输入退回原因..."
                    style={{ ...styles.input, minHeight: 60 }}
                  />
                  <button onClick={doReturn} style={{ ...styles.dangerBtn, marginTop: 8 }}>
                    登记退回
                  </button>
                </div>
              )}

              <a href={`/orders/${selected.id}`} style={styles.backLink}>← 返回处方订单详情</a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 12, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>{label}</label>
      {children}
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
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)', padding: 12, overflow: 'auto',
  },
  row: {
    display: 'flex', gap: 12, padding: 14, borderRadius: 8,
    border: '1px solid #f1f5f9', marginBottom: 8, alignItems: 'center',
    transition: 'all 0.15s',
  },
  empty: { padding: 40, textAlign: 'center', color: '#94a3b8', fontSize: 13 },
  refreshBtn: {
    padding: '7px 14px', borderRadius: 6, border: '1px solid #e2e8f0',
    background: '#fff', cursor: 'pointer', fontSize: 13,
  },
  input: {
    width: '100%', padding: '9px 12px', borderRadius: 6,
    border: '1px solid #e2e8f0', fontSize: 13, boxSizing: 'border-box',
    outline: 'none', fontFamily: 'inherit',
  },
  primaryBtn: {
    padding: '10px', borderRadius: 6, border: 'none',
    background: '#10b981', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer',
  },
  dangerBtn: {
    width: '100%', padding: '8px', borderRadius: 6, border: 'none',
    background: '#ef4444', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  },
  backLink: {
    display: 'block', textAlign: 'center',
    color: '#64748b', textDecoration: 'none', fontSize: 12, marginTop: 6,
  },
};
export default CustomerPickup;
