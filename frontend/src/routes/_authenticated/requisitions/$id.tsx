import React, { useEffect, useState } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import {
  Requisition,
  RequisitionItem,
  AuditLog,
  statusLabelMap,
  statusColorMap,
  roleLabelMap,
  diffFieldLabelMap,
  DiffFieldValue,
  DiffFieldName,
} from '../../../types';

export const Route = createFileRoute('/_authenticated/requisitions/$id')({
  component: RequisitionDetailPage,
});

type EvidenceType = 'requisition' | 'inventory' | 'exception';

function RequisitionDetailPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [requisition, setRequisition] = useState<Requisition | null>(null);
  const [activeTab, setActiveTab] = useState<EvidenceType>('requisition');
  const [evidenceData, setEvidenceData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showActionModal, setShowActionModal] = useState<string | null>(null);
  const [actionRemark, setActionRemark] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadDetail();
  }, [id]);

  useEffect(() => {
    if (requisition) {
      loadEvidence(activeTab);
    }
  }, [activeTab, id]);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const data = await api.getRequisition(id);
      setRequisition(data);
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const loadEvidence = async (type: EvidenceType) => {
    try {
      const data = await api.getEvidence(id, type);
      setEvidenceData(data);
    } catch (err: any) {
      console.error('加载证据失败:', err);
    }
  };

  const handleAction = async (actionType: string) => {
    setActionLoading(true);
    setError('');
    try {
      let result;
      switch (actionType) {
        case 'submit':
          result = await api.submitRequisition(id, actionRemark);
          break;
        case 'doctor_pass':
          result = await api.doctorVerify(id, true, actionRemark);
          break;
        case 'doctor_fail':
          result = await api.doctorVerify(id, false, actionRemark);
          break;
        case 'return':
          result = await api.returnRequisition(id, actionRemark);
          break;
        case 'supervisor_confirm':
          result = await api.supervisorConfirm(id, actionRemark);
          break;
        case 'resubmit':
          result = await api.resubmitRequisition(id, actionRemark);
          break;
        default:
          throw new Error('未知操作');
      }
      setShowActionModal(null);
      setActionRemark('');
      loadDetail();
    } catch (err: any) {
      setError(err.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  };

  const canEdit = user?.role === 'optometrist' &&
    (requisition?.status === 'draft' || requisition?.status === 'returned_for_correction');

  const canSubmit = user?.role === 'optometrist' &&
    (requisition?.status === 'draft' || requisition?.status === 'returned_for_correction');

  const canDoctorVerify = user?.role === 'doctor' &&
    requisition?.status === 'pending_verification';

  const canReturn = user?.role === 'doctor' &&
    requisition?.status === 'pending_verification';

  const canSupervisorConfirm = user?.role === 'supervisor' &&
    requisition?.status === 'doctor_verified';

  const canResubmit = user?.role === 'optometrist' &&
    requisition?.status === 'returned_for_correction';

  if (loading) return <div className="page-loading">加载中...</div>;
  if (error && !requisition) return <div className="page-loading" style={{ color: '#ef4444' }}>{error}</div>;
  if (!requisition) return <div className="page-loading">暂无数据</div>;

  const statusColor = statusColorMap[requisition.status] || '#9ca3af';

  return (
    <div>
      <Link to="/dashboard" className="back-link">
        ← 返回列表
      </Link>

      {error && <div className="login-error" style={{ marginBottom: '16px' }}>{error}</div>}

      <div className="detail-header">
        <h2>
          {requisition.requisition_no}
          <span
            className="status-badge"
            style={{
              background: statusColor + '20',
              color: statusColor,
              fontSize: '14px',
              padding: '6px 14px',
            }}
          >
            {requisition.status_label || statusLabelMap[requisition.status]}
          </span>
          {requisition.is_overdue ? <span className="overdue-badge">已逾期</span> : null}
          {requisition.has_diff ? <span className="diff-badge">有差异</span> : null}
        </h2>
        <div className="detail-meta">
          <div className="meta-item">
            <label>创建人</label>
            <div className="value">{requisition.creator_name}</div>
          </div>
          <div className="meta-item">
            <label>当前处理人</label>
            <div className="value">
              {requisition.current_handler || '-'}
              {requisition.current_handler_role && ` (${roleLabelMap[requisition.current_handler_role] || requisition.current_handler_role})`}
            </div>
          </div>
          <div className="meta-item">
            <label>版本</label>
            <div className="value">v{requisition.version}</div>
          </div>
          <div className="meta-item">
            <label>截止日期</label>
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
            <div className="value">{requisition.created_at?.slice(0, 16)}</div>
          </div>
          <div className="meta-item">
            <label>更新时间</label>
            <div className="value">{requisition.updated_at?.slice(0, 16)}</div>
          </div>
        </div>
        {requisition.remark && (
          <div style={{ marginTop: '16px', padding: '12px', background: '#f9fafb', borderRadius: '8px', fontSize: '13px' }}>
            <strong style={{ color: '#4b5563' }}>备注：</strong>
            {requisition.remark}
          </div>
        )}
      </div>

      <div className="detail-section">
        <div className="detail-section-header">
          <h3>证据摘要</h3>
        </div>
        <div className="detail-section-body">
          <div className="evidence-tabs">
            <button
              className={`evidence-tab ${activeTab === 'requisition' ? 'active' : ''}`}
              onClick={() => setActiveTab('requisition')}
            >
              📋 耗材申领
            </button>
            <button
              className={`evidence-tab ${activeTab === 'inventory' ? 'active' : ''}`}
              onClick={() => setActiveTab('inventory')}
            >
              📦 库存扣减
            </button>
            <button
              className={`evidence-tab ${activeTab === 'exception' ? 'active' : ''}`}
              onClick={() => setActiveTab('exception')}
            >
              ⚠️ 异常复核
            </button>
          </div>

          {evidenceData ? (
            <EvidenceContent type={activeTab} data={evidenceData} />
          ) : (
            <div className="page-loading">加载中...</div>
          )}
        </div>
      </div>

      <div className="detail-section">
        <div className="detail-section-header">
          <h3>审计日志</h3>
        </div>
        <div className="detail-section-body">
          <ul className="audit-trail">
            {(requisition.audit_logs || []).map((log: AuditLog) => (
              <li key={log.id}>
                <div className="audit-action">
                  {log.action}
                  <span style={{ marginLeft: '8px', fontSize: '12px', color: '#6b7280' }}>
                    v{log.version || 1}
                  </span>
                </div>
                <div className="audit-meta">
                  {log.operator_name} ({roleLabelMap[log.operator_role] || log.operator_role})
                  {' · '}
                  {log.created_at?.slice(0, 16)}
                </div>
                {log.remark && <div className="audit-remark">{log.remark}</div>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="detail-section" style={{ padding: 0 }}>
        <div className="action-bar">
          {canEdit && (
            <button
              className="btn btn-secondary"
              onClick={() => navigate({ to: '/requisitions/new', search: { edit: id } })}
            >
              编辑
            </button>
          )}
          {canSubmit && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setShowActionModal('submit');
                setActionRemark('');
              }}
            >
              提交核验
            </button>
          )}
          {canDoctorVerify && (
            <>
              <button
                className="btn btn-danger"
                onClick={() => {
                  setShowActionModal('doctor_fail');
                  setActionRemark('');
                }}
              >
                核验不通过
              </button>
              <button
                className="btn btn-success"
                onClick={() => {
                  setShowActionModal('doctor_pass');
                  setActionRemark('');
                }}
              >
                核验通过
              </button>
            </>
          )}
          {canReturn && (
            <button
              className="btn btn-warning"
              onClick={() => {
                setShowActionModal('return');
                setActionRemark('');
              }}
            >
              退回补正
            </button>
          )}
          {canSupervisorConfirm && (
            <button
              className="btn btn-success"
              onClick={() => {
                setShowActionModal('supervisor_confirm');
                setActionRemark('');
              }}
            >
              复核确认
            </button>
          )}
          {canResubmit && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setShowActionModal('resubmit');
                setActionRemark('');
              }}
            >
              重新提交
            </button>
          )}
        </div>
      </div>

      {showActionModal && (
        <div className="modal-overlay" onClick={() => setShowActionModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {showActionModal === 'submit' && '提交核验'}
                {showActionModal === 'doctor_pass' && '核验通过'}
                {showActionModal === 'doctor_fail' && '核验不通过'}
                {showActionModal === 'return' && '退回补正'}
                {showActionModal === 'supervisor_confirm' && '复核确认'}
                {showActionModal === 'resubmit' && '重新提交'}
              </h3>
              <button className="modal-close" onClick={() => setShowActionModal(null)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>备注（可选）</label>
                <textarea
                  value={actionRemark}
                  onChange={(e) => setActionRemark(e.target.value)}
                  placeholder="请输入操作备注..."
                  rows={4}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                onClick={() => setShowActionModal(null)}
                disabled={actionLoading}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={() => handleAction(showActionModal)}
                disabled={actionLoading}
              >
                {actionLoading ? '处理中...' : '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DiffFieldDisplay({ field, value }: { field: string; value: DiffFieldValue }) {
  const label = diffFieldLabelMap[field as DiffFieldName] || field;
  const hasImportOnline = value.import !== undefined && value.online !== undefined;
  const hasCorrection = value.online_previous !== undefined && value.online_new !== undefined;

  return (
    <div className="diff-row">
      <span className="diff-label">{label}</span>
      <div className="diff-values" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {hasImportOnline && (
          <div style={{ display: 'flex', gap: '12px' }}>
            <span className="import-val">导入：{value.import}</span>
            <span className="online-val">线上：{value.online}</span>
          </div>
        )}
        {hasCorrection && (
          <div style={{ display: 'flex', gap: '12px' }}>
            <span style={{ color: '#92400e', fontSize: '12px' }}>
              补正前：{value.online_previous}
            </span>
            <span style={{ color: '#047857', fontSize: '12px' }}>
              补正后：{value.online_new}
            </span>
          </div>
        )}
        {!hasImportOnline && !hasCorrection && (
          <span style={{ color: '#6b7280', fontSize: '12px' }}>
            {JSON.stringify(value)}
          </span>
        )}
        {value.remark && (
          <div style={{ fontSize: '12px', color: '#6b7280', fontStyle: 'italic' }}>
            说明：{value.remark}
          </div>
        )}
      </div>
    </div>
  );
}

function EvidenceContent({ type, data }: { type: EvidenceType; data: any }) {
  const labels: Record<string, string> = data.field_labels || diffFieldLabelMap;

  if (type === 'requisition') {
    return (
      <div>
        <div className="evidence-summary">
          {data.summary}
          {data.import_source && ` · 来源：${data.import_source}`}
          {data.import_batch_no && ` · 批次：${data.import_batch_no}`}
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>耗材编码</th>
              <th>耗材名称</th>
              <th>规格</th>
              <th>单位</th>
              <th>申领数量</th>
              <th>核定数量</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {(data.items || []).map((item: any) => {
              const hasDiff = !!item.has_diff;
              return (
                <React.Fragment key={item.id}>
                  <tr className={hasDiff ? 'diff-highlight' : ''}>
                    <td style={{ fontFamily: 'monospace' }}>{item.item_code}</td>
                    <td>
                      {item.item_name}
                      {hasDiff && <span className="diff-tag">有差异</span>}
                    </td>
                    <td>{item.specification}</td>
                    <td>{item.unit}</td>
                    <td>{item.requested_qty}</td>
                    <td>{item.approved_qty ?? '-'}</td>
                    <td>
                      {hasDiff ? (
                        <span className="diff-badge">数据差异</span>
                      ) : (
                        <span style={{ color: '#6b7280', fontSize: '12px' }}>正常</span>
                      )}
                    </td>
                  </tr>
                  {hasDiff && item.diff_fields && (
                    <tr>
                      <td colSpan={7} style={{ padding: '8px 12px 8px 48px', background: '#fffbeb' }}>
                        <div className="diff-detail">
                          {Object.entries(item.diff_fields)
                            .filter(([f]) => f !== 'remark')
                            .map(([field, value]: [string, any]) => (
                              <DiffFieldDisplay key={field} field={field} value={value} />
                            ))}
                          {item.diff_fields.remark && (
                            <div style={{ marginTop: '4px', fontSize: '12px', color: '#92400e' }}>
                              差异说明：{item.diff_fields.remark}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (type === 'inventory') {
    return (
      <div>
        <div className="evidence-summary">
          {data.summary}
          {data.status && ` · 当前状态：${statusLabelMap[data.status] || data.status}`}
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>耗材编码</th>
              <th>耗材名称</th>
              <th>规格</th>
              <th>扣减前库存</th>
              <th>扣减后库存</th>
              <th>变动数量</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {(data.items || []).map((item: any) => (
              <tr key={item.id}>
                <td style={{ fontFamily: 'monospace' }}>{item.item_code}</td>
                <td>{item.item_name}</td>
                <td>{item.specification}</td>
                <td>{item.inventory_before ?? '-'}</td>
                <td>{item.inventory_after ?? '-'}</td>
                <td>{item.change_qty ?? '-'}</td>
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
      </div>
    );
  }

  if (type === 'exception') {
    return (
      <div>
        <div className="evidence-summary">{data.summary}</div>

        {(data.diff_items || []).length > 0 && (
          <div style={{ marginBottom: '20px' }}>
            <h4 style={{ fontSize: '14px', marginBottom: '12px', color: '#1f2937' }}>
              数据差异项
            </h4>
            {(data.diff_items || []).map((item: any) => {
              const df = item.diff_fields || {};
              const fieldEntries = Object.entries(df).filter(([f]) => f !== 'remark');
              return (
              <div key={item.id} className="evidence-item">
                <div style={{ fontWeight: '500', marginBottom: '8px' }}>
                  <span style={{ fontFamily: 'monospace' }}>{item.item_code}</span>
                  {' - '}
                  {item.item_name}
                  {item.specification && ` (${item.specification})`}
                  {item.unit && ` · ${item.requested_qty}${item.unit}`}
                </div>
                <div className="diff-detail">
                  {fieldEntries.length > 0 && fieldEntries.map(([field, value]: [string, any]) => (
                    <DiffFieldDisplay key={field} field={field} value={value} />
                  ))}
                  {df.remark && (
                    <div style={{ marginTop: '6px', fontSize: '12px', color: '#92400e' }}>
                      差异说明：{df.remark}
                    </div>
                  )}
                  {item.remark && (
                    <div style={{ marginTop: '6px', fontSize: '12px', color: '#4b5563' }}>
                      明细备注：{item.remark}
                    </div>
                  )}
                </div>
              </div>
            )})}
          </div>
        )}

        {(data.audit_logs || []).length > 0 && (
          <div>
            <h4 style={{ fontSize: '14px', marginBottom: '12px', color: '#1f2937' }}>
              异常操作记录
            </h4>
            <ul className="audit-trail">
              {(data.audit_logs || []).map((log: any) => (
                <li key={log.id}>
                  <div className="audit-action">{log.action}</div>
                  <div className="audit-meta">
                    {log.operator_name} ({roleLabelMap[log.operator_role] || log.operator_role})
                    {' · '}
                    {log.created_at?.slice(0, 16)}
                  </div>
                  {log.remark && <div className="audit-remark">{log.remark}</div>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(data.diff_items || []).length === 0 && (data.audit_logs || []).length === 0 && (
          <div className="empty-state">暂无异常记录</div>
        )}
      </div>
    );
  }

  return null;
}
