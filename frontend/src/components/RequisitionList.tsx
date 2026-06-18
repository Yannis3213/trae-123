import { useState, useEffect, useCallback } from 'react';
import { useApi } from './ApiProvider';
import StatusBadge from './StatusBadge';
import PriorityBadge from './PriorityBadge';
import FilterBar from './FilterBar';
import Pagination from './Pagination';
import RequisitionForm from './RequisitionForm';
import Modal from './Modal';

export default function RequisitionList() {
  const api = useApi();
  const [data, setData] = useState({ list: [], total: 0 });
  const [filters, setFilters] = useState({ status: '', priority: '', keyword: '' });
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [actionModal, setActionModal] = useState(null);
  const [remark, setRemark] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [processingResult, setProcessingResult] = useState('');
  const [handlerId, setHandlerId] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const pageSize = 10;

  const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('currentUser') || 'null') : null;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (filters.status) params.set('status', filters.status);
      if (filters.priority) params.set('priority', filters.priority);
      if (filters.keyword) params.set('keyword', filters.keyword);
      const res = await api(`/requisitions?${params}`);
      setData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [api, page, filters]);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await api('/users');
      setUsers(res.list || []);
    } catch (e) {
      console.error(e);
    }
  }, [api]);

  useEffect(() => { fetchData(); fetchUsers(); }, [fetchData, fetchUsers]);

  const resetForm = () => {
    setRemark(''); setReturnReason(''); setProcessingResult(''); setHandlerId('');
  };

  const handleAction = async (action, id) => {
    try {
      let path = '';
      let body: any = {};
      if (action === 'submit') {
        if (!handlerId) { alert('请选择处理工程师'); return; }
        path = `/requisitions/${id}/submit`;
        body = { current_handler_id: Number(handlerId) };
      } else if (action === 'process') {
        if (!processingResult) { alert('请填写处理结果'); return; }
        path = `/requisitions/${id}/process`;
        body = { processing_result: processingResult };
      } else if (action === 'approve') {
        path = `/requisitions/${id}/review`;
        body = { action: 'approve', remark };
      } else if (action === 'reject') {
        if (!returnReason) { alert('请填写退回原因'); return; }
        path = `/requisitions/${id}/review`;
        body = { action: 'reject', return_reason: returnReason, remark };
      } else if (action === 'return') {
        if (!returnReason) { alert('请填写退回原因'); return; }
        path = `/requisitions/${id}/return`;
        body = { return_reason: returnReason, remark };
      } else if (action === 'resubmit') {
        path = `/requisitions/${id}/resubmit`;
        body = { remark };
      }
      await api(path, { method: 'POST', body: JSON.stringify(body) });
      setActionModal(null);
      resetForm();
      fetchData();
    } catch (e) {
      alert(e.message);
    }
  };

  const openActionModal = (item, action) => {
    resetForm();
    setActionModal({ item, action });
  };

  const getActions = (item) => {
    const actions = [];
    if (!user) return actions;
    if (user.role === '收样员') {
      if (item.status === '待提交') actions.push({ label: '提交', action: 'submit', color: '#2563eb' });
      if (item.status === '重新提交') actions.push({ label: '提交', action: 'submit', color: '#2563eb' });
      if (item.status === '已退回') actions.push({ label: '重新提交', action: 'resubmit', color: '#7c3aed' });
    }
    if (user.role === '检测工程师') {
      if (item.status === '处理中') {
        actions.push({ label: '处理完成', action: 'process', color: '#16a34a' });
        actions.push({ label: '退回', action: 'return', color: '#dc2626' });
      }
    }
    if (user.role === '实验室主任') {
      if (item.status === '待复核') {
        actions.push({ label: '审批通过', action: 'approve', color: '#16a34a' });
        actions.push({ label: '审批驳回', action: 'reject', color: '#dc2626' });
        actions.push({ label: '退回处理', action: 'return', color: '#ea580c' });
      }
    }
    return actions;
  };

  const exceptionTags = (item) => {
    const tags = [];
    if (item.exception_tag) tags.push(item.exception_tag);
    if (item.status === '待复核') tags.push('待复核');
    if (item.safety_review_status === '未复核' && item.status !== '已完成') tags.push('待安全复核');
    if (!item.inventory_deducted && item.status !== '待提交' && item.status !== '已退回' && item.status !== '已完成') tags.push('待扣库存');
    const now = new Date();
    if (item.deadline && new Date(item.deadline) < now && item.status !== '已完成') tags.push('已逾期');
    return [...new Set(tags)];
  };

  const tagColor = (tag) => {
    if (tag === '库存不足' || tag === '待扣库存') return { bg: '#fee2e2', color: '#991b1b' };
    if (tag === '待复核' || tag === '待安全复核') return { bg: '#fef3c7', color: '#92400e' };
    if (tag === '已逾期') return { bg: '#fee2e2', color: '#dc2626' };
    return { bg: '#f1f5f9', color: '#475569' };
  };

  const totalPages = Math.max(1, Math.ceil(data.total / pageSize));
  const engineers = users.filter(u => u.role === '检测工程师');

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <FilterBar filters={filters} onFilterChange={f => { setFilters(f); setPage(1); }} />
        <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
          <button onClick={() => setShowForm(true)} style={{
            padding: '8px 16px', backgroundColor: '#2563eb', color: '#fff', border: 'none',
            borderRadius: '6px', cursor: 'pointer', fontSize: '14px', whiteSpace: 'nowrap',
          }}>新建领用单</button>
          <a href="/batch" style={{
            padding: '8px 16px', backgroundColor: '#475569', color: '#fff', border: 'none',
            borderRadius: '6px', cursor: 'pointer', fontSize: '14px', textDecoration: 'none', whiteSpace: 'nowrap',
          }}>批量导入</a>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
              {['序号','领用单号','试剂名称','规格','数量','申请人','责任人','优先级','截止时间','当前处理人','状态','异常标签','操作'].map(h => (
                <th key={h} style={{ padding: '10px 8px', textAlign: 'left', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={13} style={{ textAlign: 'center', padding: '32px', color: '#94a3b8' }}>加载中...</td></tr>
            ) : data.list.length === 0 ? (
              <tr><td colSpan={13} style={{ textAlign: 'center', padding: '32px', color: '#94a3b8' }}>暂无数据</td></tr>
            ) : data.list.map((item, idx) => {
              const tags = exceptionTags(item);
              const actions = getActions(item);
              return (
                <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9', transition: 'background-color 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.backgroundColor = '#f8fafc'}
                  onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                  <td style={{ padding: '10px 8px' }}>{(page - 1) * pageSize + idx + 1}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <a href={`/requisitions/${item.id}`} style={{ color: '#2563eb', textDecoration: 'none' }}>{item.order_no}</a>
                  </td>
                  <td style={{ padding: '10px 8px' }}>{item.reagent_name}</td>
                  <td style={{ padding: '10px 8px' }}>{item.reagent_spec || '-'}</td>
                  <td style={{ padding: '10px 8px' }}>{item.quantity}{item.unit || ''}</td>
                  <td style={{ padding: '10px 8px' }}>{item.applicant_name || '-'}</td>
                  <td style={{ padding: '10px 8px' }}>{item.responsible_person || '-'}</td>
                  <td style={{ padding: '10px 8px' }}><PriorityBadge priority={item.priority} /></td>
                  <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>{item.deadline ? item.deadline.slice(0, 10) : '-'}</td>
                  <td style={{ padding: '10px 8px' }}>{item.current_handler_name || '-'}</td>
                  <td style={{ padding: '10px 8px' }}><StatusBadge status={item.status} /></td>
                  <td style={{ padding: '10px 8px' }}>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {tags.map(t => {
                        const c = tagColor(t);
                        return <span key={t} style={{ padding: '1px 6px', borderRadius: '8px', fontSize: '11px', backgroundColor: c.bg, color: c.color }}>{t}</span>;
                      })}
                    </div>
                  </td>
                  <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {actions.map(a => (
                        <button key={a.action} onClick={() => openActionModal(item, a)} style={{
                          padding: '3px 8px', fontSize: '12px', border: 'none', borderRadius: '4px',
                          backgroundColor: a.color + '18', color: a.color, cursor: 'pointer',
                        }}>{a.label}</button>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />

      <RequisitionForm open={showForm} onClose={() => setShowForm(false)} onSaved={fetchData} />

      <Modal open={!!actionModal} onClose={() => { setActionModal(null); resetForm(); }}
        title={actionModal?.action?.label || ''}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ margin: 0, fontSize: '14px', color: '#475569' }}>
            确认对领用单 <strong>{actionModal?.item?.order_no}</strong> 执行 <strong>{actionModal?.action?.label}</strong> 操作？
          </p>
          {actionModal?.action?.action === 'submit' && (
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>指定处理工程师 *</label>
              <select value={handlerId} onChange={e => setHandlerId(e.target.value)} style={{
                width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px',
                fontSize: '14px', boxSizing: 'border-box',
              }}>
                <option value="">请选择</option>
                {engineers.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
          )}
          {actionModal?.action?.action === 'process' && (
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>处理结果 *</label>
              <textarea value={processingResult} onChange={e => setProcessingResult(e.target.value)} style={{
                width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px',
                fontSize: '14px', boxSizing: 'border-box', minHeight: '60px', resize: 'vertical',
              }} />
            </div>
          )}
          {(actionModal?.action?.action === 'reject' || actionModal?.action?.action === 'return') && (
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>退回原因 *</label>
              <textarea value={returnReason} onChange={e => setReturnReason(e.target.value)} style={{
                width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px',
                fontSize: '14px', boxSizing: 'border-box', minHeight: '60px', resize: 'vertical',
              }} />
            </div>
          )}
          <div>
            <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>备注</label>
            <textarea value={remark} onChange={e => setRemark(e.target.value)} style={{
              width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px',
              fontSize: '14px', boxSizing: 'border-box', minHeight: '60px', resize: 'vertical',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button onClick={() => { setActionModal(null); resetForm(); }} style={{
              padding: '8px 20px', border: '1px solid #d1d5db', borderRadius: '6px', backgroundColor: '#fff', cursor: 'pointer', fontSize: '14px',
            }}>取消</button>
            <button onClick={() => handleAction(actionModal.action.action, actionModal.item.id)} style={{
              padding: '8px 20px', border: 'none', borderRadius: '6px', backgroundColor: actionModal?.action?.color || '#2563eb',
              color: '#fff', cursor: 'pointer', fontSize: '14px',
            }}>确认</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
