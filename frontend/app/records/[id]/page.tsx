'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import {
  ScheduleRecordDetail,
  RecordActionsResponse,
  ActionOption,
  STATUS_LABELS,
  URGENCY_LABELS,
  URGENCY_COLORS,
} from '@/lib/types';
import { useUser } from '../../UserContext';

type CheckStatus = 'success' | 'warning' | 'error';

interface FieldCheck {
  name: string;
  label: string;
  status: CheckStatus;
  message: string;
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusTagClass(status: string) {
  const map: Record<string, string> = {
    draft: 'tag-gray',
    pending_confirm: 'tag-blue',
    pending_review: 'tag-purple',
    exception: 'tag-red',
    rechecked: 'tag-orange',
    archived: 'tag-green',
  };
  return map[status] || 'tag-gray';
}

function getCheckClass(status: CheckStatus) {
  const map: Record<CheckStatus, string> = {
    success: 'check-success',
    warning: 'check-warning',
    error: 'check-error',
  };
  return map[status];
}

function getCheckIcon(status: CheckStatus) {
  const map: Record<CheckStatus, string> = {
    success: '✓',
    warning: '⚠',
    error: '✗',
  };
  return map[status];
}

function computeFieldChecks(record: ScheduleRecordDetail | null, editForm?: {
  shift_count: number;
  shift_evidence: string;
  attendance_count: number;
  attendance_evidence: string;
}): FieldCheck[] {
  const checks: FieldCheck[] = [];
  const data = editForm || record;
  if (!data) return checks;

  const shiftCount = editForm ? editForm.shift_count : record?.shift_count;
  const shiftEvidence = editForm ? editForm.shift_evidence : record?.shift_evidence;
  const attendanceCount = editForm ? editForm.attendance_count : record?.attendance_count;
  const attendanceEvidence = editForm ? editForm.attendance_evidence : record?.attendance_evidence;

  checks.push({
    name: 'store',
    label: '门店名称',
    status: record?.store_name ? 'success' : 'error',
    message: record?.store_name ? `门店：${record.store_name}` : '门店名称缺失',
  });

  checks.push({
    name: 'month',
    label: '排班月份',
    status: record?.schedule_month ? 'success' : 'error',
    message: record?.schedule_month ? `月份：${record.schedule_month}` : '排班月份缺失',
  });

  checks.push({
    name: 'shift_count',
    label: '班次排班数量',
    status: shiftCount && shiftCount > 0 ? 'success' : 'warning',
    message: shiftCount && shiftCount > 0 ? `已录入班次：${shiftCount} 个` : '班次数量未填写或为0',
  });

  checks.push({
    name: 'shift_evidence',
    label: '班次排班证据',
    status: shiftEvidence?.trim() ? 'success' : 'warning',
    message: shiftEvidence?.trim() ? `排班证据：${shiftEvidence}` : '缺少排班证据（排班表等）',
  });

  checks.push({
    name: 'attendance_count',
    label: '考勤确认数量',
    status: attendanceCount && attendanceCount > 0 ? 'success' : 'warning',
    message: attendanceCount && attendanceCount > 0 ? `已录入考勤：${attendanceCount} 条` : '考勤数量未填写或为0',
  });

  checks.push({
    name: 'attendance_evidence',
    label: '考勤确认证据',
    status: attendanceEvidence?.trim() ? 'success' : 'error',
    message: attendanceEvidence?.trim() ? `考勤证据：${attendanceEvidence}` : '缺少考勤确认证据（考勤单等）',
  });

  return checks;
}

function ActionChecks({ checks }: { checks: FieldCheck[] }) {
  return (
    <div className="check-list">
      <div className="check-list-title">逐项检查结果</div>
      {checks.map(c => (
        <div key={c.name} className={`check-item ${getCheckClass(c.status)}`}>
          <span className="check-icon">{getCheckIcon(c.status)}</span>
          <span className="check-label">{c.label}</span>
          <span className="check-message">{c.message}</span>
        </div>
      ))}
    </div>
  );
}

export default function RecordDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useUser();
  const recordId = Number(params.id);
  const moduleParam = searchParams.get('module') || 'register';
  const groupParam = searchParams.get('group') || '';

  const [record, setRecord] = useState<ScheduleRecordDetail | null>(null);
  const [actionsData, setActionsData] = useState<RecordActionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('processing');
  const [activeModuleTab, setActiveModuleTab] = useState(moduleParam);

