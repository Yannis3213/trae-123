import { useState, useEffect } from 'react';
import { useApi } from './ApiProvider';

export default function StatsDashboard() {
  const api = useApi();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api('/stats/overview');
        setOverview(res);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [api]);

  const cardStyle = {
    backgroundColor: '#fff', borderRadius: '8px', padding: '20px',
    border: '1px solid #e2e8f0', flex: 1, minWidth: '200px',
  };
  const sectionStyle = {
    backgroundColor: '#fff', borderRadius: '8px', padding: '20px',
    border: '1px solid #e2e8f0',
  };
  const titleStyle = { fontSize: '15px', fontWeight: 600, color: '#475569', marginBottom: '14px' };

  const statusColors: Record<string, string> = {
    '待提交': '#94a3b8', '处理中': '#2563eb', '待复核': '#f59e0b',
    '已完成': '#16a34a', '已退回': '#dc2626', '重新提交': '#7c3aed',
  };
  const priorityColors: Record<string, string> = {
    '紧急': '#dc2626', '高': '#f97316', '普通': '#2563eb', '低': '#94a3b8',
  };

  if (loading) return <p style={{ color: '#94a3b8', textAlign: 'center', padding: '80px' }}>加载中...</p>;
  if (error) return <p style={{ color: '#dc2626', textAlign: 'center', padding: '80px' }}>{error}</p>;
  if (!overview) return null;

  const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('currentUser') || 'null') : null;
  const scopeText = (() => {
    if (overview.scope === '收样员') return `收样员 · 我的申请（${overview.total} 单）`;
    if (overview.scope === '检测工程师') return `检测工程师 · 分配给我（${overview.total} 单）`;
    if (overview.scope === '实验室主任') return `实验室主任 · 全局（${overview.total} 单）`;
    return `全部（${overview.total} 单）`;
  })();

  const { total = 0, byStatus = {}, byPriority = {}, byException = {}, pendingSafetyReview = 0, pendingDeduction = 0 } = overview;

  const pending = (byStatus['待提交'] || 0) + (byStatus['处理中'] || 0) + (byStatus['待复核'] || 0) + (byStatus['重新提交'] || 0);
  const completed = byStatus['已完成'] || 0;
  const returned = byStatus['已退回'] || 0;

  const maxStatus = Math.max(1, ...Object.values(byStatus));
  const maxPriority = Math.max(1, ...Object.values(byPriority));

  return (
    <div>
      <div style={{ backgroundColor: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '8px', padding: '10px 16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <span style={{ fontSize: '18px' }}>📊</span>
        <div>
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#3730a3' }}>统计范围：{scopeText}</div>
          <div style={{ fontSize: '12px', color: '#6366f1' }}>{user?.name && `当前账号：${user.name}（${user.role}）`}</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '20px' }}>
        <div style={{ ...cardStyle, borderLeft: '4px solid #2563eb' }}>
          <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '8px' }}>领用单总数</div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#1e293b' }}>{total}</div>
        </div>
        <div style={{ ...cardStyle, borderLeft: '4px solid #f59e0b' }}>
          <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '8px' }}>处理中 / 待办</div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#b45309' }}>{pending}</div>
        </div>
        <div style={{ ...cardStyle, borderLeft: '4px solid #16a34a' }}>
          <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '8px' }}>已完成</div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#15803d' }}>{completed}</div>
        </div>
        <div style={{ ...cardStyle, borderLeft: '4px solid #dc2626' }}>
          <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '8px' }}>已退回</div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#991b1b' }}>{returned}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div style={sectionStyle}>
          <h3 style={titleStyle}>按状态分布</h3>
          {Object.keys(byStatus).length === 0 ? (
            <p style={{ color: '#94a3b8', fontSize: '14px' }}>暂无数据</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {Object.entries(byStatus).map(([k, v]) => (
                <div key={k}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '13px' }}>
                    <span style={{ color: '#475569' }}>{k}</span>
                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{v}</span>
                  </div>
                  <div style={{ height: '8px', backgroundColor: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', width: `${(Number(v) / maxStatus) * 100}%`,
                      backgroundColor: statusColors[k] || '#94a3b8', borderRadius: '4px',
                    }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={sectionStyle}>
          <h3 style={titleStyle}>按优先级分布</h3>
          {Object.keys(byPriority).length === 0 ? (
            <p style={{ color: '#94a3b8', fontSize: '14px' }}>暂无数据</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {Object.entries(byPriority).map(([k, v]) => (
                <div key={k}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '13px' }}>
                    <span style={{ color: '#475569' }}>{k}</span>
                    <span style={{ fontWeight: 600, color: '#1e293b' }}>{v}</span>
                  </div>
                  <div style={{ height: '8px', backgroundColor: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', width: `${(Number(v) / maxPriority) * 100}%`,
                      backgroundColor: priorityColors[k] || '#94a3b8', borderRadius: '4px',
                    }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '16px' }}>
        <div style={sectionStyle}>
          <h3 style={titleStyle}>预警统计</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', backgroundColor: '#fef3c7', borderRadius: '6px' }}>
              <div>
                <div style={{ fontSize: '14px', color: '#92400e', fontWeight: 500 }}>待安全复核</div>
                <div style={{ fontSize: '12px', color: '#a16207' }}>安全复核信息不完整的单据</div>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: '#b45309' }}>{pendingSafetyReview}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', backgroundColor: '#fee2e2', borderRadius: '6px' }}>
              <div>
                <div style={{ fontSize: '14px', color: '#991b1b', fontWeight: 500 }}>待扣库存</div>
                <div style={{ fontSize: '12px', color: '#b91c1c' }}>已通过但尚未扣减库存的单据</div>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 700, color: '#b91c1c' }}>{pendingDeduction}</div>
            </div>
          </div>
        </div>

        <div style={sectionStyle}>
          <h3 style={titleStyle}>异常标签分布</h3>
          {Object.keys(byException).length === 0 ? (
            <p style={{ color: '#94a3b8', fontSize: '14px' }}>暂无异常数据</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0' }}>
                  <th style={{ padding: '8px', textAlign: 'left' }}>异常标签</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>数量</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>占比</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(byException).map(([k, v]) => (
                  <tr key={k} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px', color: '#475569' }}>{k || '无异常'}</td>
                    <td style={{ padding: '8px', textAlign: 'right', fontWeight: 600 }}>{v}</td>
                    <td style={{ padding: '8px', textAlign: 'right', color: '#64748b' }}>{total ? ((Number(v) / total) * 100).toFixed(1) : 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
