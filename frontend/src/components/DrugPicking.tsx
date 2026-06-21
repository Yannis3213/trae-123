import { useEffect, useState } from 'react';
import { api, STATUS_LABELS, STATUS_COLORS } from '../lib/api';
import { useRequireAuth } from './AuthContext';

function getQueryParam(name: string): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

export function DrugPicking() {
  useRequireAuth();
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<{ order: any; items: any[] } | null>(null);

  const fetchList = async () => {
    setLoading(true);
    try {
      const resp = await api.pickingList();
      setList(resp.list);
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchList(); }, []);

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
    const d = await api.pickingDetail(id);
    setDetail(d);
  };

  const togglePick = async (itemId: number, currentPicked: number) => {
    try {
      await api.pickingMark(itemId, currentPicked ? false : true);
      if (selectedId) loadDetail(selectedId);
      fetchList();
    } catch (e: any) { alert(e.message); }
  };

  return (
    <div style={{ display: 'flex', gap: 16, minHeight: 'calc(100vh - 140px)' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>💊 药品拣配</h2>
          <button onClick={fetchList} style={styles.refreshBtn}>🔄 刷新</button>
        </div>

        <div style={styles.card}>
          {loading ? <div style={styles.empty}>加载中...</div> : list.length === 0 ? (
            <div style={styles.empty}>暂无待拣配处方</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {list.map((o) => {
                const allPicked = o.total_items > 0 && o.total_items === o.picked_items;
                return (
                  <div
                    key={o.id}
                    onClick={() => loadDetail(o.id)}
                    style={{
                      ...styles.row,
                      background: selectedId === o.id ? '#f0fdf4' : '#fff',
                      borderColor: selectedId === o.id ? '#86efac' : '#f1f5f9',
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
                      </div>
                      <div style={{ fontSize: 13, color: '#334155' }}>
                        <strong>{o.patient_name}</strong> · {o.store_name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: allPicked ? '#10b981' : '#f59e0b' }}>
                        {o.picked_items} / {o.total_items}
                      </div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>已拣配 / 总计</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div style={{ width: 460, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={styles.card}>
          {!detail ? (
            <div style={styles.empty}>← 请在左侧选择处方进行拣配</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>
                  {detail.order.order_no} · {detail.order.patient_name}
                </h3>
                <a href={`/orders/${detail.order.id}`} style={{ fontSize: 12, color: '#2563eb' }}>订单详情 →</a>
              </div>

              <div style={{ fontSize: 12, color: '#64748b' }}>
                进度：{detail.items.filter((i) => i.is_picked).length} / {detail.items.length} 已拣配
                （¥{detail.order.total_amount.toFixed(2)}）
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {detail.items.map((it) => (
                  <div
                    key={it.id}
                    onClick={() => togglePick(it.id, it.is_picked)}
                    style={{
                      padding: 12, borderRadius: 8,
                      border: `1px solid ${it.is_picked ? '#86efac' : '#e2e8f0'}`,
                      background: it.is_picked ? '#f0fdf4' : '#fff',
                      cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'flex-start',
                      transition: 'all 0.15s',
                    }}
                  >
                    <div style={{
                      width: 22, height: 22, borderRadius: 4, flexShrink: 0, marginTop: 1,
                      border: `2px solid ${it.is_picked ? '#10b981' : '#cbd5e1'}`,
                      background: it.is_picked ? '#10b981' : '#fff',
                      color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 14, fontWeight: 700,
                    }}>
                      {it.is_picked ? '✓' : ''}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{it.drug_name}</div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {it.specification} · {it.dosage} · {it.frequency}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                        数量：{it.quantity} · 单价：¥{it.unit_price.toFixed(2)}
                      </div>
                      {it.is_picked && it.picked_by_name && (
                        <div style={{ fontSize: 11, color: '#10b981', marginTop: 4 }}>
                          已拣配 · {it.picked_by_name}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <a href={`/orders/${detail.order.id}`} style={styles.backLink}>← 返回处方订单详情</a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: '#fff', borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)', padding: 12, overflow: 'auto',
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
  backLink: {
    display: 'block', textAlign: 'center',
    color: '#64748b', textDecoration: 'none', fontSize: 12, marginTop: 6,
  },
};
export default DrugPicking;
