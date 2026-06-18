import { useState, useEffect } from 'react';
import { useApi } from './ApiProvider';
import StatusBadge from './StatusBadge';
import PriorityBadge from './PriorityBadge';
import Modal from './Modal';

export default function RequisitionDetail({ id }) {
  const api = useApi();
  const [requisition, setRequisition] = useState(null);
  const [trails, setTrails] = useState([]);
  const [files, setFiles] = useState([]);
  const [actionModal, setActionModal] = useState(null);
  const [remark, setRemark] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [processingResult, setProcessingResult] = useState('');
  const [handlerId, setHandlerId] = useState('');
  const [users, setUsers] = useState([]);

  const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('currentUser') || 'null') : null;

  const fetchData = async () => {
    try {
      const res = await api(`/requisitions/${id}`);
      setRequisition(res.requisition);
      setTrails(res.auditTrails || []);
      setFiles(res.attachments || []);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await api('/users');
      setUsers(res.list || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => { fetchData(); fetchUsers(); }, [id]);

  const resetForm = () => {
    setRemark(''); setReturnReason(''); setProcessingResult(''); setHandlerId('');
  };

  const handleAction = async (action) => {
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

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      await api(`/requisitions/${id}/attach`, {
        method: 'POST',
        body: formData,
        headers: {},
      });
      fetchData();
    } catch (e) {
      alert(e.message);
    }
  };

  const canUpload = () => {
    if (!user || !requisition) return false;
    if (requisition.status === '已完成') return false;
    if (user.role === '收样员') return requisition.applicant_id === user.id;
    if (user.role === '检测工程师') return requisition.current_handler_id === user.id;
    if (user.role === '实验室主任') return true;
    return false;
  };

  const getActions = () => {
    if (!user || !requisition) return [];
    const actions = [];
    const r = requisition;
    if (user.role === '收样员' && r.applicant_id === user.id) {
      if (['待提交', '重新提交'].includes(r.status)) actions.push({ label: '提交', action: 'submit', color: '#2563eb' });
      if (r.status === '已退回') actions.push({ label: '重新提交', action: 'resubmit', color: '#7c3aed' });
      if (r.status === '待提交' && r.return_reason) actions.push({ label: '重新提交', action: 'resubmit', color: '#7c3aed' });
    }
    if (user.role === '检测工程师' && r.current_handler_id === user.id) {
      if (r.status === '处理中') {
        actions.push({ label: '处理完成', action: 'process', color: '#16a34a' });
        actions.push({ label: '退回', action: 'return', color: '#ea580c' });
      }
    }
    if (user.role === '实验室主任') {
      if (r.status === '待复核') {
        actions.push({ label: '审批通过', action: 'approve', color: '#16a34a' });
        actions.push({ label: '审批驳回', action: 'reject', color: '#dc2626' });
        actions.push({ label: '退回处理', action: 'return', color: '#ea580c' });
      }
    }
    return actions;
  };

  if (!requisition) return <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>加载中...</div>;

  const actions = getActions();
  const engineers = users.filter(u => u.role === '检测工程师');

  const sectionStyle = { backgroundColor: '#fff', borderRadius: '8px', padding: '20px', marginBottom: '16px', border: '1px solid #e2e8f0' };
  const sectionTitle = { fontSize: '16px', fontWeight: 600, color: '#1e293b', marginBottom: '14px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' };
  const rowStyle = { display: 'flex', gap: '24px', marginBottom: '10px' };
  const fieldLabel = { fontSize: '13px', color: '#64748b', minWidth: '80px' };
  const fieldValue = { fontSize: '14px', color: '#1e293b' };

  return (
    <div>
      <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <a href="/requisitions" style={{ color: '#2563eb', textDecoration: 'none', fontSize: '14px' }}>← 返回列表</a>
      </div>

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>基本信息</h3>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>领用单号:</span> <span style={fieldValue}>{requisition.order_no}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>试剂名称:</span> <span style={fieldValue}>{requisition.reagent_name}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>规格:</span> <span style={fieldValue}>{requisition.reagent_spec || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>数量:</span> <span style={fieldValue}>{requisition.quantity}{requisition.unit || ''}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>用途:</span> <span style={fieldValue}>{requisition.purpose || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>申请人:</span> <span style={fieldValue}>{requisition.applicant_name || '-'}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>责任人:</span> <span style={fieldValue}>{requisition.responsible_person || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>优先级:</span> <PriorityBadge priority={requisition.priority} /></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>截止时间:</span> <span style={fieldValue}>{requisition.deadline ? requisition.deadline.slice(0, 10) : '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>状态:</span> <StatusBadge status={requisition.status} /></div>
        </div>
        {requisition.exception_tag && (
          <div style={rowStyle}>
            <div style={{ flex: 1 }}><span style={fieldLabel}>异常标签:</span> <span style={{ padding: '2px 10px', borderRadius: '10px', fontSize: '12px', backgroundColor: '#fee2e2', color: '#991b1b' }}>{requisition.exception_tag}</span></div>
          </div>
        )}
      </div>

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>处理信息</h3>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>当前处理人:</span> <span style={fieldValue}>{requisition.current_handler_name || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>处理结果:</span> <span style={fieldValue}>{requisition.processing_result || '-'}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>安全复核状态:</span> <span style={fieldValue}>{requisition.safety_review_status || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>安全复核人:</span> <span style={fieldValue}>{requisition.safety_reviewer_name || '-'}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>安全复核时间:</span> <span style={fieldValue}>{requisition.safety_review_at || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>库存扣减:</span> <span style={{ ...fieldValue, color: requisition.inventory_deducted ? '#16a34a' : '#94a3b8' }}>{requisition.inventory_deducted ? `已扣减 (${requisition.inventory_deduct_at || ''})` : '未扣减'}</span></div>
        </div>
      </div>

      {requisition.status === '已退回' && requisition.return_reason && (
        <div style={sectionStyle}>
          <h3 style={sectionTitle}>退回原因</h3>
          <p style={{ fontSize: '14px', color: '#991b1b', margin: 0, padding: '10px 14px', backgroundColor: '#fef2f2', borderRadius: '6px' }}>{requisition.return_reason}</p>
        </div>
      )}

      {requisition.audit_remark && (
        <div style={sectionStyle}>
          <h3 style={sectionTitle}>审计备注</h3>
          <p style={{ fontSize: '14px', color: '#475569', margin: 0 }}>{requisition.audit_remark}</p>
        </div>
      )}

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>附件</h3>
        {files.length === 0 ? (
          <p style={{ fontSize: '14px', color: '#94a3b8', margin: '0 0 12px' }}>暂无附件</p>
        ) : (
          <div style={{ marginBottom: '12px' }}>
            {files.map((f, i) => (
              <div key={f.id || i} style={{ padding: '8px 12px', fontSize: '14px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#2563eb' }}>{f.filename}</span>
                <span style={{ fontSize: '12px', color: '#94a3b8' }}>{f.uploaded_at}</span>
              </div>
            ))}
          </div>
        )}
        {canUpload() && (
          <div>
            <input type="file" onChange={handleUpload} style={{ fontSize: '14px' }} />
          </div>
        )}
      </div>

      {actions.length > 0 && (
        <div style={{ ...sectionStyle, display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          {actions.map(a => (
            <button key={a.action} onClick={() => { resetForm(); setActionModal(a); }} style={{
              padding: '8px 20px', border: 'none', borderRadius: '6px',
              backgroundColor: a.color, color: '#fff', cursor: 'pointer', fontSize: '14px',
            }}>{a.label}</button>
          ))}
        </div>
      )}

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>审计轨迹</h3>
        {trails.length === 0 ? (
          <p style={{ fontSize: '14px', color: '#94a3b8', margin: 0 }}>暂无记录</p>
        ) : (
          <div style={{ position: 'relative', paddingLeft: '20px', borderLeft: '2px solid #e2e8f0' }}>
            {trails.map((t, i) => (
              <div key={t.id || i} style={{ position: 'relative', paddingBottom: '16px' }}>
                <div style={{
                  position: 'absolute', left: '-26px', top: '4px', width: '10px', height: '10px',
                  borderRadius: '50%', backgroundColor: '#2563eb', border: '2px solid #fff',
                }} />
                <div style={{ fontSize: '13px', color: '#64748b' }}>{t.created_at ? new Date(t.created_at).toLocaleString() : ''}</div>
                <div style={{ fontSize: '14px', color: '#1e293b', marginTop: '2px' }}>
                  <strong>{t.operator_name || '-'}</strong> 执行 <strong>{t.action || '-'}</strong>
                  {t.from_status && t.to_status && <span style={{ color: '#475569' }}> ({t.from_status} → {t.to_status})</span>}
                </div>
                {t.remark && <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>{t.remark}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!actionModal} onClose={() => { setActionModal(null); resetForm(); }}
        title={actionModal?.label || ''}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ margin: 0, fontSize: '14px', color: '#475569' }}>
            对领用单 <strong>{requisition.order_no}</strong> 执行 <strong>{actionModal?.label}</strong> 操作
          </p>
          {actionModal?.action === 'submit' && (
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>指定处理工程师 *</label>
              <select value={handlerId} onChange={e => setHandlerId(e.target.value)} style={{
                width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '14px',
              }}>
                <option value="">请选择</option>
                {engineers.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
          )}
          {actionModal?.action === 'process' && (
            <div>
              <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>处理结果 *</label>
              <textarea value={processingResult} onChange={e => setProcessingResult(e.target.value)} style={{
                width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px',
                fontSize: '14px', boxSizing: 'border-box', minHeight: '60px', resize: 'vertical',
              }} />
            </div>
          )}
          {(actionModal?.action === 'reject' || actionModal?.action === 'return') && (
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
            <button onClick={() => handleAction(actionModal.action)} style={{
              padding: '8px 20px', border: 'none', borderRadius: '6px', backgroundColor: actionModal?.color || '#2563eb',
              color: '#fff', cursor: 'pointer', fontSize: '14px',
            }}>确认</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
