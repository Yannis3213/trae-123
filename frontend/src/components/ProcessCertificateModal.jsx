import { useState, useEffect } from 'preact/hooks';
import { api } from '../api.js';

const PROCESSING_RESULTS = ['顺利办结', '缺料', '退回补正', '状态冲突'];

function getNextRole(targetStatus) {
  if (['待签收', '异常回传', '退回补正'].includes(targetStatus)) return '招生顾问';
  if (['签收完成', '缺料', '状态冲突'].includes(targetStatus)) return '教务主管';
  return '校务负责人';
}

export default function ProcessCertificateModal({
  app,
  user,
  users,
  selectedIds,
  selectedApps,
  onClose,
  onSuccess,
}) {
  const isBatch = !!selectedIds && selectedIds.length > 0;
  const [transitions, setTransitions] = useState([]);
  const [loadingTransitions, setLoadingTransitions] = useState(true);
  const [targetStatus, setTargetStatus] = useState('');
  const [processingResult, setProcessingResult] = useState('');
  const [processingNote, setProcessingNote] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [auditRemark, setAuditRemark] = useState('');
  const [nextHandler, setNextHandler] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user?.role) return;
    setLoadingTransitions(true);

    let fetchPromise;
    if (isBatch) {
      fetchPromise = api.getBatchTransitions(selectedIds, user.role);
    } else {
      fetchPromise = app?.id
        ? api.getTransitions(app.id, user.role)
        : Promise.resolve([]);
    }

    fetchPromise
      .then((data) => {
        setTransitions(data || []);
        if (data && data.length > 0) setTargetStatus(data[0].target);
      })
      .catch(() => setTransitions([]))
      .finally(() => setLoadingTransitions(false));
  }, [isBatch, app?.id, user?.role, selectedIds?.join(',')]);

  const selectedTransition = transitions.find((t) => t.target === targetStatus);
  const isFinalConfirm = isBatch
    ? targetStatus === '顺利办结' && user.role === '校务负责人'
    : app?.status === '顺利办结' && targetStatus === '顺利办结' && user.role === '校务负责人';

  const needsReturnReason = ['退回补正', '异常回传', '待签收'].includes(targetStatus);
  const needsProcessingResult = PROCESSING_RESULTS.includes(targetStatus) || isFinalConfirm;
  const nextRole = targetStatus ? getNextRole(targetStatus) : null;
  const needsNextHandler = targetStatus && nextRole && nextRole !== user.role;

  const handleSubmit = async () => {
    if (needsReturnReason && !returnReason.trim()) {
      alert('请填写退回/异常原因');
      return;
    }

    const payload = {
      operator: user.realName,
      operatorRole: user.role,
      targetStatus,
      processingResult: processingResult || (isFinalConfirm ? '顺利办结' : undefined),
      processingNote: processingNote || undefined,
      returnReason: returnReason || undefined,
      auditRemark: auditRemark || (isFinalConfirm ? '校务负责人最终顺利办结' : undefined),
      nextHandler: nextHandler || undefined,
      nextHandlerRole: needsNextHandler ? nextRole : undefined,
    };

    setSubmitting(true);
    try {
      await onSuccess(payload);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingTransitions) {
    return (
      <div style={{ textAlign: 'center', padding: '30px 0', color: '#909399' }}>
        加载可用操作...
      </div>
    );
  }

  if (transitions.length === 0) {
    return (
      <div>
        <div class="result-display" style={{ marginBottom: 16 }}>
          <label>{isBatch ? '已选证书申请单' : '当前证书申请单'}</label>
          <div>
            {isBatch ? (
              <span>共 <strong>{selectedIds.length}</strong> 条 · 覆盖 {selectedApps ? new Set(selectedApps.map((a) => a.status)).size : '-'} 种状态</span>
            ) : (
              <>
                <span class={`tag tag-status-${app?.status}`}>{app?.status}</span>
                <strong style={{ margin: '0 8px' }}>{app?.applicationNo}</strong>
              </>
            )}
          </div>
        </div>
        <div style={{ textAlign: 'center', padding: '30px 0', color: '#f56c6c', fontSize: 14 }}>
          ⚠️ {isBatch
            ? '已选证书申请单在此岗位下无可公共执行的操作'
            : `当前状态「${app?.status}」下，${user?.role}无可执行操作`}
          <br />
          <span style={{ color: '#909399', fontSize: 12 }}>
            {isBatch
              ? '请选择状态一致或支持相同操作的证书申请单'
              : '该证书申请单当前需由其他岗位处理'}
          </span>
        </div>
        <div class="modal-footer" style={{ padding: '12px 0 0', borderTop: '1px solid #ebeef5', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button class="btn btn-default" onClick={onClose}>关闭</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div class="result-display">
        <label>{isBatch ? '已选证书申请单' : '当前证书申请单'}</label>
        <div>
          {isBatch ? (
            <>
              共 <strong>{selectedIds.length}</strong> 条
              {selectedApps && selectedApps.length > 0 && (
                <span style={{ marginLeft: 12, color: '#909399', fontSize: 13 }}>
                  状态：{[...new Set(selectedApps.map((a) => a.status))].map((s) =>
                    <span key={s} class={`tag tag-status-${s}`} style={{ marginRight: 4 }}>{s}</span>
                  )}
                </span>
              )}
            </>
          ) : (
            <>
              <span class={`tag tag-status-${app?.status}`}>{app?.status}</span>
              <strong style={{ margin: '0 8px' }}>{app?.applicationNo}</strong>
              <span style={{ color: '#606266' }}>{app?.studentName} - {app?.certificateType}（{app?.certificateLevel}）</span>
            </>
          )}
        </div>
        <div style={{ marginTop: 6, fontSize: 12, color: '#909399' }}>
          当前岗位：{user?.role}（{user?.realName}） · 可执行 {transitions.length} 项操作
        </div>
      </div>

      <div style={{ height: 16 }} />

      <div class="form-group">
        <label class="required">流转操作（根据当前状态和岗位「{user?.role}」）</label>
        <div class="process-actions">
          {transitions.map((t) => (
            <label key={t.target} style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              padding: '8px 12px',
              border: `1px solid ${targetStatus === t.target ? '#409eff' : '#dcdfe6'}`,
              borderRadius: 4,
              background: targetStatus === t.target ? '#ecf5ff' : '#fff',
              cursor: 'pointer',
            }}>
              <input
                type="radio"
                name="targetStatus"
                checked={targetStatus === t.target}
                onChange={() => setTargetStatus(t.target)}
                style={{ marginTop: 2 }}
              />
              <span>
                <span class={`tag tag-status-${t.target}`}>{t.target}</span>
                <span style={{ marginLeft: 8, fontSize: 13, color: '#606266' }}>{t.label}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      {needsProcessingResult && (
        <div class="form-group">
          <label>{isFinalConfirm ? '处理结果' : '处理结果（可选）'}</label>
          <select value={processingResult} onInput={(e) => setProcessingResult(e.target.value)}>
            <option value="">请选择</option>
            {PROCESSING_RESULTS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      )}

      {needsNextHandler && (
        <div class="form-group">
          <label>下一处理人（{nextRole}）</label>
          <select
            value={nextHandler}
            onInput={(e) => setNextHandler(e.target.value)}
          >
            <option value="">自动分配</option>
            {users?.filter((u) => u.role === nextRole).map((u) => (
              <option key={u.id} value={u.realName}>{u.realName}（{u.role}）</option>
            ))}
          </select>
        </div>
      )}

      {needsReturnReason && (
        <div class="form-group">
          <label class="required">退回/异常原因</label>
          <textarea
            value={returnReason}
            onInput={(e) => setReturnReason(e.target.value)}
            placeholder="请详细说明退回或异常原因，将写入审计轨迹"
          />
        </div>
      )}

      <div class="form-group">
        <label>处理备注</label>
        <textarea
          value={processingNote}
          onInput={(e) => setProcessingNote(e.target.value)}
          placeholder="请填写处理过程说明"
        />
      </div>

      <div class="form-group">
        <label>审计备注</label>
        <textarea
          value={auditRemark}
          onInput={(e) => setAuditRemark(e.target.value)}
          placeholder="请填写审计备注（将写入审计轨迹）"
        />
      </div>

      <div class="modal-footer" style={{ padding: '12px 0 0', margin: '20px 0 0', borderTop: '1px solid #ebeef5', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button class="btn btn-default" onClick={onClose} disabled={submitting}>取消</button>
        <button class="btn btn-primary" onClick={handleSubmit} disabled={submitting || !targetStatus}>
          {submitting ? '处理中...' : `确认${isBatch ? '批量' : ''}：${selectedTransition?.label || targetStatus}`}
        </button>
      </div>
    </div>
  );
}
