import { useState, useEffect, useCallback, useMemo } from 'react';
import { useApi, useCurrentUser } from './ApiProvider';
import StatusBadge from './StatusBadge';
import PriorityBadge from './PriorityBadge';
import FilterBar from './FilterBar';
import Pagination from './Pagination';
import RequisitionForm from './RequisitionForm';
import Modal from './Modal';

export default function RequisitionList() {
  const api = useApi();
  const user = useCurrentUser();
  const [data, setData] = useState({ list: [], total: 0, scope: '', scope_note: '' });
  const [filters, setFilters] = useState({ status: '', priority: '', keyword: '' });
  const [quickTab, setQuickTab] = useState('my_queue');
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

  const roleDefaultTab = useMemo(() => {
    if (!user) return 'all';
    return 'my_queue';
  }, [user]);

  useEffect(() => { setQuickTab(roleDefaultTab); }, [roleDefaultTab]);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (quickTab === 'my_queue') {
        if (user.role === '实验室主任') params.set('status', '待复核');
      }
      if (quickTab === 'pending_submit') params.set('status', '待提交');
      if (quickTab === 'returned') params.set('status', '已退回');
      if (quickTab === 'resubmit') params.set('status', '重新提交');
      if (quickTab === 'in_progress') params.set('status', '处理中');
      if (quickTab === 'pending_review') params.set('status', '待复核');
      if (quickTab === 'done') params.set('status', '已完成');
      if (filters.status && quickTab === 'all') params.set('status', filters.status);
      if (filters.priority) params.set('priority', filters.priority);
      if (filters.keyword) params.set('keyword', filters.keyword);
      const res = await api(`/requisitions?${params}`);
      setData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [api, page, filters, quickTab, user]);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await api('/users');
      setUsers(res.list || []);
    } catch (e) {
      console.error(e);
    }
  }, [api]);

  useEffect(() => { if (user) { fetchData(); fetchUsers(); } }, [fetchData, fetchUsers, user]);

  const resetForm = () => {
    setRemark(''); setReturnReason(''); setProcessingResult(''); setHandlerId('');
  };

  const handleAction = async (action, id) => {
    try {
      let path = '';
      let body = {};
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

  const canShowAction = (item, role, uid) => {
    if (!uid) return false;
    if (role === '收样员') {
      if (item.applicant_id !== uid) return false;
      if (['待提交', '重新提交'].includes(item.status)) return ['submit'];
      if (item.status === '已退回') return ['resubmit'];
      if (item.status === '待提交' && item.return_reason) return ['resubmit'];
      return [];
    }
    if (role === '检测工程师') {
      if (item.current_handler_id !== uid) return [];
      if (item.status === '处理中') return ['process', 'return'];
      return [];
    }
    if (role === '实验室主任') {
      if (item.status === '待复核') return ['approve', 'reject', 'return'];
      return [];
    }
    return [];
  };

  const getActions = (item) => {
    if (!user) return [];
    const actions = [];
    const allowed = canShowAction(item, user.role, user.id);
    if (allowed.includes('submit')) actions.push({ label: '提交', action: 'submit', color: '#2563eb' });
    if (allowed.includes('process')) actions.push({ label: '处理完成', action: 'process', color: '#16a34a' });
    if (allowed.includes('approve')) actions.push({ label: '审批通过', action: 'approve', color: '#16a34a' });
    if (allowed.includes('reject')) actions.push({ label: '审批驳回', action: 'reject', color: '#dc2626' });
    if (allowed.includes('return')) actions.push({ label: '退回', action: 'return', color: '#ea580c' });
    if (allowed.includes('resubmit')) actions.push({ label: '重新提交', action: 'resubmit', color: '#7c3aed' });
    return actions;
  };

  const exceptionTags = (item) => {
    const tags = [];
    if (item.exception_tag) tags.push(item.exception_tag);
    if (item.status === '待复核') tags.push('待复核');
    if (item.safety_review_status === '未复核' && item.status !== '已完成') tags.push('待安全复核');
    if (!item.inventory_deducted && !['待提交', '已退回', '已完成'].includes(item.status)) tags.push('待扣库存');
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

  const queueTabs = (() => {
    if (!user) return [{ key: 'all', label: '全部' }];
    if (user.role === '收样员') {
      return [
        { key: 'my_queue', label: '我的队列' },
        { key: 'pending_submit', label: '待提交' },
        { key: 'returned', label: '已退回' },
        { key: 'resubmit', label: '重新提交' },
        { key: 'all', label: '全部' },
      ];
    }
    if (user.role === '检测工程师') {
      return [
        { key: 'my_queue', label: '处理中队列' },
        { key: 'in_progress', label: '处理中' },
        { key: 'done', label: '已完成' },
        { key: 'all', label: '全部' },
      ];
    }
    if (user.role === '实验室主任') {
      return [
        { key: 'my_queue', label: '待复核队列' },
        { key: 'pending_review', label: '待复核' },
        { key: 'done', label: '已完成' },
        { key: 'returned', label: '已退回' },
        { key: 'all', label: '全部' },
      ];
    }
    return [{ key: 'all', label: '全部' }];
  })();

  const queueName = (() => {
    if (!user) return '领用单列表';
    if (user.role === '收样员') return '收样员 · 初始队列';
    if (user.role === '检测工程师') return '检测工程师 · 处理中队列';
    if (user.role === '实验室主任') return '实验室主任 · 复核队列';
    return '领用单列表';
  })();

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '12px' }}>
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#1e293b', margin: 0 }}>{queueName}</h3>
          <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0' }}>
            当前用户：{user?.name || '未登录'}（{user?.role || '-'}）
            {quickTab !== 'all' && user && <span> · 筛选范围：{queueTabs.find(t => t.key === quickTab)?.label || quickTab}</span>}
          </p>
          {data.scope_note && (
            <div style={{ marginTop: '8px', padding: '6px 12px', backgroundColor: '#ede9fe', color: '#5b21b6', borderRadius: '6px', fontSize: '12px' }}>
              🔒 岗位自动范围：{data.scope_note}（共 {data.total} 条）
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
          {user?.role === '收样员' && (
            <button onClick={() => setShowForm(true)} style={{
              padding: '8px 16px', backgroundColor: '#2563eb', color: '#fff', border: 'none',
              borderRadius: '6px', cursor: 'pointer', fontSize: '14px', fontWeight: 500,
            }}>+ 新建领用单</button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', flexWrap: 'wrap' }}>
        {queueTabs.map(tab => (
          <button key={tab.key} onClick={() => { setQuickTab(tab.key); setPage(1); }} style={{
            padding: '6px 14px',
            border: quickTab === tab.key ? '1px solid #2563eb' : '1px solid #d1d5db',
            borderRadius: '16px',
            backgroundColor: quickTab === tab.key ? '#2563eb' : '#fff',
            color: quickTab === tab.key ? '#fff' : '#475569',
            fontSize: '13px',
            cursor: 'pointer',
            fontWeight: quickTab === tab.key ? 600 : 400,
          }}>{tab.label}</button>
        ))}
      </div>

      {quickTab === 'all' && (
        <FilterBar filters={filters} onFilterChange={f => { setFilters(f); setPage(1); }} />
      )}

      <div style={{ backgroundColor: '#fff', borderRadius: '8px', padding: '12px', border: '1px solid #e2e8f0' }}>
        {loading ? <p style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>加载中...</p> :
          data.list.length === 0 ? <p style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>暂无数据</p> :
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>单号 / 试剂</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>责任人</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>优先级</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>截止时间</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>当前处理人</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>状态</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>异常标签</th>
                    <th style={{ padding: '10px 8px', textAlign: 'left' }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {data.list.map(item => (
                    <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px 8px' }}>
                        <a href={`/requisitions/${item.id}`} style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 600 }}>{item.order_no}</a>
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>{item.reagent_name} · {item.reagent_spec} × {item.quantity}{item.unit}</div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>{item.responsible_person || item.applicant_name || '-'}</td>
                      <td style={{ padding: '10px 8px' }}><PriorityBadge priority={item.priority} /></td>
                      <td style={{ padding: '10px 8px', whiteSpace: 'nowrap', color: '#475569' }}>{item.deadline || '-'}</td>
                      <td style={{ padding: '10px 8px' }}>{item.current_handler_name || item.applicant_name || '-'}</td>
                      <td style={{ padding: '10px 8px' }}><StatusBadge status={item.status} /></td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          {exceptionTags(item).map((tag, i) => {
                            const { bg, color } = tagColor(tag);
                            return <span key={i} style={{ padding: '2px 8px', borderRadius: '8px', fontSize: '11px', backgroundColor: bg, color }}>{tag}</span>;
                          })}
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>
                        <a href={`/requisitions/${item.id}`} style={{ color: '#2563eb', textDecoration: 'none', fontSize: '13px', marginRight: '8px' }}>详情</a>
                        {getActions(item).map(a => (
                          <button key={a.action} onClick={() => openActionModal(item, a.action)} style={{
                            padding: '3px 10px', marginRight: '4px', border: 'none', borderRadius: '4px',
                            backgroundColor: a.color, color: '#fff', cursor: 'pointer', fontSize: '12px',
                          }}>{a.label}</button>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        }
      </div>

      <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '13px', color: '#64748b' }}>共 {data.total} 条</span>
        {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />}
      </div>

      <RequisitionForm open={showForm} onClose={() => setShowForm(false)} onSaved={fetchData} />

      {actionModal && (
        <Modal open onClose={() => setActionModal(null)} title={`${getActions(actionModal.item).find(a => a.action === actionModal.action)?.label} - ${actionModal.item.order_no}`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {(actionModal.action === 'submit') && (
              <div>
                <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px', fontWeight: 500 }}>指定处理工程师 *</label>
                <select value={handlerId} onChange={e => setHandlerId(e.target.value)} style={{
                  width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px', boxSizing: 'border-box',
                }}>
                  <option value="">请选择处理工程师</option>
                  {engineers.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
            )}
            {(actionModal.action === 'process') && (
              <div>
                <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px', fontWeight: 500 }}>处理结果 *</label>
                <textarea value={processingResult} onChange={e => setProcessingResult(e.target.value)} rows={4} style={{
                  width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px',
                  boxSizing: 'border-box', resize: 'vertical',
                }} placeholder="请填写处理结果..." />
              </div>
            )}
            {['reject', 'return'].includes(actionModal.action) && (
              <div>
                <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px', fontWeight: 500 }}>退回原因 *</label>
                <textarea value={returnReason} onChange={e => setReturnReason(e.target.value)} rows={3} style={{
                  width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px',
                  boxSizing: 'border-box', resize: 'vertical',
                }} placeholder="请填写退回原因..." />
              </div>
            )}
            {!['submit', 'resubmit'].includes(actionModal.action) && (
              <div>
                <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px', fontWeight: 500 }}>备注</label>
                <textarea value={remark} onChange={e => setRemark(e.target.value)} rows={2} style={{
                  width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px',
                  boxSizing: 'border-box', resize: 'vertical',
                }} placeholder="可选，备注..." />
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button onClick={() => setActionModal(null)} style={{
                padding: '8px 20px', border: '1px solid #d1d5db', borderRadius: '6px',
                backgroundColor: '#fff', cursor: 'pointer', fontSize: '14px',
              }}>取消</button>
              <button onClick={() => handleAction(actionModal.action, actionModal.item.id)} style={{
                padding: '8px 20px', border: 'none', borderRadius: '6px',
                backgroundColor: getActions(actionModal.item).find(a => a.action === actionModal.action)?.color || '#2563eb',
                color: '#fff', cursor: 'pointer', fontSize: '14px', fontWeight: 500,
              }}>确认</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
