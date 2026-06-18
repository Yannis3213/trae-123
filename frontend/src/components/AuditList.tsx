import { useState, useEffect, useCallback } from 'react';
import { useApi } from './ApiProvider';
import Pagination from './Pagination';

export default function AuditList() {
  const api = useApi();
  const [trails, setTrails] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ action_type: '', requisition_id: '', date_from: '', date_to: '' });
  const pageSize = 15;

  const fetchData = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
      if (filters.action_type) params.set('action', filters.action_type);
      if (filters.requisition_id) params.set('requisition_id', filters.requisition_id);
      if (filters.date_from) params.set('date_from', filters.date_from);
      if (filters.date_to) params.set('date_to', filters.date_to);
      const res = await api(`/audit-trail?${params}`);
      setTrails(res.items || res || []);
      setTotal(res.total || 0);
    } catch (e) {
      console.error(e);
    }
  }, [api, page, filters]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const inputStyle = {
    padding: '6px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px',
    backgroundColor: '#fff', color: '#374151',
  };

  const sectionStyle = { backgroundColor: '#fff', borderRadius: '8px', padding: '20px', border: '1px solid #e2e8f0' };

  return (
    <div>
      <div style={{ ...sectionStyle, marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="date" style={inputStyle} value={filters.date_from} onChange={e => { setFilters(f => ({ ...f, date_from: e.target.value })); setPage(1); }} />
          <span style={{ color: '#94a3b8' }}>至</span>
          <input type="date" style={inputStyle} value={filters.date_to} onChange={e => { setFilters(f => ({ ...f, date_to: e.target.value })); setPage(1); }} />
          <select style={inputStyle} value={filters.action_type} onChange={e => { setFilters(f => ({ ...f, action_type: e.target.value })); setPage(1); }}>
            <option value="">全部操作</option>
            <option value="submit">提交</option>
            <option value="process">处理</option>
            <option value="review">复核</option>
            <option value="approve">审批通过</option>
            <option value="reject">审批驳回</option>
            <option value="return">退回</option>
          </select>
          <input style={{ ...inputStyle, width: '140px' }} type="text" placeholder="领用单ID" value={filters.requisition_id}
            onChange={e => { setFilters(f => ({ ...f, requisition_id: e.target.value })); setPage(1); }} />
        </div>
      </div>

      <div style={sectionStyle}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
              {['时间','领用单ID','操作','状态变更','操作人','备注'].map(h => (
                <th key={h} style={{ padding: '10px 8px', textAlign: 'left', fontWeight: 600, color: '#475569' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trails.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: '32px', color: '#94a3b8' }}>暂无数据</td></tr>
            ) : trails.map((t, i) => (
              <tr key={t.id || i} style={{ borderBottom: '1px solid #f1f5f9' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = '#f8fafc'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>{t.created_at ? new Date(t.created_at).toLocaleString() : '-'}</td>
                <td style={{ padding: '10px 8px' }}>
                  <a href={`/requisitions/${t.requisition_id}`} style={{ color: '#2563eb', textDecoration: 'none' }}>{t.requisition_id}</a>
                </td>
                <td style={{ padding: '10px 8px' }}>{t.action || '-'}</td>
                <td style={{ padding: '10px 8px' }}>
                  {t.from_status && t.to_status ? `${t.from_status} → ${t.to_status}` : '-'}
                </td>
                <td style={{ padding: '10px 8px' }}>{t.operator_name || t.operator || '-'}</td>
                <td style={{ padding: '10px 8px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.remark || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination page={page} totalPages={Math.max(1, Math.ceil(total / pageSize))} onPageChange={setPage} />
      </div>
    </div>
  );
}
