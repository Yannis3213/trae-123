import { useState, useEffect } from 'preact/hooks';
import Layout, { PageHeader, Card, StatCard, StatusBadge, WarningBadge, formatDate } from './AppLayout.tsx';
import { apiFetch, Approval, getUser, STATUS_MAP } from '../utils/api.ts';

export default function ApprovalListIsland() {
  const user = getUser();
  const [list, setList] = useState<Approval[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [warningFilter, setWarningFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<any>({});
  const [message, setMessage] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (warningFilter) params.append('warning', warningFilter);
      if (keyword) params.append('keyword', keyword);
      const res = await apiFetch<{ list: Approval[]; stats: any }>(`/approvals?${params}`);
      if (res.code === 0) {
        setList(res.data.list);
        setStats(res.data.stats);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [statusFilter, warningFilter, keyword]);

  const toggleSelect = (id: number) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleSelectAll = () => {
    if (selected.length === list.length && list.length > 0) setSelected([]);
    else setSelected(list.map(x => x.id));
  };

  const batchToStatus = async (status: string) => {
    if (selected.length === 0) { alert('请先选择审批单'); return; }
    const remark = prompt('请输入处理备注（可选）：') || '';
    const versions: Record<number, number> = {};
    list.forEach(a => { if (selected.includes(a.id)) versions[a.id] = a.version; });
    const res = await apiFetch('/approvals/batch-process', {
      method: 'POST',
      body: JSON.stringify({ ids: selected, to_status: status, remark, versions })
    });
    setMessage(res.message);
    setTimeout(() => setMessage(''), 5000);
    setSelected([]);
    loadData();
  };

  const handleCreate = async (e: Event) => {
    e.preventDefault();
    const res = await apiFetch('/approvals', {
      method: 'POST',
      body: JSON.stringify(form)
    });
    if (res.code === 0) {
      setShowCreate(false);
      setForm({});
      loadData();
      setMessage('创建成功');
      setTimeout(() => setMessage(''), 3000);
    } else {
      alert(res.message);
    }
  };

  const groupedList = {
    pending_accept: list.filter(x => x.status === 'pending_accept'),
    accepted: list.filter(x => ['accepted', 'material_approved', 'inspection_confirmed', 'reviewing'].includes(x.status)),
    passed: list.filter(x => x.status === 'passed'),
  };

  return (
    <Layout active="approvals">
      <PageHeader
        title="装修审批单列表"
        subtitle={`当前角色：${user?.roleName || ''}  ·  共 ${list.length} 条`}
        right={
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => loadData()} style={btnSecondary}>🔄 刷新</button>
            {user?.role === 'registrar' && (
              <button onClick={() => setShowCreate(true)} style={btnPrimary}>+ 新建审批单</button>
            )}
            {selected.length > 0 && (user?.role === 'auditor' || user?.role === 'reviewer') && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: '#64748b' }}>
                <span>已选 {selected.length} 条</span>
                {user?.role === 'auditor' && (
                  <>
                    <button onClick={() => batchToStatus('accepted')} style={btnSmall}>接单</button>
                    <button onClick={() => batchToStatus('material_approved')} style={btnSmall}>资料通过</button>
                    <button onClick={() => batchToStatus('reviewing')} style={btnSmall}>巡检通过</button>
                  </>
                )}
                {user?.role === 'reviewer' && (
                  <button onClick={() => batchToStatus('passed')} style={btnSmall}>批量通过</button>
                )}
              </div>
            )}
          </div>
        }
      />

      <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
        {message && (
          <div style={{ padding: 12, background: '#ecfdf5', color: '#059669', borderRadius: 8, marginBottom: 16, border: '1px solid #a7f3d0', fontSize: 13 }}>
            {message}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12, marginBottom: 16 }}>
          <StatCard label="待接单" value={stats.pending_accept || 0} color="#f59e0b" icon="📥" />
          <StatCard label="已接单处理中" value={stats.accepted || 0} color="#3b82f6" icon="🔧" />
          <StatCard label="验收通过" value={stats.passed || 0} color="#10b981" icon="✅" />
          <div style={{ height: 1, display: 'none' }} />
          <StatCard label="正常" value={stats.normal || 0} color="#10b981" icon="🟢" />
          <StatCard label="临期" value={stats.warning || 0} color="#f59e0b" icon="🟡" />
          <StatCard label="逾期" value={stats.overdue || 0} color="#ef4444" icon="🔴" />
        </div>

        <Card style={{ marginBottom: 16 }}>
          <div style={{ padding: 14, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#64748b' }}>筛选：</span>
            <select value={statusFilter} onChange={(e: any) => setStatusFilter(e.target.value)} style={selectStyle}>
              <option value="">全部状态</option>
              {Object.entries(STATUS_MAP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={warningFilter} onChange={(e: any) => setWarningFilter(e.target.value)} style={selectStyle}>
              <option value="">全部预警</option>
              <option value="normal">正常</option>
              <option value="warning">临期</option>
              <option value="overdue">逾期</option>
            </select>
            <input
              value={keyword}
              onInput={(e: any) => setKeyword(e.target.value)}
              placeholder="搜索编号/申请人/房号"
              style={inputStyle}
            />
          </div>
        </Card>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 60, color: '#64748b' }}>加载中...</div>
        ) : list.length === 0 ? (
          <Card style={{ padding: 60, textAlign: 'center', color: '#94a3b8' }}>暂无数据</Card>
        ) : (
          <>
            {Object.entries(groupedList).map(([group, items]) => (
              items.length > 0 && (
                <Card key={group} style={{ marginBottom: 16 }}>
                  <div style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid #f1f5f9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: '#f8fafc'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontWeight: 600, color: '#0f172a', fontSize: 14 }}>
                        {group === 'pending_accept' ? '📥 待接单' : group === 'accepted' ? '🔧 已接单处理中' : '✅ 验收通过'}
                      </span>
                      <span style={{
                        fontSize: 12,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: '#e2e8f0',
                        color: '#475569'
                      }}>{items.length} 条</span>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b' }}>
                      <input type="checkbox" onChange={toggleSelectAll} checked={items.every(x => selected.includes(x.id))} />
                      全选本组
                    </label>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc' }}>
                          <th style={thStyle}></th>
                          <th style={thStyle}>审批单号</th>
                          <th style={thStyle}>申请人</th>
                          <th style={thStyle}>房号</th>
                          <th style={thStyle}>装修类型</th>
                          <th style={thStyle}>期限</th>
                          <th style={thStyle}>状态</th>
                          <th style={thStyle}>版本</th>
                          <th style={thStyle}>预警</th>
                          <th style={thStyle}>截止时间</th>
                          <th style={thStyle}>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map(a => (
                          <tr key={a.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={tdStyle}><input type="checkbox" checked={selected.includes(a.id)} onChange={() => toggleSelect(a.id)} /></td>
                            <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: 12 }}>{a.approval_no}</td>
                            <td style={tdStyle}>{a.applicant_name}</td>
                            <td style={tdStyle}>{a.room_no}</td>
                            <td style={tdStyle}>{a.decoration_type}</td>
                            <td style={tdStyle}>{a.start_date} ~ {a.end_date}</td>
                            <td style={tdStyle}><StatusBadge status={a.status} /></td>
                            <td style={{ ...tdStyle, fontFamily: 'monospace', color: '#64748b', fontSize: 12 }}>V{a.version}</td>
                            <td style={tdStyle}><WarningBadge level={a.warning_level} /></td>
                            <td style={tdStyle}>{formatDate(a.deadline)}</td>
                            <td style={tdStyle}>
                              <a href={`/approvals/${a.id}`} style={{ color: '#3b82f6', textDecoration: 'none', fontSize: 13 }}>查看详情</a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )
            ))}
          </>
        )}
      </div>

      {showCreate && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999
        }}>
          <Card style={{ width: 520, maxHeight: '85vh', overflow: 'auto' }}>
            <div style={{ padding: 20, borderBottom: '1px solid #e2e8f0' }}>
              <h3 style={{ margin: 0 }}>新建装修审批单</h3>
            </div>
            <form onSubmit={handleCreate} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[
                ['applicant_name', '申请人姓名', 'text'],
                ['room_no', '房号', 'text'],
                ['phone', '联系电话', 'text'],
                ['decoration_type', '装修类型', 'text'],
                ['start_date', '开工日期', 'date'],
                ['end_date', '竣工日期', 'date'],
              ].map(([k, label, type]) => (
                <div key={k}>
                  <label style={labelStyle}>{label} *</label>
                  <input type={type} required onInput={(e: any) => setForm({ ...form, [k]: e.target.value })} style={inputStyle} />
                </div>
              ))}
              <div>
                <label style={labelStyle}>装修说明</label>
                <textarea onInput={(e: any) => setForm({ ...form, description: e.target.value })} style={{ ...inputStyle, minHeight: 80 }} />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" onClick={() => setShowCreate(false)} style={btnSecondary}>取消</button>
                <button type="submit" style={btnPrimary}>提交创建</button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </Layout>
  );
}

const thStyle = { padding: '10px 14px', textAlign: 'left', fontSize: 12, color: '#64748b', fontWeight: 500, borderBottom: '1px solid #e2e8f0' };
const tdStyle = { padding: '12px 14px', fontSize: 13, color: '#334155', whiteSpace: 'nowrap' as const };
const labelStyle = { display: 'block', fontSize: 12, color: '#475569', marginBottom: 5 };
const selectStyle = { padding: '7px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none' };
const inputStyle = { padding: '9px 12px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box' as const };
const btnPrimary = { padding: '9px 16px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 500 };
const btnSecondary = { padding: '9px 16px', background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0', borderRadius: 6, cursor: 'pointer', fontSize: 13 };
const btnSmall = { padding: '6px 12px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 5, cursor: 'pointer', fontSize: 12 };
