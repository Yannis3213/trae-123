import { useState, useEffect, useCallback } from 'react';
import { useApi, useCurrentUser } from './ApiProvider';

export default function AuditList() {
  const api = useApi();
  const user = useCurrentUser();
  const [trails, setTrails] = useState([]);
  const [total, setTotal] = useState(0);
  const [scope, setScope] = useState('');
  const [scopeNote, setScopeNote] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(30);
  const [filter, setFilter] = useState({
    requisition_id: '', action: '', operator_id: '',
    startDate: '', endDate: '',
  });
  const [loading, setLoading] = useState(false);

  const fetchTrails = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (filter.requisition_id) params.set('requisition_id', filter.requisition_id);
      if (filter.action) params.set('action', filter.action);
      if (filter.operator_id) params.set('operator_id', filter.operator_id);
      if (filter.startDate) params.set('startDate', filter.startDate);
      if (filter.endDate) params.set('endDate', filter.endDate);
      const res = await api(`/audit?${params}`);
      setTrails(res.list || []);
      setTotal(res.total || 0);
      setScope(res.scope || '');
      setScopeNote(res.scope_note || '');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [api, page, pageSize, filter, user]);

  useEffect(() => { if (user) { fetchTrails(); } }, [fetchTrails, user]);

  const actions = ['创建', '提交', '处理', '复核通过', '复核驳回', '退回', '重新提交', '上传附件'];
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const inputStyle = {
    padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: '6px',
    fontSize: '13px', boxSizing: 'border-box',
  };

  const labelStyle = { display: 'block', fontSize: '12px', color: '#64748b', marginBottom: '3px' };

  return (
    <div>
      <div style={{ marginBottom: '16px' }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#1e293b', margin: 0 }}>审计轨迹</h3>
        <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 8px 0' }}>
          当前用户：{user?.name || '未登录'}（{user?.role || '-'}）
        </p>
        {scopeNote && (
          <div style={{ padding: '6px 12px', backgroundColor: '#ede9fe', color: '#5b21b6', borderRadius: '6px', fontSize: '12px' }}>
            🔒 岗位自动范围：{scopeNote}（共 {total} 条）
          </div>
        )}
      </div>
      <div style={{ backgroundColor: '#fff', borderRadius: '8px', padding: '16px 20px', marginBottom: '16px', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <label style={labelStyle}>领用单ID/单号</label>
            <input style={inputStyle} value={filter.requisition_id} onChange={e => { setFilter(f => ({ ...f, requisition_id: e.target.value })); setPage(1); }} placeholder="ID或单号" />
          </div>
          <div>
            <label style={labelStyle}>操作类型</label>
            <select style={inputStyle} value={filter.action} onChange={e => { setFilter(f => ({ ...f, action: e.target.value })); setPage(1); }}>
              <option value="">全部</option>
              {actions.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label style={labelStyle}>操作人</label>
            <select style={inputStyle} value={filter.operator_id} onChange={e => { setFilter(f => ({ ...f, operator_id: e.target.value })); setPage(1); }}>
              <option value="">全部</option>
              {user?.role === '实验室主任' ? (
                <>
                  <option value="1">张收样</option>
                  <option value="2">李检测</option>
                  <option value="3">王主任</option>
                </>
              ) : (
                <option value={String(user?.id || '')}>{user?.name || '我'}</option>
              )}
            </select>
          </div>
          <div>
            <label style={labelStyle}>开始日期</label>
            <input style={inputStyle} type="date" value={filter.startDate} onChange={e => { setFilter(f => ({ ...f, startDate: e.target.value })); setPage(1); }} />
          </div>
          <div>
            <label style={labelStyle}>结束日期</label>
            <input style={inputStyle} type="date" value={filter.endDate} onChange={e => { setFilter(f => ({ ...f, endDate: e.target.value })); setPage(1); }} />
          </div>
          <button onClick={() => { setFilter({ requisition_id: '', action: '', operator_id: '', startDate: '', endDate: '' }); setPage(1); }} style={{
            padding: '6px 14px', border: '1px solid #d1d5db', borderRadius: '6px',
            backgroundColor: '#fff', cursor: 'pointer', fontSize: '13px',
          }}>重置</button>
          <div style={{ marginLeft: 'auto', fontSize: '13px', color: '#64748b' }}>共 {total} 条</div>
        </div>
      </div>

      <div style={{ backgroundColor: '#fff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0', minHeight: '400px' }}>
        {loading ? <p style={{ color: '#94a3b8', textAlign: 'center', padding: '40px' }}>加载中...</p> :
          trails.length === 0 ? <p style={{ color: '#94a3b8', textAlign: 'center', padding: '40px' }}>暂无审计记录</p> :
            (
              <>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                      <th style={{ padding: '10px', textAlign: 'left' }}>时间</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>领用单</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>操作</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>状态变更</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>操作人</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>备注 / 原因</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trails.map((t, i) => (
                      <tr key={t.id || i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px', whiteSpace: 'nowrap', color: '#64748b', fontSize: '13px' }}>{t.created_at}</td>
                        <td style={{ padding: '10px' }}>
                          <a href={`/requisitions/${t.requisition_id}`} style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 500 }}>
                            {t.order_no || `#${t.requisition_id}`}
                          </a>
                        </td>
                        <td style={{ padding: '10px' }}>
                          <span style={{
                            padding: '2px 10px', borderRadius: '10px', fontSize: '12px',
                            backgroundColor: ['复核通过'].includes(t.action) ? '#dcfce7' :
                              ['复核驳回', '退回'].includes(t.action) ? '#fee2e2' : '#dbeafe',
                            color: ['复核通过'].includes(t.action) ? '#166534' :
                              ['复核驳回', '退回'].includes(t.action) ? '#991b1b' : '#1e40af',
                          }}>{t.action}</span>
                        </td>
                        <td style={{ padding: '10px' }}>
                          {t.from_status && t.to_status ? (
                            <span style={{ fontSize: '13px' }}>
                              <span style={{ color: '#64748b' }}>{t.from_status}</span>
                              <span style={{ color: '#94a3b8', margin: '0 6px' }}>→</span>
                              <span style={{ color: '#1e293b', fontWeight: 500 }}>{t.to_status}</span>
                            </span>
                          ) : <span style={{ color: '#94a3b8' }}>-</span>}
                        </td>
                        <td style={{ padding: '10px' }}>{t.operator_name || '-'}</td>
                        <td style={{ padding: '10px', maxWidth: '320px', color: '#64748b' }}>
                          {t.remark || t.return_reason || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {totalPages > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginTop: '20px' }}>
                    <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} style={{
                      padding: '4px 12px', border: '1px solid #d1d5db', borderRadius: '4px',
                      backgroundColor: '#fff', cursor: page === 1 ? 'not-allowed' : 'pointer', fontSize: '13px',
                    }}>上一页</button>
                    <span style={{ padding: '4px 12px', fontSize: '13px', color: '#475569' }}>{page} / {totalPages}</span>
                    <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} style={{
                      padding: '4px 12px', border: '1px solid #d1d5db', borderRadius: '4px',
                      backgroundColor: '#fff', cursor: page === totalPages ? 'not-allowed' : 'pointer', fontSize: '13px',
                    }}>下一页</button>
                  </div>
                )}
              </>
            )}
      </div>
    </div>
  );
}