  const [showActionModal, setShowActionModal] = useState<ActionOption | null>(null);
  const [actionOpinion, setActionOpinion] = useState('');
  const [actionReasonType, setActionReasonType] = useState('资料不全');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    shift_count: 0,
    shift_evidence: '',
    attendance_count: 0,
    attendance_evidence: '',
  });
  const [preChecked, setPreChecked] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [recordData, actionsResp] = await Promise.all([
        api.getRecord(recordId),
        api.getRecordActions(recordId),
      ]);
      setRecord(recordData);
      setActionsData(actionsResp);
      setEditForm({
        shift_count: recordData.shift_count,
        shift_evidence: recordData.shift_evidence,
        attendance_count: recordData.attendance_count,
        attendance_evidence: recordData.attendance_evidence,
      });
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (recordId && currentUser) {
      loadData();
    }
  }, [recordId, currentUser]);

  const fieldChecks = computeFieldChecks(record);
  const editFieldChecks = preChecked || showEditModal ? computeFieldChecks(record, editForm) : [];

  const handleAction = async (action: ActionOption) => {
    if (!record || !actionsData) return;
    setActionLoading(true);
    setActionError(null);

    try {
      let result;
      const version = actionsData.version;

      if (action.action === 'submit') {
        result = await api.submitRecord(recordId, {
          version,
          opinion: actionOpinion,
        });
      } else if (action.action === 'return') {
        result = await api.returnRecord(recordId, {
          version,
          opinion: actionOpinion,
          reason_type: actionReasonType,
        });
      } else if (action.action === 'recheck') {
        result = await api.recheckRecord(recordId, {
          version,
          opinion: actionOpinion,
        });
      } else if (action.action === 'archive') {
        result = await api.archiveRecord(recordId, {
          version,
          opinion: actionOpinion,
        });
      }

      setRecord(result);
      const newActions = await api.getRecordActions(recordId);
      setActionsData(newActions);
      setShowActionModal(null);
      setActionOpinion('');
      setPreChecked(false);
    } catch (err: any) {
      setActionError(err.message || '操作失败');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEditSave = async () => {
    if (!record) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const result = await api.updateRecord(recordId, editForm);
      setRecord(result);
      const newActions = await api.getRecordActions(recordId);
      setActionsData(newActions);
      setShowEditModal(false);
      setPreChecked(false);
    } catch (err: any) {
      setActionError(err.message || '保存失败');
    } finally {
      setActionLoading(false);
    }
  };

  const openEditModal = () => {
    if (!record) return;
    setEditForm({
      shift_count: record.shift_count,
      shift_evidence: record.shift_evidence,
      attendance_count: record.attendance_count,
      attendance_evidence: record.attendance_evidence,
    });
    setPreChecked(false);
    setActionError(null);
    setShowEditModal(true);
  };

  const openActionModal = (action: ActionOption) => {
    setShowActionModal(action);
    setActionOpinion('');
    setActionReasonType('资料不全');
    setActionError(null);
    setPreChecked(false);
  };

  const getActionButtonClass = (action: ActionOption) => {
    const type = action.action_type;
    if (type === 'danger') return 'btn btn-danger';
    if (type === 'success') return 'btn btn-success';
    if (type === 'warning') return 'btn btn-warning';
    if (action.is_primary) return 'btn btn-primary';
    return 'btn';
  };

  if (loading) {
    return <div className="card"><p>加载中...</p></div>;
  }

  if (error || !record || !actionsData) {
    return (
      <div className="card">
        <div className="alert alert-error">{error || '记录不存在'}</div>
        <Link href="/records">← 返回列表</Link>
      </div>
    );
  }

  const backLink = `/records?module=${activeModuleTab}${groupParam ? '&group=' + groupParam : ''}`;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <Link href={backLink}>← 返回列表</Link>
          <h1 className="page-title" style={{ margin: 0 }}>排班记录详情</h1>
          <span className={`tag ${getStatusTagClass(record.status)}`}>
            {STATUS_LABELS[record.status]}
          </span>
          <span style={{ color: URGENCY_COLORS[record.urgency_level] }}>
            {URGENCY_LABELS[record.urgency_level]}
          </span>
          <span className="tag tag-gray">v{record.version}</span>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {actionsData.can_edit && (
            <button className="btn" onClick={openEditModal}>
              补正编辑
            </button>
          )}
          {actionsData.available_actions.map(action => (
            <button
              key={action.action}
              className={getActionButtonClass(action)}
              onClick={() => openActionModal(action)}
              title={action.description}
            >
              {action.action_name}
            </button>
          ))}
        </div>
      </div>

      {record.urgency_level === 'overdue' && (
        <div className="alert alert-error">
          ⚠️ 该记录已超期！截止时间：{formatDate(record.deadline)}
        </div>
      )}
      {record.urgency_level === 'warning' && (
        <div className="alert alert-warning">
          ⚠️ 该记录即将到期，请及时处理。截止时间：{formatDate(record.deadline)}
        </div>
      )}

      {actionsData.missing_fields.length > 0 && (
        <div className="alert alert-warning">
          <strong>⚠️ 缺失材料提示：</strong>
          <ul style={{ margin: '8px 0 0 20px', padding: 0 }}>
            {actionsData.missing_fields.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <div className="tabs">
          <div
            className={`tab ${activeModuleTab === 'shift' ? 'active' : ''}`}
            onClick={() => setActiveModuleTab('shift')}
          >
            班次排班
          </div>
          <div
            className={`tab ${activeModuleTab === 'attendance' ? 'active' : ''}`}
            onClick={() => setActiveModuleTab('attendance')}
          >
            考勤确认
          </div>
          <div
            className={`tab ${activeModuleTab === 'register' ? 'active' : ''}`}
            onClick={() => setActiveModuleTab('register')}
          >
            排班记录登记
          </div>
        </div>

        <div style={{ marginTop: '16px' }}>
          {activeModuleTab === 'shift' && (
            <div>
              <div className="detail-section">
                <h3 style={{ fontSize: '14px', marginBottom: '12px', color: '#595959' }}>班次排班信息</h3>
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">班次数量:</span>
                    <span className="detail-value">{record.shift_count}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">排班证据:</span>
                    <span className="detail-value">{record.shift_evidence || '-'}</span>
                  </div>
                </div>
                {(!record.shift_count || !record.shift_evidence) && (
                  <div className="alert alert-warning" style={{ marginTop: '12px' }}>
                    ⚠️ 班次排班信息不完整
                  </div>
                )}
              </div>
              <ActionChecks checks={fieldChecks.filter(c => ['shift_count', 'shift_evidence'].includes(c.name))} />
            </div>
          )}

          {activeModuleTab === 'attendance' && (
            <div>
              <div className="detail-section">
                <h3 style={{ fontSize: '14px', marginBottom: '12px', color: '#595959' }}>考勤确认信息</h3>
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">考勤数量:</span>
                    <span className="detail-value">{record.attendance_count}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">考勤证据:</span>
                    <span className="detail-value">{record.attendance_evidence || '-'}</span>
                  </div>
                </div>
                {(!record.attendance_count || !record.attendance_evidence) && (
                  <div className="alert alert-warning" style={{ marginTop: '12px' }}>
                    ⚠️ 考勤确认信息不完整
                  </div>
                )}
              </div>
              <ActionChecks checks={fieldChecks.filter(c => ['attendance_count', 'attendance_evidence'].includes(c.name))} />
            </div>
          )}

          {activeModuleTab === 'register' && (
            <div>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">记录编号:</span>
                  <span className="detail-value">{record.record_no}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">门店名称:</span>
                  <span className="detail-value">{record.store_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">排班月份:</span>
                  <span className="detail-value">{record.schedule_month}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">版本:</span>
                  <span className="detail-value">v{record.version}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">状态:</span>
                  <span className="detail-value">
                    <span className={`tag ${getStatusTagClass(record.status)}`}>
                      {STATUS_LABELS[record.status]}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">紧急程度:</span>
                  <span className="detail-value" style={{ color: URGENCY_COLORS[record.urgency_level] }}>
                    {URGENCY_LABELS[record.urgency_level]}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">创建人:</span>
                  <span className="detail-value">{record.created_by_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">创建时间:</span>
                  <span className="detail-value">{formatDate(record.created_at)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">当前处理人:</span>
                  <span className="detail-value">{record.current_handler_name || '-'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">截止时间:</span>
                  <span className="detail-value">{formatDate(record.deadline)}</span>
                </div>
              </div>

              <div className="detail-section" style={{ marginTop: '20px' }}>
                <h3 style={{ fontSize: '14px', marginBottom: '12px', color: '#595959' }}>班次排班</h3>
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">班次数量:</span>
                    <span className="detail-value">{record.shift_count}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">排班证据:</span>
                    <span className="detail-value">{record.shift_evidence || '-'}</span>
                  </div>
                </div>
              </div>

              <div className="detail-section" style={{ marginTop: '20px' }}>
                <h3 style={{ fontSize: '14px', marginBottom: '12px', color: '#595959' }}>考勤确认</h3>
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">考勤数量:</span>
                    <span className="detail-value">{record.attendance_count}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">考勤证据:</span>
                    <span className="detail-value">{record.attendance_evidence || '-'}</span>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: '20px' }}>
                <ActionChecks checks={fieldChecks} />
              </div>
            </div>
          )}
        </div>
      </div>

      {record.last_operator && (
        <div className="card">
          <h2 className="card-title">上一处理人意见</h2>
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">处理人:</span>
              <span className="detail-value">{record.last_operator_name}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">意见:</span>
              <span className="detail-value">{record.last_opinion || '-'}</span>
            </div>
          </div>
        </div>
      )}

      {record.exception_reasons.length > 0 && (
        <div className="card">
          <h2 className="card-title">异常原因</h2>
          {record.exception_reasons.map(er => (
            <div key={er.id} style={{
              padding: '12px',
              background: er.is_resolved ? '#f6ffed' : '#fff2f0',
              borderRadius: '4px',
              marginBottom: '8px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 500 }}>{er.reason_type}</span>
                <span className={`tag ${er.is_resolved ? 'tag-green' : 'tag-red'}`}>
                  {er.is_resolved ? '已解决' : '未解决'}
                </span>
              </div>
              <div className="text-muted" style={{ fontSize: '13px', marginTop: '4px' }}>
                {er.reason}
              </div>
              <div className="text-muted" style={{ fontSize: '12px', marginTop: '6px' }}>
                报告人: {er.reported_by_name} · {formatDate(er.created_at)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="tabs">
          <div
            className={`tab ${activeTab === 'processing' ? 'active' : ''}`}
            onClick={() => setActiveTab('processing')}
          >
            处理记录
          </div>
          <div
            className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => setActiveTab('audit')}
          >
            审计备注
          </div>
          <div
            className={`tab ${activeTab === 'attachments' ? 'active' : ''}`}
            onClick={() => setActiveTab('attachments')}
          >
            附件
          </div>
        </div>

        {activeTab === 'processing' && (
          <div className="timeline">
            {record.processing_records.length === 0 ? (
              <div className="empty">暂无处理记录</div>
            ) : (
              record.processing_records.map(p => (
                <div key={p.id} className="timeline-item">
                  <div className="timeline-time">{formatDate(p.created_at)}</div>
                  <div className="timeline-title">
                    {p.action_name}
                    <span className="text-muted" style={{ fontWeight: 'normal', marginLeft: '8px' }}>
                      by {p.operator_name} ({p.operator_role_name})
                    </span>
                  </div>
                  {p.from_status && p.to_status && (
                    <div className="timeline-desc">
                      状态: {STATUS_LABELS[p.from_status] || p.from_status} → {STATUS_LABELS[p.to_status] || p.to_status}
                    </div>
                  )}
                  {p.opinion && <div className="timeline-desc">意见: {p.opinion}</div>}
                  {p.remark && <div className="timeline-desc">备注: {p.remark}</div>}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="timeline">
            {record.audit_notes.length === 0 ? (
              <div className="empty">暂无审计备注</div>
            ) : (
              record.audit_notes.map(n => (
                <div key={n.id} className="timeline-item">
                  <div className="timeline-time">{formatDate(n.created_at)}</div>
                  <div className="timeline-title">
                    {n.note_type}
                    <span className="text-muted" style={{ fontWeight: 'normal', marginLeft: '8px' }}>
                      by {n.operator_name}
                    </span>
                  </div>
                  <div className="timeline-desc">{n.content}</div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'attachments' && (
          record.attachments.length === 0 ? (
            <div className="empty">暂无附件</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>文件名</th>
                  <th>类型</th>
                  <th>分类</th>
                  <th>上传人</th>
                  <th>上传时间</th>
                </tr>
              </thead>
              <tbody>
                {record.attachments.map(a => (
                  <tr key={a.id}>
                    <td>{a.file_name}</td>
                    <td>{a.file_type}</td>
                    <td>{a.category === 'shift' ? '班次排班' : a.category === 'attendance' ? '考勤确认' : a.category}</td>
                    <td>{a.uploaded_by_name}</td>
                    <td>{formatDate(a.uploaded_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
      </div>

      {showActionModal && (
        <div className="modal-overlay" onClick={() => !actionLoading ? setShowActionModal(null) : null}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                {showActionModal.action_name}
                <span className="text-muted" style={{ fontSize: '12px', marginLeft: '8px' }}>
                  {showActionModal.description}
                </span>
              </div>
              <button
                className="modal-close"
                onClick={() => !actionLoading ? setShowActionModal(null) : null}
                disabled={actionLoading ? true : false}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              {actionError && <div className="alert alert-error">{actionError}</div>}
              <p>确定要对记录 <strong>{record.record_no}</strong> 执行「{showActionModal.action_name}」操作吗？</p>

              <ActionChecks checks={fieldChecks} />

              {showActionModal.require_reason_type && (
                <div className="form-item mt-md">
                  <label className="form-label">异常类型 *</label>
                  <select
                    className="form-select"
                    value={actionReasonType}
                    onChange={e => setActionReasonType(e.target.value)}
                  >
                    <option value="资料不全">资料不全</option>
                    <option value="数据错误">数据错误</option>
                    <option value="考勤缺失">考勤缺失</option>
                    <option value="排班缺失">排班缺失</option>
                    <option value="状态冲突">状态冲突</option>
                    <option value="超期未处理">超期未处理</option>
                    <option value="其他">其他</option>
                  </select>
                </div>
              )}

              <div className="form-item mt-md">
                <label className="form-label">
                  意见备注 {showActionModal.require_opinion ? '*' : ''}
                </label>
                <textarea
                  className="form-textarea"
                  placeholder="请输入意见"
                  value={actionOpinion}
                  onChange={e => setActionOpinion(e.target.value)}
                  rows={4}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn"
                onClick={() => !actionLoading ? setShowActionModal(null) : null}
                disabled={actionLoading}
              >
                取消
              </button>
              <button
                className={getActionButtonClass(showActionModal)}
                onClick={() => handleAction(showActionModal)}
                disabled={actionLoading || (showActionModal.require_opinion && !actionOpinion.trim())}
              >
                {actionLoading ? '处理中...' : `确认${showActionModal.action_name}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className="modal-overlay" onClick={() => !actionLoading ? setShowEditModal(false) : null}>
          <div className="modal" style={{ maxWidth: '680px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">补正编辑</div>
              <button
                className="modal-close"
                onClick={() => !actionLoading ? setShowEditModal(false) : null}
                disabled={actionLoading}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              {actionError && <div className="alert alert-error">{actionError}</div>}

              <div style={{ marginBottom: '16px' }}>
                <button
                  type="button"
                  className="btn"
                  style={{ marginBottom: '8px' }}
                  onClick={() => setPreChecked(true)}
                >
                  🔍 预检查
                </button>
                {preChecked && <ActionChecks checks={editFieldChecks} />}
              </div>

              <div className="form-item">
                <label className="form-label">
                  班次数量 <span style={{ color: '#ff4d4f' }}>*</span>
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={editForm.shift_count}
                  onChange={e => {
                    setEditForm({ ...editForm, shift_count: parseInt(e.target.value) || 0 });
                    if (preChecked) setPreChecked(false);
                  }}
                  min="0"
                />
              </div>
              <div className="form-item">
                <label className="form-label">
                  班次排班证据 <span style={{ color: '#ff4d4f' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.shift_evidence}
                  onChange={e => {
                    setEditForm({ ...editForm, shift_evidence: e.target.value });
                    if (preChecked) setPreChecked(false);
                  }}
                  placeholder="排班表文件名等"
                />
              </div>
              <div className="form-item">
                <label className="form-label">
                  考勤数量 <span style={{ color: '#ff4d4f' }}>*</span>
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={editForm.attendance_count}
                  onChange={e => {
                    setEditForm({ ...editForm, attendance_count: parseInt(e.target.value) || 0 });
                    if (preChecked) setPreChecked(false);
                  }}
                  min="0"
                />
              </div>
              <div className="form-item">
                <label className="form-label">
                  考勤确认证据 <span style={{ color: '#ff4d4f' }}>*</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.attendance_evidence}
                  onChange={e => {
                    setEditForm({ ...editForm, attendance_evidence: e.target.value });
                    if (preChecked) setPreChecked(false);
                  }}
                  placeholder="考勤确认单文件名等"
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn"
                onClick={() => !actionLoading ? setShowEditModal(false) : null}
                disabled={actionLoading}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleEditSave}
                disabled={actionLoading}
              >
                {actionLoading ? '保存中...' : '保存补正'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
