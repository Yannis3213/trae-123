import { useState } from 'preact/hooks';

const ROLE_ACTIONS = {
  招生顾问: [
    { status: '异常回传', label: '异常回传', color: 'danger' },
    { status: '签收完成', label: '转交教务主管（签收完成）', color: 'success' },
  ],
  教务主管: [
    { status: '签收完成', label: '继续处理中', color: 'default' },
    { status: '缺料', label: '标记缺料', color: 'warning' },
    { status: '退回补正', label: '退回补正（回招生顾问）', color: 'warning' },
    { status: '状态冲突', label: '标记状态冲突', color: 'danger' },
    { status: '顺利办结', label: '建议顺利办结（转校务负责人）', color: 'success' },
  ],
  校务负责人: [
    { status: '顺利办结', label: '最终顺利办结', color: 'success' },
    { status: '超时', label: '标记超时', color: 'danger' },
    { status: '退回补正', label: '退回补正', color: 'warning' },
    { status: '缺料', label: '标记缺料', color: 'warning' },
    { status: '待签收', label: '退回至待签收', color: 'default' },
  ],
};

const PROCESSING_RESULTS = ['顺利办结', '缺料', '退回补正', '状态冲突'];

export default function ProcessCertificateModal({ app, user, users, onClose, onSuccess }) {
  const roleActions = ROLE_ACTIONS[user.role] || [];
  const [targetStatus, setTargetStatus] = useState(roleActions[0]?.status || '');
  const [processingResult, setProcessingResult] = useState('');
  const [processingNote, setProcessingNote] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [auditRemark, setAuditRemark] = useState('');
  const [nextHandler, setNextHandler] = useState('');
  const [loading, setLoading] = useState(false);

  const getNextRole = (status) => {
    if (['退回补正', '异常回传', '待签收'].includes(status)) return '招生顾问';
    if (status === '签收完成' || status === '缺料' || status === '状态冲突') return '教务主管';
    if (['顺利办结', '超时'].includes(status)) return '校务负责人';
    return user.role;
  };

  const handleSubmit = async () => {
    const nextRole = getNextRole(targetStatus);
    const payload = {
      operator: user.realName,
      operatorRole: user.role,
      targetStatus,
      processingResult: processingResult || undefined,
      processingNote: processingNote || undefined,
      returnReason: returnReason || undefined,
      auditRemark: auditRemark || undefined,
      nextHandler: nextHandler || users?.find((u) => u.role === nextRole)?.realName,
      nextHandlerRole: nextRole,
    };
    setLoading(true);
    try {
      await onSuccess(payload);
    } finally {
      setLoading(false);
    }
  };

  const needsReturnReason = ['退回补正', '异常回传'].includes(targetStatus);
  const needsNextHandler = targetStatus === '签收完成' || targetStatus === '顺利办结';

  const nextRole = getNextRole(targetStatus);

  return (
    <div>
      <div class="result-display">
        <label>当前证书申请单</label>
        <div>
          <span class={`tag tag-status-${app.status}`}>{app.status}</span>
          <strong style={{ margin: '0 8px' }}>{app.applicationNo}</strong>
          <span style={{ color: '#606266' }}>{app.studentName} - {app.certificateType}（{app.certificateLevel}）</span>
        </div>
      </div>

      <div style={{ height: 16 }} />

      <div class="form-group">
        <label class="required">流转操作</label>
        <div class="process-actions">
          {roleActions.map((a) => (
            <label key={a.status} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', border: `1px solid ${targetStatus === a.status ? '#409eff' : '#dcdfe6'}`, borderRadius: 4, background: targetStatus === a.status ? '#ecf5ff' : '#fff', cursor: 'pointer' }}>
              <input
                type="radio"
                name="targetStatus"
                checked={targetStatus === a.status}
                onChange={() => setTargetStatus(a.status)}
              />
              <span>
                <span class={`tag tag-status-${a.status}`}>{a.status}</span>
                <span style={{ marginLeft: 8 }}>{a.label}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      {PROCESSING_RESULTS.includes(targetStatus) && (
        <div class="form-group">
          <label>处理结果</label>
          <select value={processingResult} onInput={(e) => setProcessingResult(e.target.value)}>
            <option value="">请选择（可选）</option>
            {PROCESSING_RESULTS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      )}

      {needsNextHandler && (
        <div class="form-group">
          <label>下一处理人</label>
          <select
            value={nextHandler}
            onInput={(e) => setNextHandler(e.target.value)}
          >
            <option value="">（默认同岗位人员）</option>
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
            placeholder="请详细说明退回或异常原因"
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
        <button class="btn btn-default" onClick={onClose} disabled={loading}>取消</button>
        <button class="btn btn-primary" onClick={handleSubmit} disabled={loading}>
          {loading ? '处理中...' : '确认处理'}
        </button>
      </div>
    </div>
  );
}
