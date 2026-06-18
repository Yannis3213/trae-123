import { useState, useEffect } from 'react';
import { useApi } from './ApiProvider';
import StatusBadge from './StatusBadge';
import PriorityBadge from './PriorityBadge';
import Modal from './Modal';

export default function RequisitionDetail({ id }) {
  const api = useApi();
  const [item, setItem] = useState(null);
  const [trails, setTrails] = useState([]);
  const [actionModal, setActionModal] = useState(null);
  const [remark, setRemark] = useState('');
  const [files, setFiles] = useState([]);

  const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('currentUser') || 'null') : null;

  const fetchData = async () => {
    try {
      const res = await api(`/requisitions/${id}`);
      setItem(res);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchTrails = async () => {
    try {
      const res = await api(`/audit-trail?requisition_id=${id}`);
      setTrails(res.items || res || []);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchFiles = async () => {
    try {
      const res = await api(`/requisitions/${id}/attachments`);
      setFiles(res.items || res || []);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => { fetchData(); fetchTrails(); fetchFiles(); }, [id]);

  const handleAction = async (action) => {
    try {
      const body: any = { action };
      if (remark) body.remark = remark;
      await api(`/requisitions/${id}/action`, { method: 'POST', body: JSON.stringify(body) });
      setActionModal(null);
      setRemark('');
      fetchData();
      fetchTrails();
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
      await api(`/requisitions/${id}/attachments`, {
        method: 'POST',
        body: formData,
        headers: {},
      });
      fetchFiles();
    } catch (e) {
      alert(e.message);
    }
  };

  const getActions = () => {
    if (!user || !item) return [];
    const actions = [];
    if (user.role === '收样员') {
      if (item.status === '待提交') actions.push({ label: '提交', action: 'submit', color: '#2563eb' });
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
        actions.push({ label: '退回处理', action: 'return_to_process', color: '#ea580c' });
      }
    }
    return actions;
  };

  if (!item) return <div style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>加载中...</div>;

  const actions = getActions();

  const sectionStyle = { backgroundColor: '#fff', borderRadius: '8px', padding: '20px', marginBottom: '16px', border: '1px solid #e2e8f0' };
  const sectionTitle = { fontSize: '16px', fontWeight: 600, color: '#1e293b', marginBottom: '14px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' };
  const rowStyle = { display: 'flex', gap: '24px', marginBottom: '10px' };
  const fieldLabel = { fontSize: '13px', color: '#64748b', minWidth: '80px' };
  const fieldValue = { fontSize: '14px', color: '#1e293b' };

  return (
    <div>
      <div style={sectionStyle}>
        <h3 style={sectionTitle}>基本信息</h3>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>领用单号:</span> <span style={fieldValue}>{item.order_no}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>试剂名称:</span> <span style={fieldValue}>{item.reagent_name}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>规格:</span> <span style={fieldValue}>{item.specification || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>数量:</span> <span style={fieldValue}>{item.quantity}{item.unit || ''}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>用途:</span> <span style={fieldValue}>{item.purpose || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>申请人:</span> <span style={fieldValue}>{item.applicant}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>责任人:</span> <span style={fieldValue}>{item.responsible_person || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>优先级:</span> <PriorityBadge priority={item.priority} /></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>截止时间:</span> <span style={fieldValue}>{item.deadline ? item.deadline.slice(0, 10) : '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>状态:</span> <StatusBadge status={item.status} /></div>
        </div>
      </div>

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>处理信息</h3>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>当前处理人:</span> <span style={fieldValue}>{item.current_handler || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>处理结果:</span> <span style={fieldValue}>{item.processing_result || '-'}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>安全审查:</span> <span style={fieldValue}>{item.safety_review_status || '-'}</span></div>
          <div style={{ flex: 1 }}><span style={fieldLabel}>安全审查人:</span> <span style={fieldValue}>{item.safety_reviewer || '-'}</span></div>
        </div>
        <div style={rowStyle}>
          <div style={{ flex: 1 }}><span style={fieldLabel}>库存扣减:</span> <span style={fieldValue}>{item.inventory_deducted ? '已扣减' : '未扣减'}</span></div>
        </div>
      </div>

      {item.status === '已退回' && item.return_reason && (
        <div style={sectionStyle}>
          <h3 style={sectionTitle}>退回原因</h3>
          <p style={{ fontSize: '14px', color: '#991b1b', margin: 0 }}>{item.return_reason}</p>
        </div>
      )}

      {item.audit_remark && (
        <div style={sectionStyle}>
          <h3 style={sectionTitle}>审核备注</h3>
          <p style={{ fontSize: '14px', color: '#475569', margin: 0 }}>{item.audit_remark}</p>
        </div>
      )}

      <div style={sectionStyle}>
        <h3 style={sectionTitle}>附件</h3>
        {files.length === 0 ? (
          <p style={{ fontSize: '14px', color: '#94a3b8', margin: '0 0 12px' }}>暂无附件</p>
        ) : (
          <div style={{ marginBottom: '12px' }}>
            {files.map((f, i) => (
              <div key={i} style={{ padding: '6px 0', fontSize: '14px', color: '#2563eb', borderBottom: '1px solid #f1f5f9' }}>
                {f.filename || f.name || `附件${i + 1}`}
              </div>
            ))}
          </div>
        )}
        <div>
          <input type="file" onChange={handleUpload} style={{ fontSize: '14px' }} />
        </div>
      </div>

      {actions.length > 0 && (
        <div style={{ ...sectionStyle, display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          {actions.map(a => (
            <button key={a.action} onClick={() => setActionModal(a)} style={{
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
              <div key={i} style={{ position: 'relative', paddingBottom: '16px' }}>
                <div style={{
                  position: 'absolute', left: '-26px', top: '4px', width: '10px', height: '10px',
                  borderRadius: '50%', backgroundColor: '#2563eb', border: '2px solid #fff',
                }} />
                <div style={{ fontSize: '13px', color: '#64748b' }}>{t.created_at ? new Date(t.created_at).toLocaleString() : ''}</div>
                <div style={{ fontSize: '14px', color: '#1e293b', marginTop: '2px' }}>
                  <strong>{t.operator_name || t.operator || '-'}</strong> 执行 <strong>{t.action || '-'}</strong>
                  {t.from_status && t.to_status && <span> ({t.from_status} → {t.to_status})</span>}
                </div>
                {t.remark && <div style={{ fontSize: '13px', color: '#64748b', marginTop: '2px' }}>{t.remark}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!actionModal} onClose={() => { setActionModal(null); setRemark(''); }}
        title={actionModal?.label || ''}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <p style={{ margin: 0, fontSize: '14px', color: '#475569' }}>
            确认执行 <strong>{actionModal?.label}</strong> 操作？
          </p>
          <div>
            <label style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '4px' }}>备注</label>
            <textarea value={remark} onChange={e => setRemark(e.target.value)} style={{
              width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: '6px',
              fontSize: '14px', boxSizing: 'border-box', minHeight: '60px', resize: 'vertical',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button onClick={() => { setActionModal(null); setRemark(''); }} style={{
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
