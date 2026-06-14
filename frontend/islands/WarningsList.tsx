import { useState, useEffect } from 'preact/hooks';
import Layout, { PageHeader, Card, StatusBadge, WarningBadge, formatDate } from './AppLayout.tsx';
import { apiFetch, Approval, getUser } from '../utils/api.ts';

export default function WarningsIsland() {
  const user = getUser();
  const [data, setData] = useState<{ normal: Approval[]; warning: Approval[]; overdue: Approval[] }>({
    normal: [], warning: [], overdue: []
  });
  const [loading, setLoading] = useState(true);
  const [activeGroup, setActiveGroup] = useState<string>('all');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<any>('/approvals/warnings/list');
      if (res.code === 0) setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const groups = [
    { k: 'overdue', l: '🔴 逾期', c: data.overdue.length, color: '#ef4444' },
    { k: 'warning', l: '🟡 临期', c: data.warning.length, color: '#f59e0b' },
    { k: 'normal', l: '🟢 正常', c: data.normal.length, color: '#10b981' },
  ];

  const renderTable = (items: Approval[]) => (
    items.length === 0 ? (
      <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>暂无单据</div>
    ) : (
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: '#f8fafc' }}>
            <th style={thStyle}>审批单号</th>
            <th style={thStyle}>申请人</th>
            <th style={thStyle}>房号</th>
            <th style={thStyle}>装修类型</th>
            <th style={thStyle}>当前状态</th>
            <th style={thStyle}>截止时间</th>
            <th style={thStyle}>操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map(a => (
            <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
              <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12 }}>{a.approval_no}</td>
              <td style={tdStyle}>{a.applicant_name}</td>
              <td style={tdStyle}>{a.room_no}</td>
              <td style={tdStyle}>{a.decoration_type}</td>
              <td style={tdStyle}><StatusBadge status={a.status} /></td>
              <td style={tdStyle}>{formatDate(a.deadline)}</td>
              <td style={tdStyle}>
                <a href={`/approvals/${a.id}`} style={{ color: '#3b82f6', textDecoration: 'none', fontSize: 13 }}>处理 →</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  );

  return (
    <Layout active="warnings">
      <PageHeader
        title="🔔 到期预警中心"
        subtitle="月底集中处理：正常、临期、逾期三队分离展示，节点超时自动计算责任人"
        right={
          <button onClick={load} style={{ padding: '8px 16px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#f8fafc', cursor: 'pointer', fontSize: 13 }}>🔄 刷新</button>
        }
      />

      <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 80, color: '#94a3b8' }}>加载中...</div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 20 }}>
              {groups.map(g => (
                <Card
                  key={g.k}
                  onClick={() => setActiveGroup(activeGroup === g.k ? 'all' : g.k)}
                  style={{
                    padding: 22, cursor: 'pointer',
                    border: activeGroup === g.k || activeGroup === 'all'
                      ? `2px solid ${g.color}` : '1px solid #e2e8f0',
                    background: `linear-gradient(135deg, ${g.color}0d 0%, #fff 100%)`
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, color: g.color }}>{g.l}</span>
                    <span style={{
                      fontSize: 28, fontWeight: 700, color: g.color
                    }}>{g.c}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    {g.k === 'overdue' ? '已超过截止时间，需立即处理' :
                      g.k === 'warning' ? '24小时内到期，请尽快处理' :
                        '截止时间充裕，可正常处理'}
                  </div>
                </Card>
              ))}
            </div>

            {(activeGroup === 'all' || activeGroup === 'overdue') && data.overdue.length > 0 && (
              <Card style={{ marginBottom: 16, borderLeft: '4px solid #ef4444' }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 16 }}>🔴</span>
                    <span style={{ fontWeight: 700, color: '#dc2626' }}>逾期单据</span>
                    <span style={{ fontSize: 12, padding: '2px 10px', borderRadius: 999, background: '#fee2e2', color: '#dc2626' }}>{data.overdue.length} 条</span>
                  </div>
                  <span style={{ fontSize: 12, color: '#dc2626' }}>⚠️ 已超节点时限，责任人已记录</span>
                </div>
                {renderTable(data.overdue)}
              </Card>
            )}

            {(activeGroup === 'all' || activeGroup === 'warning') && data.warning.length > 0 && (
              <Card style={{ marginBottom: 16, borderLeft: '4px solid #f59e0b' }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 16 }}>🟡</span>
                    <span style={{ fontWeight: 700, color: '#d97706' }}>临期单据</span>
                    <span style={{ fontSize: 12, padding: '2px 10px', borderRadius: 999, background: '#fef3c7', color: '#d97706' }}>{data.warning.length} 条</span>
                  </div>
                  <span style={{ fontSize: 12, color: '#d97706' }}>⏰ 24小时内到期</span>
                </div>
                {renderTable(data.warning)}
              </Card>
            )}

            {(activeGroup === 'all' || activeGroup === 'normal') && data.normal.length > 0 && (
              <Card style={{ borderLeft: '4px solid #10b981' }}>
                <div style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 16 }}>🟢</span>
                    <span style={{ fontWeight: 700, color: '#059669' }}>正常单据</span>
                    <span style={{ fontSize: 12, padding: '2px 10px', borderRadius: 999, background: '#d1fae5', color: '#059669' }}>{data.normal.length} 条</span>
                  </div>
                  <span style={{ fontSize: 12, color: '#059669' }}>✓ 截止时间充裕</span>
                </div>
                {renderTable(data.normal)}
              </Card>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}

const thStyle = { padding: '10px 14px', textAlign: 'left', fontSize: 12, color: '#64748b', fontWeight: 500, borderBottom: '1px solid #e2e8f0' };
const tdStyle = { padding: '12px 14px', fontSize: 13, color: '#334155', whiteSpace: 'nowrap' as const };
