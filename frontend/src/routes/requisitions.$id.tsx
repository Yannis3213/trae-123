import { createRoute, useRouter, useParams } from '@tanstack/react-router';
import { Route as rootRoute } from './__root';
import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  Requisition,
  RequisitionItem,
  AuditLog,
  statusLabelMap,
  statusColorMap,
  roleLabelMap,
} from '../types';

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/requisitions/$id',
  component: RequisitionDetailPage,
});

type EvidenceType = 'requisition' | 'inventory' | 'exception';

function RequisitionDetailPage() {
  const { id } = useParams({ from: '/requisitions/$id' });
  const { user } = useAuth();
  const router = useRouter();
  const [requisition, setRequisition] = useState<Requisition | null>(null);
  const [loading, setLoading] = useState(true);
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('requisition');
  const [evidenceData, setEvidenceData] = useState<any>(null);
  const [showEvidence, setShowEvidence] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editItems, setEditItems] = useState<RequisitionItem[]>([]);
  const [editRemark, setEditRemark] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadRequisition();
  }, [id]);

  const loadRequisition = async () => {
    try {
      const data = await api.getRequisition(id);
      setRequisition(data as Requisition);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadEvidence = async (type: EvidenceType) => {
    try {
      const data = await api.getEvidence(id, type);
      setEvidenceData(data);
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleEvidenceClick = (type: EvidenceType) => {
    setEvidenceType(type);
    setShowEvidence(true);
    loadEvidence(type);
  };

  const handleSubmit = async () => {
    if (!confirm('确认提交核验？')) return;
    setActionLoading(true);
    try {
      await api.submitRequisition(id);
      await loadRequisition();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDoctorVerify = async (pass: boolean) => {
    const remark = prompt(pass ? '核验通过备注（可选）' : '核验失败原因');
    if (remark === null) return;
    setActionLoading(true);
    try {
      await api.doctorVerify(id, pass, remark);
      await loadRequisition();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDoctorReturn = async () => {
    const remark = prompt('退回补正原因');
    if (!remark) return;
    setActionLoading(true);
    try {
      await api.returnRequisition(id, remark);
      await loadRequisition();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSupervisorConfirm = async () => {
    if (!confirm('确认复核通过并扣减库存？')) return;
    setActionLoading(true);
    try {
      await api.supervisorConfirm(id);
      await loadRequisition();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSupervisorReturn = async () => {
    const remark = prompt('退回原因');
    if (!remark) return;
    setActionLoading(true);
    try {
      await api.returnRequisition(id, remark);
      await loadRequisition();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const openEditModal = () => {
    if (requisition?.items) {
      setEditItems([...requisition.items]);
      setEditRemark(requisition.remark || '');
      setShowEditModal(true);
    }
  };

  const handleSaveEdit = async () => {
    setActionLoading(true);
    try {
      await api.updateRequisition(id, {
        items: editItems.map((item) => ({
          id: item.id,
          requested_qty: item.requested_qty,
          remark: item.remark,
        })),
        remark: editRemark,
      });
      setShowEditModal(false);
      await loadRequisition();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const canEdit = user?.role === 'optometrist' && ['draft', 'returned_for_correction'].includes(requisition?.status || '');
  const canSubmit = user?.role === 'optometrist' && ['draft', 'returned_for_correction'].includes(requisition?.status || '');
  const canDoctorVerify = user?.role === 'doctor' && requisition?.status === 'pending_verification';
  const canSupervisorConfirm = user?.role === 'supervisor' && requisition?.status === 'doctor_verified';
  const canSupervisorReturn = user?.role === 'supervisor' && requisition?.status === 'doctor_verified';

  if (loading) {
    return <div>加载中...</div>;
  }

  if (error || !requisition) {
    return <div>加载失败: {error || '未知错误'}</div>;
  }

  return (
    <div>
      <div className="back-link" onClick={() => router.navigate({ to: '/dashboard' })}>
        ← 返回列表
      </div>

      <div className="detail-header">
        <h2>
          {requisition.requisition_no}
          <span
            className="status-badge"
            style={{
              marginLeft: 12,
              background: statusColorMap[requisition.status] + '20',
              color: statusColorMap[requisition.status],
              fontSize: 14,
              padding: '6px 14px',
            }}
          >
            {requisition.status_label}
          </span>
          {requisition.is_overdue && (
            <span className="overdue-badge" style={{ marginLeft: 8, fontSize: 13 }}>
              已逾期
            </span>
          )}
        </h2>
        <div className="detail-meta" style={{ marginTop: 16 }}>
          <div className="meta-item">
            <label>创建人</label>
            <div className="value">{requisition.creator_name}</div>
          </div>
          <div className="meta-item">
            <label>当前处理人</label>
            <div className="value">
              {requisition.current_handler ? roleLabelMap[requisition.current_handler] : '无'}
            </div>
          </div>
          <div className="meta-item">
            <label>版本</label>
            <div className="value">v{requisition.version}</div>
          </div>
          <div className="meta-item">
            <label>到期日期</label>
            <div className="value">{requisition.due_date || '-'}</div>
          </div>
          <div className="meta-item">
            <label>导入来源</label>
            <div className="value">{requisition.import_source || '手动创建'}</div>
          </div>
          <div className="meta-item">
            <label>导入批次</label>
            <div className="value">{requisition.import_batch_no || '-'}</div>
          </div>
          <div className="meta-item">
            <label>创建时间</label>
            <div className="value">{new Date(requisition.created_at).toLocaleString('zh-CN')}</div>
          </div>
          <div className="meta-item">
            <label>更新时间</label>
            <div className="value">{new Date(requisition.updated_at).toLocaleString('zh-CN')}</div>
          </div>
        </div>
        {requisition.remark && (
          <div style={{ marginTop: 16, padding: 12, background: '#f9fafb', borderRadius: 8, fontSize: 13 }}>
            <strong>备注：</strong>{requisition.remark}
          </div>
        )}
      </div>

      <div className="evidence-tabs">
        <button
          className={`evidence-tab ${evidenceType === 'requisition' ? 'active' : ''}`}
          onClick={() => handleEvidenceClick('requisition')}
        >
          📋 耗材申领证据
        </button>
        <button
          className={`evidence-tab ${evidenceType === 'inventory' ? 'active' : ''}`}
          onClick={() => handleEvidenceClick('inventory')}
        >
          📦 库存扣减证据
        </button>
        <button
          className={`evidence-tab ${evidenceType === 'exception' ? 'active' : ''}`}
          onClick={() => handleEvidenceClick('exception')}
        >
          ⚠️ 异常复核证据
        </button>
      </div>

      {showEvidence && evidenceData && (
        <div className="detail-section">
          <div className="detail-section-header">
            <h3>{evidenceData.title}</h3>
            <button className="btn btn-secondary" onClick={() => setShowEvidence(false)}>
              收起
            </button>
          </div>
          <div className="detail-section-body">
            <div className="evidence-summary">{evidenceData.summary}</div>

            {evidenceType === 'requisition' && (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>耗材编码</th>
                    <th>耗材名称</th>
                    <th>规格</th>
                    <th>单位</th>
                    <th>申领数量</th>
                    <th>核准数量</th>
                    <th>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {evidenceData.items?.map((item: any) => (
                    <tr key={item.id} className={item.has_diff ? 'diff-highlight' : ''}>
                      <td>{item.item_code}</td>
                      <td>{item.item_name}</td>
                      <td>{item.specification}</td>
                      <td>{item.unit}</td>
                      <td>{item.requested_qty}</td>
                      <td>{item.approved_qty ?? '-'}</td>
                      <td>{item.has_diff ? <span className="diff-tag">有差异</span> : '正常'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {evidenceType === 'inventory' && (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>耗材编码</th>
                    <th>耗材名称</th>
                    <th>规格</th>
                    <th>单位</th>
                    <th>扣减前库存</th>
                    <th>扣减后库存</th>
                    <th>变动数量</th>
                    <th>状态</th>
                  </tr>
                </thead>
                <tbody>
                  {evidenceData.items?.map((item: any) => (
                    <tr key={item.id}>
                      <td>{item.item_code}</td>
                      <td>{item.item_name}</td>
                      <td>{item.specification}</td>
                      <td>{item.unit}</td>
                      <td>{item.inventory_before ?? '-'}</td>
                      <td>{item.inventory_after ?? '-'}</td>
                      <td>
                        {item.change_qty !== null && item.change_qty !== undefined
                          ? item.change_qty
                          : '-'}
                      </td>
                      <td>
                        {item.is_deducted ? (
                          <span className="inventory-deducted">已扣减</span>
                        ) : (
                          <span className="inventory-pending">待扣减</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {evidenceType === 'exception' && (
              <div>
                {evidenceData.audit_logs?.length > 0 && (
                  <div style={{ marginBottom: 20 }}>
                    <h4 style={{ marginBottom: 12, fontSize: 14 }}>异常操作记录</h4>
                    <ul className="audit-trail">
                      {evidenceData.audit_logs?.map((log: any) => (
                        <li key={log.id}>
                          <div className="audit-action">{log.action}</div>
                          <div className="audit-meta">
                            {log.operator_name} ({roleLabelMap[log.operator_role] || log.operator_role})
                            · {new Date(log.created_at).toLocaleString('zh-CN')}
                          </div>
                          {log.remark && <div className="audit-remark">{log.remark}</div>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {evidenceData.diff_items?.length > 0 && (
                  <div>
                    <h4 style={{ marginBottom: 12, fontSize: 14 }}>数据差异项</h4>
                    {evidenceData.diff_items?.map((item: any) => (
                      <div key={item.id} className="evidence-item">
                        <div style={{ fontWeight: 600, marginBottom: 8 }}>
                          {item.item_code} - {item.item_name}
                        </div>
                        {item.diff_fields && (
                          <div className="diff-detail">
                            {Object.entries(item.diff_fields).map(([key, val]: [string, any]) => {
                              if (key === 'remark') return null;
                              return (
                                <div className="diff-row" key={key}>
                                  <span className="diff-label">{key}</span>
                                  <span className="diff-values">
                                    <span className="import-val">
                                      导入: {val.import ?? val.online_previous ?? '-'}
                                    </span>
                                    <span className="online-val">
                                      线上: {val.online ?? val.online_new ?? '-'}
                                    </span>
                                  </span>
                                </div>
                              );
                            })}
                            {item.diff_fields.remark && (
                              <div style={{ marginTop: 8, color: '#92400e', fontSize: 11 }}>
                                说明: {item.diff_fields.remark}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="detail-section">
        <div className="detail-section-header">
          <h3>申领明细</h3>
          {requisition.has_diff && <span className="diff-badge">含差异字段</span>}
        </div>
        <div className="detail-section-body">
          <table className="data-table">
            <thead>
              <tr>
                <th>耗材编码</th>
                <th>耗材名称</th>
                <th>规格</th>
                <th>单位</th>
                <th>申领数量</th>
                <th>核准数量</th>
                <th>差异说明</th>
              </tr>
            </thead>
            <tbody>
              {requisition.items?.map((item) => (
                <tr key={item.id} className={item.diff_fields ? 'diff-highlight' : ''}>
                  <td>{item.item_code}</td>
                  <td>{item.item_name}</td>
                  <td>{item.specification}</td>
                  <td>{item.unit}</td>
                  <td>{item.requested_qty}</td>
                  <td>{item.approved_qty ?? '-'}</td>
                  <td>
                    {item.diff_fields ? (
                      <div className="diff-detail">
                        {Object.entries(item.diff_fields).map(([key, val]: [string, any]) => {
                          if (key === 'remark') return null;
                          return (
                            <div className="diff-row" key={key}>
                              <span className="diff-label">{key}</span>
                              <span className="diff-values">
                                {val.import !== undefined && (
                                  <span className="import-val">导入: {val.import}</span>
                                )}
                                {val.online_previous !== undefined && (
                                  <span className="import-val">原值: {val.online_previous}</span>
                                )}
                                {val.online !== undefined && (
                                  <span className="online-val">线上: {val.online}</span>
                                )}
                                {val.online_new !== undefined && (
                                  <span className="online-val">新值: {val.online_new}</span>
                                )}
                                {val.approved !== undefined && (
                                  <>
                                    <span className="import-val">申领: {val.requested}</span>
                                    <span className="online-val">核准: {val.approved}</span>
                                  </>
                                )}
                              </span>
                            </div>
                          );
                        })}
                        {(item.diff_fields as any).remark && (
                          <div style={{ marginTop: 6, color: '#92400e', fontSize: 11 }}>
                            说明: {(item.diff_fields as any).remark}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: '#9ca3af', fontSize: 12 }}>无差异</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="detail-section">
        <div className="detail-section-header">
          <h3>审计日志</h3>
        </div>
        <div className="detail-section-body">
          <ul className="audit-trail">
            {requisition.audit_logs?.map((log: AuditLog) => (
              <li key={log.id}>
                <div className="audit-action">
                  {log.action}
                  {log.version && <span style={{ fontWeight: 400, fontSize: 12, color: '#6b7280' }}> (v{log.version})</span>}
                </div>
                <div className="audit-meta">
                  {log.operator_name} ({log.operator_role_label})
                  · {new Date(log.created_at).toLocaleString('zh-CN')}
                  {log.from_status_label && ` · ${log.from_status_label} → ${log.to_status_label}`}
                </div>
                {log.remark && <div className="audit-remark">{log.remark}</div>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="action-bar">
        {canEdit && (
          <button className="btn btn-secondary" onClick={openEditModal} disabled={actionLoading}>
            ✏️ 编辑补正
          </button>
        )}
        {canSubmit && (
          <button className="btn btn-warning" onClick={handleSubmit} disabled={actionLoading}>
            📤 提交核验
          </button>
        )}
        {canDoctorVerify && (
          <>
            <button className="btn btn-danger" onClick={() => handleDoctorVerify(false)} disabled={actionLoading}>
              ❌ 核验失败
            </button>
            <button className="btn btn-warning" onClick={handleDoctorReturn} disabled={actionLoading}>
              ↩️ 退回补正
            </button>
            <button className="btn btn-success" onClick={() => handleDoctorVerify(true)} disabled={actionLoading}>
              ✅ 核验通过
            </button>
          </>
        )}
        {canSupervisorReturn && (
          <button className="btn btn-warning" onClick={handleSupervisorReturn} disabled={actionLoading}>
            ↩️ 退回医生
          </button>
        )}
        {canSupervisorConfirm && (
          <button className="btn btn-success" onClick={handleSupervisorConfirm} disabled={actionLoading}>
            ✅ 确认完成
          </button>
        )}
      </div>

      {showEditModal && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>编辑申领单</h3>
              <button className="modal-close" onClick={() => setShowEditModal(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>备注</label>
                <textarea
                  value={editRemark}
                  onChange={(e) => setEditRemark(e.target.value)}
                  rows={3}
                  placeholder="请输入备注"
                />
              </div>
              <h4 style={{ marginBottom: 12, fontSize: 14 }}>申领明细</h4>
              {editItems.map((item, index) => (
                <div
                  key={item.id}
                  style={{
                    padding: 12,
                    background: '#f9fafb',
                    borderRadius: 8,
                    marginBottom: 8,
                  }}
                >
                  <div style={{ fontWeight: 500, marginBottom: 8 }}>
                    {item.item_code} - {item.item_name} ({item.specification})
                  </div>
                  <div style={{ display: 'flex', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ fontSize: 12, color: '#6b7280' }}>申领数量</label>
                      <input
                        type="number"
                        value={item.requested_qty}
                        onChange={(e) => {
                          const newItems = [...editItems];
                          newItems[index] = { ...item, requested_qty: parseInt(e.target.value) || 0 };
                          setEditItems(newItems);
                        }}
                        style={{ marginTop: 4 }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowEditModal(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleSaveEdit} disabled={actionLoading}>
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
