import { component$, useSignal, useVisibleTask$, useComputed$, $ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { Link } from '@builder.io/qwik-city';
import { api, STATUS_MAP } from '../../../utils/api';

export default component$(() => {
  const detail = useSignal<any>(null);
  const evidence = useSignal<any>(null);
  const loading = useSignal(true);
  const error = useSignal('');
  const user = useSignal<any>(null);
  const actionResult = useSignal('normal');
  const actionNotes = useSignal('');
  const returnNotes = useSignal('');
  const resubmitNotes = useSignal('');
  const auditNote = useSignal('');
  const submitting = useSignal(false);
  const message = useSignal({ type: '', text: '' });
  const appId = useSignal('');
  const newEvidenceType = useSignal('gas_opening');
  const newEvidenceName = useSignal('');
  const newEvidenceDesc = useSignal('');

  const loadApplication = $(async () => {
    loading.value = true;
    error.value = '';
    try {
      const data = await api.getApplication(appId.value);
      detail.value = data;
      try {
        evidence.value = await api.getEvidence(appId.value);
      } catch {
        evidence.value = null;
      }
    } catch (e: any) {
      error.value = e.message || '加载失败';
    } finally {
      loading.value = false;
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async () => {
    const pathParts = window.location.pathname.split('/');
    const id = pathParts[pathParts.length - 1];
    appId.value = id;
    user.value = JSON.parse(localStorage.getItem('gas_user') || 'null');
    await loadApplication();
  });

  const appData = useComputed$(() => detail.value?.application || {});
  const records = useComputed$(() => detail.value?.processing_records || []);
  const notes = useComputed$(() => detail.value?.audit_notes || []);
  const exceptionLogs = useComputed$(() => detail.value?.exception_logs || []);
  const appStatus = useComputed$(() => detail.value?.application?.status || '');
  const correctionCount = useComputed$(() => detail.value?.application?.correction_count || 0);
  const lastCorrectionReason = useComputed$(() => detail.value?.application?.last_correction_reason || '');
  const lastCorrectionAt = useComputed$(() => detail.value?.application?.last_correction_at || '');
  const lastHandlerName = useComputed$(() => detail.value?.application?.last_handler_name || '');

  const canProcess = useComputed$(() => {
    const r = user.value?.role || '';
    const s = detail.value?.application?.status || '';
    if (r === 'safety_supervisor' && (s === 'pending_dispatch' || s === 'processing')) return true;
    if (r === 'operations_manager' && s === 'pending_review') return true;
    return false;
  });

  const canReturn = useComputed$(() => {
    const r = user.value?.role || '';
    const s = detail.value?.application?.status || '';
    if (r === 'safety_supervisor' && (s === 'pending_dispatch' || s === 'processing')) return true;
    if (r === 'operations_manager' && s === 'pending_review') return true;
    return false;
  });

  const canAddNotes = useComputed$(() => {
    const r = user.value?.role || '';
    const s = detail.value?.application?.status || '';
    if (r === 'customer_service' && s === 'returned') return true;
    if (r === 'safety_supervisor' || r === 'operations_manager') return true;
    return false;
  });

  const canResubmit = useComputed$(() => {
    const r = user.value?.role || '';
    const s = detail.value?.application?.status || '';
    if (r === 'customer_service' && s === 'returned') return true;
    return false;
  });

  const canAddAttachment = useComputed$(() => {
    const r = user.value?.role || '';
    const s = detail.value?.application?.status || '';
    if (r === 'safety_supervisor' && (s === 'processing' || s === 'pending_dispatch')) return true;
    if (r === 'operations_manager' && s === 'pending_review') return true;
    if (r === 'customer_service' && s === 'returned') return true;
    return false;
  });

  const latestException = useComputed$(() => {
    const exceptions = detail.value?.exception_logs || [];
    if (exceptions.length === 0) return null;
    for (let i = 0; i < exceptions.length; i++) {
      if (exceptions[i].type === 'returned' || exceptions[i].type === 'missing_materials') {
        return exceptions[i];
      }
    }
    return exceptions[0];
  });

  const latestCorrectionRecord = useComputed$(() => {
    const recs = records.value;
    for (let i = recs.length - 1; i >= 0; i--) {
      const r = recs[i];
      if (r.result === 'returned' || r.result === 'missing_materials' || (r.action && r.action.includes('补正'))) {
        return { index: i, record: r };
      }
    }
    return null;
  });

  const getCorrectionNumber = (recordIndex: number) => {
    let num = 0;
    for (let i = 0; i <= recordIndex && i < records.value.length; i++) {
      const r = records.value[i];
      if (r.result === 'returned' || r.result === 'missing_materials') {
        num++;
      }
    }
    return num;
  };

  const scrollToLatestCorrection = $(() => {
    const el = document.getElementById('latest-correction-record');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });

  const displayCorrectionReason = useComputed$(() => {
    if (lastCorrectionReason.value) return lastCorrectionReason.value;
    if (latestException.value?.reason) return latestException.value.reason;
    if (latestException.value?.description) return latestException.value.description;
    if (latestException.value?.notes) return latestException.value.notes;
    return '暂无详细说明';
  });

  const handleProcess = $(async () => {
    submitting.value = true;
    try {
      const currentApp = detail.value?.application;
      await api.processApplication(appId.value, {
        action: user.value?.role === 'safety_supervisor' && currentApp?.status === 'pending_dispatch' ? '接单处理' : '提交审核',
        result: actionResult.value,
        notes: actionNotes.value,
        version: currentApp?.version || 1,
      });
      message.value = { type: 'success', text: '处理成功' };
      actionNotes.value = '';
      await loadApplication();
    } catch (e: any) {
      message.value = { type: 'error', text: e.message || '操作失败' };
    } finally {
      submitting.value = false;
    }
  });

  const handleReturn = $(async () => {
    submitting.value = true;
    try {
      const currentApp = detail.value?.application;
      await api.returnApplication(appId.value, {
        notes: returnNotes.value,
        version: currentApp?.version || 1,
      });
      message.value = { type: 'success', text: '退回成功' };
      returnNotes.value = '';
      await loadApplication();
    } catch (e: any) {
      message.value = { type: 'error', text: e.message || '操作失败' };
    } finally {
      submitting.value = false;
    }
  });

  const handleResubmit = $(async () => {
    submitting.value = true;
    try {
      const currentApp = detail.value?.application;
      await api.resubmitApplication(appId.value, {
        notes: resubmitNotes.value,
        version: currentApp?.version || 1,
      });
      message.value = { type: 'success', text: '补正提交成功' };
      resubmitNotes.value = '';
      await loadApplication();
    } catch (e: any) {
      message.value = { type: 'error', text: e.message || '操作失败' };
    } finally {
      submitting.value = false;
    }
  });

  const handleAddNote = $(async () => {
    submitting.value = true;
    try {
      await api.addAuditNote(appId.value, auditNote.value);
      message.value = { type: 'success', text: '备注添加成功' };
      auditNote.value = '';
      await loadApplication();
    } catch (e: any) {
      message.value = { type: 'error', text: e.message || '操作失败' };
    } finally {
      submitting.value = false;
    }
  });

  const handleAddAttachment = $(async () => {
    submitting.value = true;
    try {
      await api.addAttachment(appId.value, {
        evidence_type: newEvidenceType.value,
        file_name: newEvidenceName.value,
        description: newEvidenceDesc.value,
      });
      message.value = { type: 'success', text: '凭证添加成功' };
      newEvidenceName.value = '';
      newEvidenceDesc.value = '';
      await loadApplication();
    } catch (e: any) {
      message.value = { type: 'error', text: e.message || '操作失败' };
    } finally {
      submitting.value = false;
    }
  });

  const evidenceLabels: Record<string, string> = {
    gas_opening: '燃气开户',
    document_verification: '资料核验',
    ignition_appointment: '点火预约',
  };

  const formatTime = (t: string | null | undefined) => {
    if (!t) return '-';
    try {
      return new Date(t).toLocaleString('zh-CN');
    } catch {
      return t;
    }
  };

  return (
    <div>
      <Link href="/applications" class="back-link">← 返回申请队列</Link>

      {loading.value && <div class="loading">加载中</div>}
      {error.value && <div class="alert alert-error">{error.value}</div>}

      {detail.value && (
        <>
          <div class="page-header">
            <h1>申请详情 - {appData.value.applicant_name}</h1>
            <span class={`status-badge status-${appStatus.value}`}>
              {STATUS_MAP[appStatus.value] || appStatus.value}
            </span>
          </div>

          {message.value.text && (
            <div class={`alert alert-${message.value.type}`}>{message.value.text}</div>
          )}

          {appStatus.value === 'returned' && (
            <div class="correction-alert correction-alert-warning">
              <div class="correction-alert-header">
                <span class="correction-alert-icon">⚠️</span>
                <span class="correction-alert-title">补正待办</span>
                <span class="correction-badge correction-badge-orange">第 {correctionCount.value} 次补正</span>
              </div>
              <div class="correction-alert-body">
                <div class="correction-info-row">
                  <span class="correction-info-label">最近补正原因：</span>
                  <span class="correction-info-value">{displayCorrectionReason.value}</span>
                </div>
                {lastHandlerName.value && (
                  <div class="correction-info-row">
                    <span class="correction-info-label">上次处理人：</span>
                    <span class="correction-info-value">{lastHandlerName.value}</span>
                  </div>
                )}
                {lastCorrectionAt.value && (
                  <div class="correction-info-row">
                    <span class="correction-info-label">补正时间：</span>
                    <span class="correction-info-value">{formatTime(lastCorrectionAt.value)}</span>
                  </div>
                )}
              </div>
              {canResubmit.value && (
                <div class="correction-alert-action">
                  <button
                    class="btn btn-primary"
                    onClick$={() => {
                      const el = document.querySelector('.action-panel');
                      if (el) el.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    补正提交
                  </button>
                </div>
              )}
            </div>
          )}

          {appStatus.value === 'pending_dispatch' && correctionCount.value > 0 && (
            <div class="correction-alert correction-alert-info">
              <div class="correction-alert-header">
                <span class="correction-alert-icon">🔄</span>
                <span class="correction-alert-title">补正后待重新派发</span>
                <span class="correction-badge correction-badge-blue">第 {correctionCount.value} 次补正</span>
              </div>
              <div class="correction-alert-body">
                <div class="correction-info-row">
                  <span class="correction-info-label">最近补正原因：</span>
                  <span class="correction-info-value">{displayCorrectionReason.value}</span>
                </div>
                {lastHandlerName.value && (
                  <div class="correction-info-row">
                    <span class="correction-info-label">上次处理人：</span>
                    <span class="correction-info-value">{lastHandlerName.value}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div class="section">
            <h3 class="section-title">基本信息</h3>
            <div class="card">
              <div class="card-body">
                <div class="detail-grid">
                  <div class="detail-item">
                    <span class="label">申请ID</span>
                    <span class="value">{appData.value.id}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">申请人</span>
                    <span class="value">{appData.value.applicant_name}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">电话</span>
                    <span class="value">{appData.value.applicant_phone}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">地址</span>
                    <span class="value">{appData.value.address}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">燃气类型</span>
                    <span class="value">{appData.value.gas_type}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">状态</span>
                    <span class="value">
                      <span class={`status-badge status-${appStatus.value}`}>
                        {STATUS_MAP[appStatus.value] || appStatus.value}
                      </span>
                    </span>
                  </div>
                  <div class="detail-item">
                    <span class="label">当前处理人</span>
                    <span class="value">{appData.value.current_handler_name || appData.value.current_handler_id || '无'}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">截止日期</span>
                    <span class="value">{formatTime(appData.value.deadline)}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">版本</span>
                    <span class="value">v{appData.value.version || 1}</span>
                  </div>
                  <div class="detail-item">
                    <span class="label">创建时间</span>
                    <span class="value">{formatTime(appData.value.created_at)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="section">
            <h3 class="section-title">凭证信息</h3>
            <div class="evidence-grid">
              {Object.entries(evidenceLabels).map(([key, label]) => {
                const items = evidence.value?.evidence?.[key] || [];
                const hasItems = items.length > 0;
                return (
                  <div key={key} class={`evidence-card ${hasItems ? 'has-evidence' : 'no-evidence'}`}>
                    <h4>{label}</h4>
                    {hasItems ? (
                      items.map((item: any, idx: number) => (
                        <div key={idx} class="evidence-item present">
                          ✓ {item.file_name}
                          {item.description && <span style="color:var(--text-secondary);margin-left:8px;">- {item.description}</span>}
                        </div>
                      ))
                    ) : (
                      <div class="evidence-item missing">✗ 暂无凭证</div>
                    )}
                  </div>
                );
              })}
            </div>
            {evidence.value?.missing_types && evidence.value.missing_types.length > 0 && (
              <div class="alert alert-warning" style="margin-top: 12px;">
                缺少凭证类型：{evidence.value.missing_types.map((t: string) => evidenceLabels[t] || t).join('、')}
              </div>
            )}
          </div>

          {canAddAttachment.value && (
            <div class="section">
              <h3 class="section-title">添加凭证</h3>
              <div class="card">
                <div class="card-body">
                  <div class="form-row">
                    <div class="form-group" style="flex:1;">
                      <label>凭证类型</label>
                      <select
                        class="form-control"
                        value={newEvidenceType.value}
                        onChange$={(e) => (newEvidenceType.value = (e.target as HTMLSelectElement).value)}
                      >
                        <option value="gas_opening">燃气开户</option>
                        <option value="document_verification">资料核验</option>
                        <option value="ignition_appointment">点火预约</option>
                      </select>
                    </div>
                    <div class="form-group" style="flex:1;">
                      <label>文件名</label>
                      <input
                        type="text"
                        class="form-control"
                        placeholder="如：王明-开户凭证.pdf"
                        value={newEvidenceName.value}
                        onInput$={(e) => (newEvidenceName.value = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                    <div class="form-group" style="flex:1;">
                      <label>描述</label>
                      <input
                        type="text"
                        class="form-control"
                        placeholder="凭证说明"
                        value={newEvidenceDesc.value}
                        onInput$={(e) => (newEvidenceDesc.value = (e.target as HTMLInputElement).value)}
                      />
                    </div>
                  </div>
                  <button
                    class="btn btn-secondary"
                    disabled={submitting.value || !newEvidenceName.value}
                    onClick$={handleAddAttachment}
                  >
                    {submitting.value ? '添加中...' : '添加凭证'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {records.value.length > 0 && (
            <div class="section">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                <h3 class="section-title" style="margin-bottom: 0;">处理记录</h3>
                {latestCorrectionRecord.value && (
                  <button
                    class="btn btn-secondary btn-sm"
                    onClick$={scrollToLatestCorrection}
                  >
                    📍 定位到最新补正
                  </button>
                )}
              </div>
              <div class="card">
                <div class="card-body">
                  <div class="timeline">
                    {records.value.map((record: any, idx: number) => {
                      const isReturned = record.result === 'returned' || record.result === 'missing_materials';
                      const isCorrection = record.action && record.action.includes('补正');
                      const isLatest = latestCorrectionRecord.value && latestCorrectionRecord.value.index === idx;
                      const correctionNum = isReturned ? getCorrectionNumber(idx) : 0;
                      return (
                        <div
                          key={idx}
                          id={isLatest ? 'latest-correction-record' : undefined}
                          class={`timeline-item ${isReturned ? 'timeline-returned' : ''} ${isCorrection ? 'timeline-correction' : ''} ${isLatest ? 'timeline-latest-correction' : ''}`}
                        >
                          <div class="timeline-dot"></div>
                          <div class="timeline-content">
                            <div class="timeline-header">
                              <strong>{record.action}</strong>
                              {record.result && (
                                <span class={`result-badge result-${record.result}`}>{record.result}</span>
                              )}
                              {isReturned && correctionNum > 0 && (
                                <span class="correction-badge correction-badge-sm correction-badge-orange">
                                  第{correctionNum}次补正
                                </span>
                              )}
                              {isCorrection && (
                                <span class="correction-badge correction-badge-sm correction-badge-green">
                                  补正提交
                                </span>
                              )}
                              <span class="timeline-time">{formatTime(record.created_at)}</span>
                            </div>
                            {record.notes && <p style="color: var(--text-secondary); margin-top: 4px;">{record.notes}</p>}
                            {record.operator_name && (
                              <p style="font-size: 12px; color: var(--text-light); margin-top: 2px;">
                                操作人：{record.operator_name || record.operator_id || '未知'}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {notes.value.length > 0 && (
            <div class="section">
              <h3 class="section-title">审核备注</h3>
              <div class="card">
                <div class="card-body">
                  <ul class="notes-list">
                    {notes.value.map((note: any, idx: number) => (
                      <li key={idx}>
                        <span class="note-author">操作人ID: {note.operator_id}</span>
                        <span style="color: var(--text-light); margin: 0 8px; font-size: 0.85em;">{formatTime(note.created_at)}</span>
                        <span>{note.content}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {exceptionLogs.value.length > 0 && (
            <div class="section">
              <h3 class="section-title">异常日志</h3>
              <div class="card">
                <div class="card-body">
                  <div class="exception-log-list">
                    {exceptionLogs.value.map((log: any, idx: number) => {
                      const logType = log.type || 'unknown';
                      const isOverdue = logType === 'overdue';
                      const isWarning = logType === 'missing_materials' || logType === 'returned';
                      return (
                        <div
                          key={idx}
                          class={`exception-log-item ${isOverdue ? 'exception-overdue' : ''} ${isWarning ? 'exception-warning' : ''}`}
                        >
                          <div class="exception-log-header">
                            <span class={`exception-type-badge exception-type-${logType}`}>
                              {log.type_label || logType}
                            </span>
                            <span class="exception-log-time">{formatTime(log.created_at)}</span>
                          </div>
                          <div class="exception-log-reason">
                            {log.reason || log.description || log.notes || '无详细说明'}
                          </div>
                          {(log.operator_name || log.operator_id) && (
                            <div class="exception-log-operator">
                              操作人：{log.operator_name || log.operator_id}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {canAddNotes.value && (
            <div class="section">
              <h3 class="section-title">添加审核备注</h3>
              <div class="card">
                <div class="card-body">
                  <div class="form-group">
                    <textarea
                      class="form-control"
                      placeholder="输入备注内容..."
                      value={auditNote.value}
                      rows={3}
                      onInput$={(e) => (auditNote.value = (e.target as HTMLTextAreaElement).value)}
                    />
                  </div>
                  <button
                    class="btn btn-secondary"
                    disabled={submitting.value || !auditNote.value}
                    onClick$={handleAddNote}
                  >
                    {submitting.value ? '提交中...' : '添加备注'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {canProcess.value && (
            <div class={`action-panel ${appStatus.value === 'pending_dispatch' && correctionCount.value > 0 ? 'action-panel-redispatch' : ''}`}>
              <h3>
                {appStatus.value === 'pending_dispatch' && correctionCount.value > 0 && user.value?.role === 'safety_supervisor'
                  ? '重新接单处理'
                  : '处理申请'}
              </h3>
              <div class="form-group">
                <label>处理结果</label>
                <select
                  class="form-control"
                  value={actionResult.value}
                  onChange$={(e) => (actionResult.value = (e.target as HTMLSelectElement).value)}
                >
                  <option value="normal">正常</option>
                  <option value="missing_materials">资料不全</option>
                  <option value="overdue">逾期</option>
                </select>
              </div>
              <div class="form-group">
                <label>处理备注</label>
                <textarea
                  class="form-control"
                  placeholder="输入处理备注..."
                  value={actionNotes.value}
                  rows={3}
                  onInput$={(e) => (actionNotes.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <button
                class={`btn ${appStatus.value === 'pending_dispatch' && correctionCount.value > 0 && user.value?.role === 'safety_supervisor' ? 'btn-primary' : 'btn-primary'}`}
                disabled={submitting.value}
                onClick$={handleProcess}
              >
                {submitting.value
                  ? '提交中...'
                  : appStatus.value === 'pending_dispatch' && correctionCount.value > 0 && user.value?.role === 'safety_supervisor'
                  ? '重新接单'
                  : '提交处理'}
              </button>
            </div>
          )}

          {canReturn.value && (
            <div class="action-panel" style="margin-top: 16px; background: #fff3e0;">
              <h3 style="color: #e65100;">退回申请</h3>
              <div class="form-group">
                <label>退回原因</label>
                <textarea
                  class="form-control"
                  placeholder="输入退回原因..."
                  value={returnNotes.value}
                  rows={3}
                  onInput$={(e) => (returnNotes.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <button
                class="btn btn-danger"
                disabled={submitting.value || !returnNotes.value}
                onClick$={handleReturn}
              >
                {submitting.value ? '提交中...' : '确认退回'}
              </button>
            </div>
          )}

          {canResubmit.value && (
            <div class="action-panel" style="margin-top: 16px; background: #e8f5e9;">
              <h3 style="color: #2e7d32;">补正提交</h3>
              <div class="form-group">
                <label>补正说明</label>
                <textarea
                  class="form-control"
                  placeholder="输入补正说明..."
                  value={resubmitNotes.value}
                  rows={3}
                  onInput$={(e) => (resubmitNotes.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <button
                class="btn btn-primary"
                disabled={submitting.value || !resubmitNotes.value}
                onClick$={handleResubmit}
              >
                {submitting.value ? '提交中...' : '确认补正提交'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: '申请详情 - 燃气开户系统',
};
