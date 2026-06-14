import { useState, useEffect } from 'preact/hooks';
import Layout, { PageHeader, Card, StatusBadge, WarningBadge, formatDate } from './AppLayout.tsx';
import { apiFetch, Approval, getUser, STATUS_MAP } from '../utils/api.ts';

export default function BatchProcessIsland() {
  const user = getUser();
  const [list, setList] = useState<Approval[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<number[]>([]);
  const [toStatus, setToStatus] = useState('');
  const [remark, setRemark] = useState('');
  const [result, setResult] = useState<any>(null);
  const [processing, setProcessing] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ list: Approval[] }>('/approvals');
      if (res.code === 0) setList(res.data.list.filter(a => a.status !== 'passed'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const toggleSelect = (id: number) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selected.length === list.length) setSelected([]);
    else setSelected(list.map(x => x.id));
  };

  const availableStatuses = (() => {
    if (!user) return [];
    if (user.role === 'auditor') return [
      { v: 'accepted', l: '📥 接单处理' },
      { v: 'material_approved', l: '📑 资料审核通过' },
      { v: 'inspection_confirmed', l: '🔍 巡检确认' },
      { v: 'reviewing', l: '⏫ 提交复核' },
      { v: 'returned', l: '↩️ 退回补正' },
    ];
    if (user.role === 'reviewer') return [
      { v: 'passed', l: '✅ 复核通过 / 验收归档' },
      { v: 'returned', l: '↩️ 退回补正' },
    ];
    return [];
  })();

  const doBatch = async () => {
    if (selected.length === 0) { alert('请先选择要处理的审批单'); return; }
    if (!toStatus) { alert('请选择目标状态'); return; }
    setProcessing(true);
    setResult(null);
    try {
      const versions: Record<number, number> = {};
      list.forEach(a => { if (selected.includes(a.id)) versions[a.id] = a.version; });
      const res = await apiFetch('/approvals/batch-process', {
        method: 'POST',
        body: JSON.stringify({ ids: selected, to_status: toStatus, remark, versions })
      });
      setResult(res.data);
      loadData();
      setSelected([]);
    } finally {
      setProcessing(false);
    }
  };

  const selectedItems = list.filter(x => selected.includes(x.id));

  return (
    <Layout active="batch">
      <PageHeader
        title="⚡ 批量处理装修审批单"
        subtitle={`当前角色：${user?.roleName}  ·  共 ${list.length} 条可处理单据`}
      />

      <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
        <Card style={{ marginBottom: 16, padding: 18 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>已选单据</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#3b82f6' }}>
                {selected.length} <span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 400 }}>/ {list.length}</span>
              </div>
            </div>
            <div style={{ minWidth: 240 }}>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>目标状态</div>
              <select value={toStatus} onChange={(e: any) => setToStatus(e.target.value)} style={selectStyle}>
                <option value="">请选择...</option>
                {availableStatuses.map(s => <option key={s.v} value={s.v}>{s.l}</option>)}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 240 }}>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6 }}>批量处理备注</div>
              <input value={remark} onInput={(e: any) => setRemark(e.target.value)} placeholder="可选：填写统一处理说明" style={inputStyle} />
            </div>
            <button
              onClick={doBatch}
              disabled={processing || selected.length === 0}
              style={{
                padding: '10px 22px', background: processing ? '#93c5fd' : '#3b82f6',
                color: '#fff', border: 'none', borderRadius: 8, cursor: processing ? 'not-allowed' : 'pointer',
                fontWeight: 600, fontSize: 14
              }}
            >
              {processing ? '处理中...' : '开始批量处理'}
            </button>
          </div>
        </Card>

        {result && (
          <Card style={{ marginBottom: 16, padding: 18, border: `1px solid ${result.failCount > 0 ? '#fecaca' : '#a7f3d0'}`, background: result.failCount > 0 ? '#fef2f2' : '#f0fdf4' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
              <span style={{ fontSize: 18 }}>📊</span>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#0f172a' }}>
                批量处理结果：共 {result.total} 条，
                <span style={{ color: '#059669' }}>成功 {result.successCount} 条</span>
                <span style={{ color: '#94a3b8' }}>，</span>
                <span style={{ color: '#dc2626' }}>失败 {result.failCount} 条</span>
                {result.versionConflictCount > 0 && (
                  <span style={{ color: '#94a3b8', fontSize: 12, marginLeft: 8 }}>（版本冲突 {result.versionConflictCount}）</span>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
              {result.results.map((r: any, i: number) => (
                <div key={i} style={{
                  padding: '10px 14px', borderRadius: 8,
                  background: r.success ? '#ecfdf5' : '#fef2f2',
                  border: `1px solid ${r.success ? '#a7f3d0' : '#fecaca'}`,
                  fontSize: 13
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <span style={{ fontSize: 14 }}>{r.success ? '✅' : '❌'}</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#0f172a' }}>{r.approval_no || `#${r.id}`}</span>
                    {r.success ? (
                      <span style={{ color: '#059669', flex: 1, fontWeight: 500 }}>{r.message}</span>
                    ) : (
                      <span style={{ color: '#dc2626', flex: 1, fontWeight: 500 }}>{r.message}</span>
                    )}
                  </div>
                  {!r.success && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingLeft: 24, fontSize: 12, color: '#64748b' }}>
                      <div>
                        <span style={{ color: '#94a3b8' }}>原状态：</span>
                        <span style={{ color: '#334155', fontWeight: 500 }}>
                          {r.originalStatusLabel || r.originalStatus}
                        </span>
                        <span style={{ color: '#94a3b8', marginLeft: 8 }}>版本 V{r.originalVersion}（原值保留）</span>
                      </div>
                      {r.tip && (
                        <div>
                          <span style={{ color: '#f59e0b' }}>💡 失败提示：</span>
                          <span style={{ color: '#475569' }}>{r.tip}</span>
                        </div>
                      )}
                      {r.responsible_name && (
                        <div>
                          <span style={{ color: '#8b5cf6' }}>👤 责任人：</span>
                          <span style={{ color: '#334155' }}>
                            {r.responsible_name}（{r.responsible_role_name || r.responsible_role}）
                          </span>
                        </div>
                      )}
                      {r.overdue && (
                        <div>
                          <span style={{ color: '#dc2626' }}>⏰ 逾期：</span>
                          <span style={{ color: '#dc2626' }}>已逾期 {r.overdueDays} 天</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc' }}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>待处理单据列表</span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#64748b', cursor: 'pointer' }}>
              <input type="checkbox" onChange={toggleSelectAll} checked={list.length > 0 && selected.length === list.length} />
              全选
            </label>
          </div>
          {loading ? (
            <div style={{ padding: 60, textAlign: 'center', color: '#94a3b8' }}>加载中...</div>
          ) : list.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center', color: '#94a3b8' }}>暂无可处理的单据</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  <th style={thStyle}></th>
                  <th style={thStyle}>审批单号</th>
                  <th style={thStyle}>申请人</th>
                  <th style={thStyle}>房号</th>
                  <th style={thStyle}>装修类型</th>
                  <th style={thStyle}>状态</th>
                  <th style={thStyle}>版本</th>
                  <th style={thStyle}>预警</th>
                  <th style={thStyle}>截止时间</th>
                </tr>
              </thead>
              <tbody>
                {list.map(a => (
                  <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9', background: selected.includes(a.id) ? '#eff6ff' : 'transparent' }}>
                    <td style={tdStyle}><input type="checkbox" checked={selected.includes(a.id)} onChange={() => toggleSelect(a.id)} /></td>
                    <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12 }}>
                      <a href={`/approvals/${a.id}`} style={{ color: '#3b82f6', textDecoration: 'none' }}>{a.approval_no}</a>
                    </td>
                    <td style={tdStyle}>{a.applicant_name}</td>
                    <td style={tdStyle}>{a.room_no}</td>
                    <td style={tdStyle}>{a.decoration_type}</td>
                    <td style={tdStyle}><StatusBadge status={a.status} /></td>
                    <td style={{ ...tdStyle, fontFamily: 'monospace', color: '#64748b', fontSize: 12 }}>V{a.version}</td>
                    <td style={tdStyle}><WarningBadge level={a.warning_level} /></td>
                    <td style={tdStyle}>{formatDate(a.deadline)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </Layout>
  );
}

const thStyle = { padding: '10px 14px', textAlign: 'left', fontSize: 12, color: '#64748b', fontWeight: 500, borderBottom: '1px solid #e2e8f0' };
const tdStyle = { padding: '12px 14px', fontSize: 13, color: '#334155', whiteSpace: 'nowrap' as const };
const selectStyle = { padding: '10px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box' as const };
const inputStyle = { padding: '9px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box' as const };
