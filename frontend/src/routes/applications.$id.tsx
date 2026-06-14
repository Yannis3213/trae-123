import { useEffect, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useAuth, ROLE_LABELS } from '~/auth';
import { api } from '~/api';
import type { ApplicationDetail, User, EvidenceType, ActionType } from '~/types';

const EV_TYPES: { value: EvidenceType; label: string }[] = [
  { value: 'customer_application', label: '客户申请单' },
  { value: 'identity_verification', label: '身份核验' },
  { value: 'site_survey', label: '现场勘查' },
  { value: 'meter_replacement', label: '气表更换' },
  { value: 'construction_dispatch', label: '施工派单' },
  { value: 'acceptance_confirmation', label: '验收确认' },
  { value: 'pressure_test', label: '试压检测' },
  { value: 'other', label: '其他附件' },
];

function DetailPageInner() {
  const params = Route.useParams();
  const { id } = params;
  const navigate = useNavigate();
  const { currentUser, impersonatedRole, switchRole, logout } = useAuth();
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('basic');
  const [toast, setToast] = useState<{ msg: string; type: string } | null>(null);

  const [actionType, setActionType] = useState<ActionType>('dispatch');
  const [toStatus, setToStatus] = useState<string>('processing');
  const [remark, setRemark] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [actioning, setActioning] = useState(false);

  const [attType, setAttType] = useState<EvidenceType>('customer_application');
  const [attFileName, setAttFileName] = useState('');
  const [attFileSize, setAttFileSize] = useState('');

  const [newAuditContent, setNewAuditContent] = useState('');
  const [newAuditType, setNewAuditType] = useState('general');
  const [addingAudit, setAddingAudit] = useState(false);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const r = await api.getApplication(id);
    if (r.success) setDetail(r.data as ApplicationDetail);
    setLoading(false);
  };
  const loadUsers = async () => {
    const r = await api.getUsers();
    if (r.success) setUsers(r.data as User[]);
  };

  useEffect(() => {
    load();
    loadUsers();
  }, [id]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  if (loading) return <div style={{ padding: 80, textAlign: 'center' }}>加载中...</div>;
  if (!detail) return <div style={{ padding: 80, textAlign: 'center' }}>申请不存在</div>;

  const app = detail.application;
  const role = currentUser?.role || 'customer_service';

  const getActionsForRole = (): {
    action: ActionType;
    label: string;
    to?: string;
    needRemark?: boolean;
    needAssignee?: boolean;
    needException?: boolean;
  }[] => {
    const st = app.currentStatus;
    const r = role;
    const list: {
      action: ActionType;
      label: string;
      to?: string;
      needRemark?: boolean;
      needAssignee?: boolean;
      needException?: boolean;
    }[] = [];
    if (r === 'customer_service') {
      if (st === 'pending_dispatch') {
        list.push({
          action: 'dispatch',
          label: '派发至安检主管',
          to: 'processing',
          needAssignee: true,
        });
        list.push({
          action: 'return_material',
          label: '标记缺材料',
          to: 'material_missing',
          needException: true,
        });
      }
      if (st === 'material_missing') {
        list.push({ action: 'submit_material', label: '补齐材料后重提', to: 'pending_dispatch' });
        list.push({
          action: 'dispatch',
          label: '直接派发',
          to: 'processing',
          needAssignee: true,
        });
      }
      if (st === 'returned_correction') {
        list.push({
          action: 'submit_material',
          label: '补正后重新提交',
          to: 'processing',
          needRemark: true,
        });
        list.push({
          action: 'return_material',
          label: '标记材料缺失',
          to: 'material_missing',
          needException: true,
        });
      }
    }
    if (r === 'safety_supervisor') {
      if (st === 'processing') {
        list.push({
          action: 'verify_meter',
          label: '上传气表更换凭证',
          to: 'processing',
          needRemark: true,
        });
        list.push({
          action: 'verify_dispatch',
          label: '施工派单核对完成',
          to: 'processing',
          needRemark: true,
        });
        list.push({
          action: 'return_correction',
          label: '退回客服补正',
          to: 'returned_correction',
          needRemark: true,
          needException: true,
        });
      }
    }
    if (r === 'operations_manager') {
      if (st === 'processing') {
        list.push({
          action: 'confirm_acceptance',
          label: '验收通过，确认关闭',
          to: 'closed',
          needRemark: true,
        });
        list.push({
          action: 'return_correction',
          label: '退回补正',
          to: 'returned_correction',
          needRemark: true,
          needException: true,
        });
        list.push({
          action: 'mark_timeout',
          label: '标记逾期',
          to: 'timeout_overdue',
          needRemark: true,
          needException: true,
        });
      }
      if (st === 'timeout_overdue') {
        list.push({ action: 'close', label: '逾期后直接关闭', to: 'closed', needRemark: true });
        list.push({ action: 'reopen', label: '恢复处理中', to: 'processing', needRemark: true });
      }
      if (st === 'closed') {
        list.push({ action: 'reopen', label: '重开单据', to: 'processing', needRemark: true });
      }
    }
    return list;
  };

  const actions = getActionsForRole();

  const doAction = async () => {
    const payload: any = {
      action: actionType,
      fromStatus: app.currentStatus,
      toStatus: toStatus,
      version: app.version,
      remark: remark || undefined,
      assigneeId: assigneeId || undefined,
      exceptionReason: exceptionReason || undefined,
      nextAction: nextAction || undefined,
      auditNote: auditNote || undefined,
    };
    setActioning(true);
    const r = await api.performAction(id!, payload);
    setActioning(false);
    if (!r.success) {
      setToast({ msg: r.error || '操作失败', type: 'error' });
      return;
    }
    setToast({ msg: '操作成功', type: 'success' });
    setRemark('');
    setAssigneeId('');
    setExceptionReason('');
    setNextAction('');
    setAuditNote('');
    await load();
  };

  const uploadAttachment = async () => {
    if (!attFileName) {
      setToast({ msg: '请输入文件名', type: 'error' });
      return;
    }
    const r = await api.uploadAttachment(id!, {
      evidenceType: attType,
      fileName: attFileName,
      fileUrl: `/mock-uploads/${Date.now()}-${attFileName}`,
      fileSize: parseInt(attFileSize) || Math.floor(Math.random() * 500000) + 10000,
    });
    if (r.success) {
      setToast({ msg: '附件添加成功', type: 'success' });
      setAttFileName('');
      setAttFileSize('');
      await load();
    } else {
      setToast({ msg: r.error || '失败', type: 'error' });
    }
  };

  const addAuditNote = async () => {
    if (!newAuditContent.trim()) return;
    setAddingAudit(true);
    const r = await api.addAuditNote(id!, newAuditContent, newAuditType);
    setAddingAudit(false);
    if (r.success) {
      setToast({ msg: '备注已保存', type: 'success' });
      setNewAuditContent('');
      await load();
    } else setToast({ msg: r.error || '失败', type: 'error' });
  };

  const isDispatchVerified = !!app.dispatchVerified;
  const isMeterVerified = (detail.evidenceSummary.meter_replacement || []).length > 0;
  const isAcceptanceReady =
    isDispatchVerified &&
    isMeterVerified &&
    (detail.evidenceSummary.acceptance_confirmation?.length || 0) > 0 &&
    (detail.evidenceSummary.pressure_test?.length || 0) > 0;

  return (
    <div className="app">
      <div className="page-container">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div>
            <div
              style={{ fontSize: 14, color: '#6b7280', marginBottom: 4, cursor: 'pointer' }}
              onClick={() => navigate({ to: '/' })}
            >
              ← 返回工作台
            </div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{app.applicationNo}</div>
            <div style={{ fontSize: 13, color: '#6b7280', marginTop: 2 }}>
              批次号 {app.batchNo || '—'} · 来源 {app.batchSource || '批量导入'} · 离线台账{' '}
              {app.offlineLedgerNo || '—'}
            </div>
          </div>
          <div style={{ marginLeft: 12 }}>
            <span
              className={`status-tag ${app.currentStatus}`}
              style={{ fontSize: 14, padding: '6px 14px' }}
            >
              {app.currentStatusLabel}
            </span>
          </div>
          <div style={{ marginLeft: 8, display: 'flex', gap: 8 }}>
            {isMeterVerified && (
              <span className="status-tag closed" style={{ fontSize: 12 }}>
                🔧 气表更换✓
              </span>
            )}
            {isDispatchVerified && (
              <span className="status-tag closed" style={{ fontSize: 12 }}>
                📋 施工派单✓
              </span>
            )}
            {isAcceptanceReady && (
              <span className="status-tag closed" style={{ fontSize: 12 }}>
                ✅ 可验收
              </span>
            )}
            {!isDispatchVerified && app.currentStatus === 'processing' && (
              <span className="status-tag timeout_overdue" style={{ fontSize: 12 }}>
                ⚠ 验收前需完成施工派单核对
              </span>
            )}
          </div>
          <div style={{ marginLeft: 'auto', fontSize: 12, color: '#6b7280' }}>
            版本号 <b style={{ color: '#1f2937' }}>v{app.version}</b> · 最后更新{' '}
            {app.updatedAt?.slice(0, 16)}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 380px',
            gap: 16,
            flex: 1,
            overflow: 'hidden',
          }}
        >
          <div className="card" style={{ overflow: 'hidden', padding: 0 }}>
            <div className="tabs" style={{ padding: '0 16px', margin: 0 }}>
              {['basic', 'actions', 'attachments', 'records', 'audits', 'exceptions'].map((t) => (
                <div
                  key={t}
                  className={`tab ${activeTab === t ? 'active' : ''}`}
                  onClick={() => setActiveTab(t)}
                >
                  {
                    {
                      basic: '📇 基础信息',
                      actions: '⚡ 办理操作',
                      attachments: '📎 附件证据',
                      records: '🕒 处理记录',
                      audits: '📝 审计备注',
                      exceptions: '🚨 异常记录',
                    }[t]
                  }
                </div>
              ))}
            </div>
            <div style={{ padding: 20, overflow: 'auto', flex: 1 }}>
              {activeTab === 'basic' && (
                <div className="grid-2">
                  <div className="info-row">
                    <div className="info-label">客户姓名</div>
                    <div className="info-value">{app.customerName}</div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">联系电话</div>
                    <div className="info-value">{app.customerPhone || '—'}</div>
                  </div>
                  <div className="info-row" style={{ gridColumn: 'span 2' }}>
                    <div className="info-label">用气地址</div>
                    <div className="info-value">{app.customerAddress}</div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">旧表号</div>
                    <div className="info-value" style={{ fontFamily: 'monospace' }}>
                      {app.oldMeterNo}
                    </div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">新表号</div>
                    <div className="info-value" style={{ fontFamily: 'monospace' }}>
                      {app.newMeterNo || <span style={{ color: '#9ca3af' }}>未录入</span>}
                    </div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">气表类型</div>
                    <div className="info-value">{app.meterType || '—'}</div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">更换原因</div>
                    <div className="info-value">{app.replaceReason || '—'}</div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">截止日期</div>
                    <div
                      className={`info-value ${
                        app.deadlineDate && new Date(app.deadlineDate) < new Date() ? 'warn' : ''
                      }`}
                    >
                      {app.deadlineDate || '—'}
                    </div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">当前处理人</div>
                    <div className="info-value">{app.handlerName || '待分配'}</div>
                  </div>
                  <div className="info-row">
                    <div className="info-label">指派人</div>
                    <div className="info-value">{app.assigneeName || '—'}</div>
                  </div>
                  <div className="info-row" style={{ gridColumn: 'span 2' }}>
                    <div className="info-label">施工派单核对</div>
                    <div
                      className={`info-value ${!app.dispatchVerified ? 'warn' : ''}`}
                    >
                      {app.dispatchVerified
                        ? `✓ 已核对（${app.dispatchVerifiedBy} · ${app.dispatchVerifiedAt?.slice(0, 16)}）`
                        : '未完成（验收前必须核对）'}
                    </div>
                  </div>
                  <div className="info-row" style={{ gridColumn: 'span 2' }}>
                    <div className="info-label">异常原因</div>
                    <div className={`info-value ${app.exceptionReason ? 'warn' : ''}`}>
                      {app.exceptionReason || '—'}
                    </div>
                  </div>
                  <div className="info-row" style={{ gridColumn: 'span 2' }}>
                    <div className="info-label">下一步动作</div>
                    <div className="info-value">{app.nextAction || '—'}</div>
                  </div>
                </div>
              )}

              {activeTab === 'actions' && (
                <div>
                  {actions.length === 0 ? (
                    <div className="empty-state">当前角色在此状态下无可用办理操作，可切换角色后重试</div>
                  ) : (
                    <div className="grid-2">
                      <div className="form-field" style={{ gridColumn: 'span 2' }}>
                        <label>选择操作类型</label>
                        <select
                          value={actionType}
                          onChange={(e) => {
                            const sel = actions.find((a) => a.action === e.target.value);
                            setActionType(e.target.value as ActionType);
                            setToStatus(sel?.to || app.currentStatus);
                          }}
                        >
                          {actions.map((a) => (
                            <option key={a.action} value={a.action}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      {actions.find((a) => a.action === actionType)?.needAssignee && (
                        <div className="form-field">
                          <label>派发至处理人</label>
                          <select
                            value={assigneeId}
                            onChange={(e) => setAssigneeId(e.target.value)}
                          >
                            <option value="">请选择安检主管</option>
                            {users
                              .filter((u) => u.role === 'safety_supervisor')
                              .map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.realName}
                                </option>
                              ))}
                          </select>
                        </div>
                      )}
                      <div className="form-field">
                        <label>目标状态</label>
                        <input
                          value={
                            {
                              pending_dispatch: '待派发',
                              material_missing: '缺材料',
                              processing: '处理中',
                              returned_correction: '退回补正',
                              timeout_overdue: '超时逾期',
                              closed: '已关闭',
                            }[toStatus] || toStatus
                          }
                          disabled
                        />
                      </div>
                      <div className="form-field">
                        <label>办理备注（会记录到操作流水）</label>
                        <textarea
                          value={remark}
                          onChange={(e) => setRemark(e.target.value)}
                          placeholder="请输入办理说明（操作原因、现场情况等）"
                        />
                      </div>
                      {actions.find((a) => a.action === actionType)?.needException && (
                        <div className="form-field">
                          <label>异常原因</label>
                          <textarea
                            value={exceptionReason}
                            onChange={(e) => setExceptionReason(e.target.value)}
                            placeholder="标注异常原因，供后续处理人参考"
                          />
                        </div>
                      )}
                      <div className="form-field">
                        <label>下一步动作建议</label>
                        <input
                          value={nextAction}
                          onChange={(e) => setNextAction(e.target.value)}
                          placeholder="给后续处理人的指引"
                        />
                      </div>
                      <div className="form-field" style={{ gridColumn: 'span 2' }}>
                        <label>附加审计备注（仅记录，不展示在操作流水中）</label>
                        <textarea
                          value={auditNote}
                          onChange={(e) => setAuditNote(e.target.value)}
                          placeholder="可记录补充说明、协调过程等"
                        />
                      </div>
                      {actionType === 'confirm_acceptance' && (
                        <div
                          style={{
                            gridColumn: 'span 2',
                            padding: 12,
                            background: !isAcceptanceReady ? '#fef2f2' : '#dcfce7',
                            borderRadius: 6,
                            border: `1px solid ${!isAcceptanceReady ? '#fecaca' : '#bbf7d0'}`,
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 600,
                              marginBottom: 6,
                              color: !isAcceptanceReady ? '#991b1b' : '#166534',
                            }}
                          >
                            📋 验收确认前必须完成施工派单核对
                          </div>
                          <div style={{ fontSize: 12, color: '#6b7280' }}>
                            <div>
                              🔧 气表更换凭证：
                              {(detail.evidenceSummary.meter_replacement || []).length > 0
                                ? '✓ 已上传'
                                : '✗ 缺失'}
                            </div>
                            <div>
                              📋 施工派单核对：
                              {isDispatchVerified
                                ? '✓ 已核对完成'
                                : '✗ 未完成（安检主管需先执行 verify_dispatch）'}
                            </div>
                            <div>
                              ✅ 验收确认凭证：
                              {(detail.evidenceSummary.acceptance_confirmation || []).length > 0
                                ? '✓ 已上传'
                                : '✗ 缺失（必须上传）'}
                            </div>
                            <div>
                              🔍 试压检测凭证：
                              {(detail.evidenceSummary.pressure_test || []).length > 0
                                ? '✓ 已上传'
                                : '✗ 缺失（必须上传）'}
                            </div>
                          </div>
                          {!isDispatchVerified && (
                            <div
                              style={{
                                marginTop: 8,
                                padding: 8,
                                background: 'white',
                                borderRadius: 4,
                                fontSize: 12,
                                color: '#991b1b',
                              }}
                            >
                              ⚠️
                              后端拦截提示：验收前必须完成施工派单核对，即使前端绕过也会被直接拒绝并记录异常日志
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  {actions.length > 0 && (
                    <div
                      style={{
                        marginTop: 16,
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: 10,
                      }}
                    >
                      <button className="btn btn-default" onClick={() => navigate({ to: '/' })}>
                        取消
                      </button>
                      <button
                        className="btn btn-primary"
                        onClick={doAction}
                        disabled={
                          actioning ||
                          (actions.find((a) => a.action === actionType)?.needAssignee && !assigneeId)
                        }
                      >
                        {actioning ? '提交中...' : '确认办理'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'attachments' && (
                <div>
                  <div
                    className="card"
                    style={{ marginBottom: 16, border: '1px dashed #d1d5db', background: '#fafafa' }}
                  >
                    <div className="card-title">➕ 添加证据附件（模拟上传）</div>
                    <div className="grid-2">
                      <div className="form-field">
                        <label>证据类型</label>
                        <select
                          value={attType}
                          onChange={(e) => setAttType(e.target.value as EvidenceType)}
                        >
                          {EV_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label>文件名</label>
                        <input
                          value={attFileName}
                          onChange={(e) => setAttFileName(e.target.value)}
                          placeholder="例：客户换表申请.pdf"
                        />
                      </div>
                      <div className="form-field">
                        <label>文件大小（字节，可选）</label>
                        <input
                          value={attFileSize}
                          onChange={(e) => setAttFileSize(e.target.value)}
                          placeholder="留空则生成随机大小"
                        />
                      </div>
                      <div className="form-field" style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <button
                          className="btn btn-success"
                          onClick={uploadAttachment}
                          style={{ width: '100%', justifyContent: 'center' }}
                        >
                          确认添加
                        </button>
                      </div>
                    </div>
                  </div>
                  {detail.attachments.length === 0 ? (
                    <div className="empty-state">暂无附件</div>
                  ) : (
                    <table style={{ border: '1px solid #e5e7eb', borderRadius: 6 }}>
                      <thead>
                        <tr>
                          <th>类型</th>
                          <th>文件名</th>
                          <th>大小</th>
                          <th>上传人</th>
                          <th>上传时间</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.attachments.map((a) => (
                          <tr key={a.id}>
                            <td>
                              <span className="role-tag" style={{ fontSize: 11 }}>
                                {a.evidenceTypeLabel}
                              </span>
                            </td>
                            <td>📄 {a.fileName}</td>
                            <td>{a.fileSize ? `${Math.round(a.fileSize / 1024)}KB` : '—'}</td>
                            <td>{a.uploaderName}</td>
                            <td style={{ fontSize: 12, color: '#6b7280' }}>
                              {a.uploadedAt?.slice(0, 16)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {activeTab === 'records' &&
                (detail.records.length === 0 ? (
                  <div className="empty-state">暂无处理记录</div>
                ) : (
                  <div className="timeline">
                    {detail.records.map((r) => (
                      <div key={r.id} className="timeline-item">
                        <div className="timeline-title">
                          {r.fromStatus && (
                            <span
                              className="status-tag"
                              style={{ marginRight: 6, padding: '1px 6px', fontSize: 11 }}
                            >
                              {r.fromStatus}
                            </span>
                          )}
                          {r.fromStatus && r.toStatus && r.fromStatus !== r.toStatus && (
                            <span style={{ marginRight: 6, color: '#9ca3af' }}>→</span>
                          )}
                          {r.toStatus && r.fromStatus !== r.toStatus && (
                            <span
                              className="status-tag"
                              style={{ marginRight: 6, padding: '1px 6px', fontSize: 11 }}
                            >
                              {r.toStatus}
                            </span>
                          )}
                          <span className="role-tag">{r.actionType}</span>
                          {r.batchOperationId && (
                            <span
                              style={{
                                marginLeft: 6,
                                fontSize: 10,
                                padding: '1px 6px',
                                background: '#e0e7ff',
                                color: '#3730a3',
                                borderRadius: 4,
                              }}
                            >
                              批量操作 #{r.batchOperationId.slice(-6)}
                            </span>
                          )}
                        </div>
                        <div className="timeline-meta">
                          {r.operatorName}{' '}
                          <span className={`role-tag ${r.operatorRole}`} style={{ marginLeft: 6 }}>
                            {ROLE_LABELS[r.operatorRole as any] || r.operatorRole}
                          </span>{' '}
                          · {r.operationAt?.slice(0, 16)}
                        </div>
                        {r.remark && <div className="timeline-remark">{r.remark}</div>}
                      </div>
                    ))}
                  </div>
                ))}

              {activeTab === 'audits' && (
                <div>
                  <div style={{ marginBottom: 16, padding: 12, background: '#f8fafc', borderRadius: 6 }}>
                    <div className="grid-2">
                      <div className="form-field">
                        <label>备注类型</label>
                        <select
                          value={newAuditType}
                          onChange={(e) => setNewAuditType(e.target.value)}
                        >
                          <option value="general">一般备注</option>
                          <option value="exception">异常说明</option>
                          <option value="correction">补正记录</option>
                          <option value="approval">审批意见</option>
                        </select>
                      </div>
                      <div className="form-field" style={{ display: 'flex', alignItems: 'flex-end' }}>
                        <button
                          className="btn btn-primary"
                          onClick={addAuditNote}
                          disabled={addingAudit || !newAuditContent.trim()}
                          style={{ width: '100%', justifyContent: 'center' }}
                        >
                          {addingAudit ? '保存中...' : '添加备注'}
                        </button>
                      </div>
                      <div className="form-field" style={{ gridColumn: 'span 2' }}>
                        <label>备注内容</label>
                        <textarea
                          value={newAuditContent}
                          onChange={(e) => setNewAuditContent(e.target.value)}
                          placeholder="录入审计备注，永久留痕..."
                        />
                      </div>
                    </div>
                  </div>
                  {detail.audits.length === 0 ? (
                    <div className="empty-state">暂无审计备注</div>
                  ) : (
                    detail.audits.map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: 12,
                          marginBottom: 8,
                          background: '#fafafa',
                          borderRadius: 6,
                          borderLeft: '3px solid #2563eb',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                          <div style={{ fontWeight: 600 }}>
                            <span className="role-tag" style={{ marginRight: 8 }}>
                              {n.noteType === 'general'
                                ? '一般'
                                : n.noteType === 'exception'
                                  ? '异常'
                                  : n.noteType === 'correction'
                                    ? '补正'
                                    : '审批'}
                            </span>
                            {n.userName}{' '}
                            <span className={`role-tag ${n.userRole}`}>
                              {ROLE_LABELS[n.userRole as any] || ''}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: '#9ca3af' }}>
                            {n.createdAt?.slice(0, 16)}
                          </div>
                        </div>
                        <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.7 }}>{n.content}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'exceptions' &&
                (detail.exceptions.length === 0 ? (
                  <div className="empty-state">暂无异常记录</div>
                ) : (
                  detail.exceptions.map((e) => (
                    <div
                      key={e.id}
                      style={{
                        padding: 12,
                        marginBottom: 10,
                        background: e.isResolved ? '#f0fdf4' : '#fef2f2',
                        borderRadius: 6,
                        border: `1px solid ${e.isResolved ? '#bbf7d0' : '#fecaca'}`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            color: e.isResolved ? '#166534' : '#991b1b',
                          }}
                        >
                          {e.isResolved ? '✓ 已处理' : '⚠️ 未处理'} · {e.exceptionType}
                          {e.batchOperationId && (
                            <span style={{ marginLeft: 8, fontSize: 11, opacity: 0.75 }}>
                              批量#{e.batchOperationId.slice(-6)}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: '#6b7280' }}>{e.createdAt?.slice(0, 16)}</div>
                      </div>
                      <div style={{ fontSize: 13, color: '#374151' }}>{e.detail}</div>
                      {e.resolution && (
                        <div
                          style={{
                            marginTop: 6,
                            fontSize: 12,
                            color: '#166534',
                            padding: '6px 10px',
                            background: 'white',
                            borderRadius: 4,
                          }}
                        >
                          处理结果：{e.resolution}
                        </div>
                      )}
                    </div>
                  ))
                ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, overflow: 'hidden' }}>
            <div className="right-section">
              <div className="right-section-title">📎 证据完成度</div>
              {Object.entries(detail.evidenceSummary).map(([k, v]: any) => (
                <div key={k} className={`evidence-item ${v.length > 0 ? 'has' : 'empty'}`}>
                  <div className="evidence-header">
                    <span>
                      {
                        {
                          customer_application: '📄 客户申请',
                          identity_verification: '🪪 身份核验',
                          site_survey: '🏠 现场勘查',
                          meter_replacement: '🔧 气表更换',
                          construction_dispatch: '📋 施工派单',
                          acceptance_confirmation: '✅ 验收确认',
                          pressure_test: '🔍 试压检测',
                          other: '📎 其他',
                        }[k] || k
                      }
                    </span>
                    <span className={`evidence-status ${v.length > 0 ? 'ready' : 'missing'}`}>
                      {v.length > 0 ? `${v.length}份` : '缺失'}
                    </span>
                  </div>
                  {v.length > 0 && (
                    <div className="evidence-files">
                      {v.slice(0, 2).map((f: any) => (
                        <div key={f.id} className="evidence-file-row">
                          📄 {f.fileName}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {app.exceptionReason && (
              <div className="right-section" style={{ background: '#fef2f2' }}>
                <div className="right-section-title" style={{ color: '#991b1b' }}>
                  🚨 异常提示
                </div>
                <div style={{ fontSize: 13, color: '#7f1d1d', lineHeight: 1.7 }}>
                  {app.exceptionReason}
                </div>
                <div
                  style={{
                    marginTop: 10,
                    fontSize: 12,
                    color: '#991b1b',
                    paddingTop: 10,
                    borderTop: '1px dashed #fecaca',
                  }}
                >
                  <b>下一步动作：</b>
                  {app.nextAction || '待处理人决定'}
                </div>
              </div>
            )}

            <div className="right-section" style={{ flex: 1, minHeight: 180 }}>
              <div className="right-section-title">👥 账号与角色说明</div>
              <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.9 }}>
                {[
                  { r: '客服坐席', p: '派发单据、补齐材料、退回重提' },
                  { r: '安检主管', p: '气表更换、施工派单核对、退回补正' },
                  { r: '运营负责人', p: '验收确认、关闭、重开、标记逾期' },
                ].map((x) => (
                  <div key={x.r} style={{ marginBottom: 8 }}>
                    <b style={{ color: '#1f2937' }}>{x.r}</b>
                    <br />
                    <span style={{ paddingLeft: 12 }}>{x.p}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 80,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '10px 20px',
            borderRadius: 8,
            background: toast.type === 'error' ? '#dc2626' : '#16a34a',
            color: 'white',
            zIndex: 2000,
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            maxWidth: 500,
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export const Route = createFileRoute('/applications/$id')({
  component: DetailPageInner,
});
