import { component$, useSignal, useVisibleTask$, $ } from '@builder.io/qwik';
import { type DocumentHead, useNavigate, routeLoader$ } from '@builder.io/qwik-city';
import {
  getInspection,
  processInspection,
  formatDate,
  deadlineDiff,
  listUsers,
  getStoredUser,
  uploadAttachment,
} from '~/api';
import type { FirstInspection, ProcessRequest, User, InspectionStatus, WarningLevel, Role } from '~/types';
import { STATUS_LABEL, STATUS_COLOR, WARNING_LABEL, WARNING_COLOR, ROLE_LABEL, ACTION_LABEL } from '~/types';

export const useInspectionID = routeLoader$(({ params }) => params.id);

export default component$(() => {
  const nav = useNavigate();
  const id = useInspectionID();
  const user = useSignal<User | null>(null);
  const insp = useSignal<FirstInspection | null>(null);
  const loading = useSignal(true);
  const processModalOpen = useSignal(false);
  const uploadModalOpen = useSignal(false);
  const processAction = useSignal('');
  const processOpinion = useSignal('');
  const processRemark = useSignal('');
  const processException = useSignal('');
  const processEvidence = useSignal<string[]>([]);
  const processHandlerID = useSignal('');
  const processDeadline = useSignal('');
  const toast = useSignal<{ type: string; msg: string } | null>(null);

  const qualityUsers = useSignal<User[]>([]);
  const prodMgrUsers = useSignal<User[]>([]);
  const materialUsers = useSignal<User[]>([]);

  const newFileName = useSignal('');
  const newEvidenceType = useSignal('evidence_coc');

  useVisibleTask$(async () => {
    user.value = getStoredUser();
    await loadData();
    const [qe, pm, mat] = await Promise.all([
      listUsers('quality_engineer'),
      listUsers('production_manager'),
      listUsers('material_staff'),
    ]);
    if (qe.code === 200 && qe.data) qualityUsers.value = qe.data;
    if (pm.code === 200 && pm.data) prodMgrUsers.value = pm.data;
    if (mat.code === 200 && mat.data) materialUsers.value = mat.data;
  });

  const showToast = $((type: string, msg: string) => {
    toast.value = { type, msg };
    setTimeout(() => (toast.value = null), 2500);
  });

  const loadData = $(async () => {
    loading.value = true;
    const res = await getInspection(id.value);
    if (res.code === 200 && res.data) {
      insp.value = res.data;
    } else {
      showToast('error', res.message || '加载失败');
    }
    loading.value = false;
  });

  const canHandle = (action: string): boolean => {
    if (!user.value || !insp.value) return false;
    const r = user.value.role;
    const s = insp.value.status;
    switch (action) {
      case 'submit_verify':
        return r === 'material_staff' && (s === 'pending_verify' || s === 'verify_failed');
      case 'process_verify':
        return r === 'quality_engineer' && s === 'pending_verify';
      case 'reject_verify':
        return r === 'quality_engineer' && s === 'pending_verify';
      case 'confirm_archive':
        return r === 'production_manager' && s === 'verify_completed';
      case 'reject_archive':
        return r === 'production_manager' && s === 'verify_completed';
    }
    return false;
  };

  const availableActions = (() => {
    if (!user.value) return [];
    const r = user.value.role;
    if (r === 'material_staff') return [{ key: 'submit_verify', label: '重新提交核验', cls: 'btn-success' }];
    if (r === 'quality_engineer') return [
      { key: 'process_verify', label: '核验通过', cls: 'btn-success' },
      { key: 'reject_verify', label: '核验驳回', cls: 'btn-danger' },
    ];
    if (r === 'production_manager') return [
      { key: 'confirm_archive', label: '确认归档', cls: 'btn-success' },
      { key: 'reject_archive', label: '退回补正', cls: 'btn-danger' },
    ];
    return [];
  })();

  const openProcess = $((action: string) => {
    if (!insp.value) return;
    processAction.value = action;
    processOpinion.value = '';
    processRemark.value = '';
    processException.value = '';
    processEvidence.value = [];
    processHandlerID.value = '';
    processDeadline.value = '';
    processModalOpen.value = true;
  });

  const submitProcess = $(async () => {
    if (!insp.value) return;
    if (!processOpinion.value.trim()) {
      showToast('error', '处理意见必填');
      return;
    }
    const action = processAction.value;
    const needEvidence = action === 'process_verify' || action === 'reject_verify';
    if (needEvidence && processEvidence.value.length === 0) {
      showToast('error', '请至少勾选一个核验证据附件');
      return;
    }
    let handlerID = processHandlerID.value;
    if (action === 'process_verify' && !handlerID && prodMgrUsers.value.length > 0) {
      handlerID = prodMgrUsers.value[0].id;
    } else if ((action === 'reject_verify' || action === 'reject_archive') && insp.value) {
      handlerID = insp.value.initiator_id;
    } else if (action === 'submit_verify' && !handlerID && qualityUsers.value.length > 0) {
      handlerID = qualityUsers.value[0].id;
    }
    const payload: ProcessRequest = {
      inspection_id: insp.value.id,
      action,
      process_opinion: processOpinion.value,
      audit_remark: processRemark.value || undefined,
      exception_desc: processException.value || undefined,
      evidence_ids: processEvidence.value,
      version: insp.value.version,
      handler_id: handlerID || undefined,
      deadline: processDeadline.value ? new Date(processDeadline.value).toISOString() : undefined,
    };
    const res = await processInspection(payload);
    if (res.code === 200) {
      showToast('success', '处理成功');
      processModalOpen.value = false;
      loadData();
    } else {
      showToast('error', res.message || '处理失败');
    }
  });

  const submitAttachment = $(async () => {
    if (!insp.value) return;
    if (!newFileName.value.trim()) {
      showToast('error', '请填写文件名');
      return;
    }
    const res = await uploadAttachment(insp.value.id, newFileName.value, newEvidenceType.value);
    if (res.code === 200) {
      showToast('success', '凭证已登记');
      newFileName.value = '';
      uploadModalOpen.value = false;
      loadData();
    } else {
      showToast('error', res.message || '失败');
    }
  });

  const actionLabel = (a: string) => ACTION_LABEL[a] || a;

  if (loading.value && !insp.value) {
    return <div class="empty">加载中...</div>;
  }
  if (!insp.value) {
    return <div class="empty">记录不存在</div>;
  }

  return (
    <div>
      <div class="toolbar">
        <div class="left">
          <button class="btn btn-sm" onClick$={() => nav('/dashboard')}>← 返回列表</button>
          <span style={{ fontSize: 16, fontWeight: 600 }}>
            {insp.value.inspection_no}
          </span>
          <span
            class="tag"
            style={{
              color: STATUS_COLOR[insp.value.status as InspectionStatus],
              borderColor: STATUS_COLOR[insp.value.status as InspectionStatus],
              background: STATUS_COLOR[insp.value.status as InspectionStatus] + '15',
            }}
          >
            {STATUS_LABEL[insp.value.status as InspectionStatus]}
          </span>
          <span
            class="tag"
            style={{
              color: WARNING_COLOR[insp.value.warning_level as WarningLevel],
              borderColor: WARNING_COLOR[insp.value.warning_level as WarningLevel],
            }}
          >
            {WARNING_LABEL[insp.value.warning_level as WarningLevel]} · {deadlineDiff(insp.value.deadline)}
          </span>
        </div>
        <div class="right">
          <button class="btn btn-sm" onClick$={loadData}>刷新</button>
          <button class="btn btn-sm" onClick$={() => (uploadModalOpen.value = true)}>+ 登记凭证</button>
          {availableActions.map((a) => (
            <button
              key={a.key}
              class={{ btn: true, 'btn-sm': true, [a.cls]: true }}
              disabled={!canHandle(a.key)}
              onClick$={() => openProcess(a.key)}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <div class="card">
        <div class="detail-section">
          <h4>基本信息</h4>
          <div class="info-grid">
            <div class="info-item"><span class="label">首检单号：</span><span class="value">{insp.value.inspection_no}</span></div>
            <div class="info-item"><span class="label">物料编码：</span><span class="value">{insp.value.material_code}</span></div>
            <div class="info-item"><span class="label">物料名称：</span><span class="value">{insp.value.material_name}</span></div>
            <div class="info-item"><span class="label">规格：</span><span class="value">{insp.value.spec || '-'}</span></div>
            <div class="info-item"><span class="label">批次号：</span><span class="value">{insp.value.batch_no}</span></div>
            <div class="info-item"><span class="label">数量：</span><span class="value">{insp.value.quantity}</span></div>
            <div class="info-item"><span class="label">产线：</span><span class="value">{insp.value.production_line || '-'}</span></div>
            <div class="info-item"><span class="label">工单号：</span><span class="value">{insp.value.work_order_no || '-'}</span></div>
            <div class="info-item"><span class="label">状态：</span><span class="value">{STATUS_LABEL[insp.value.status as InspectionStatus]}</span></div>
            <div class="info-item"><span class="label">预警：</span><span class="value" style={{color: WARNING_COLOR[insp.value.warning_level as WarningLevel]}}>{WARNING_LABEL[insp.value.warning_level as WarningLevel]}</span></div>
            <div class="info-item"><span class="label">发起人：</span><span class="value">{insp.value.initiator_name}</span></div>
            <div class="info-item"><span class="label">当前处理人：</span><span class="value">{insp.value.current_handler || '-'}</span></div>
            <div class="info-item"><span class="label">发起时间：</span><span class="value">{formatDate(insp.value.initiate_time)}</span></div>
            <div class="info-item"><span class="label">截止时间：</span><span class="value" style={{color: WARNING_COLOR[insp.value.warning_level as WarningLevel]}}>{formatDate(insp.value.deadline)}</span></div>
            <div class="info-item"><span class="label">版本：</span><span class="value">v{insp.value.version}</span></div>
            <div class="info-item"><span class="label">是否归档：</span><span class="value">{insp.value.is_archived ? `是 · ${formatDate(insp.value.archived_at)}` : '否'}</span></div>
          </div>
        </div>

        {(insp.value.inspection_result || insp.value.defect_description) && (
          <div class="detail-section">
            <h4>检验结果</h4>
            <div class="info-grid">
              {insp.value.inspection_result && (
                <div class="info-item"><span class="label">结果：</span><span class="value">{insp.value.inspection_result}</span></div>
              )}
              {insp.value.defect_description && (
                <div class="info-item" style="grid-column:1/-1;"><span class="label">不良/问题描述：</span><span class="value">{insp.value.defect_description}</span></div>
              )}
            </div>
          </div>
        )}

        <div class="detail-section">
          <h4>附件凭证</h4>
          {!insp.value.attachments || insp.value.attachments.length === 0 ? (
            <div class="empty">暂无附件，可点击右上角「登记凭证」补充</div>
          ) : (
            <div class="attachment-list">
              {insp.value.attachments.map((a) => (
                <div key={a.id} class="attachment-item" title={`${a.evidence_type} · 上传于 ${formatDate(a.uploaded_at)}`}>
                  📎 {a.file_name}
                  <span style="color:#8c8c8c;font-size:11px;">[{a.evidence_type}]</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div class="detail-section">
          <h4>异常原因</h4>
          {!insp.value.exceptions || insp.value.exceptions.length === 0 ? (
            <div class="empty">暂无异常记录</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>异常代码</th>
                  <th>描述</th>
                  <th>分类</th>
                  <th>上报人</th>
                  <th>上报时间</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {insp.value.exceptions.map((e) => (
                  <tr key={e.id}>
                    <td class="nowrap"><span class="tag tag-danger">{e.reason_code}</span></td>
                    <td>{e.reason_desc}</td>
                    <td class="nowrap">{e.category}</td>
                    <td class="nowrap">{e.reported_by}</td>
                    <td class="nowrap">{formatDate(e.reported_at)}</td>
                    <td class="nowrap">
                      {e.resolved ? <span class="tag tag-success">已解决</span> : <span class="tag tag-warn">未解决</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div class="detail-section">
          <h4>审计备注</h4>
          {!insp.value.audit_remarks || insp.value.audit_remarks.length === 0 ? (
            <div class="empty">暂无审计备注</div>
          ) : (
            <div class="timeline">
              {insp.value.audit_remarks.map((r) => (
                <div key={r.id} class="timeline-item">
                  <div class="time">{formatDate(r.create_at)}</div>
                  <div class="title">{r.operator_name}</div>
                  <div class="desc">{r.remark}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div class="detail-section">
          <h4>处理记录（责任链）</h4>
          {!insp.value.process_records || insp.value.process_records.length === 0 ? (
            <div class="empty">暂无处理记录</div>
          ) : (
            <div class="timeline">
              {insp.value.process_records.map((r) => (
                <div key={r.id} class={{ 'timeline-item': true, ex: r.exception_flag }}>
                  <div class="time">{formatDate(r.create_at)}</div>
                  <div class="title">
                    {actionLabel(r.action)}
                    {r.from_status && ` · ${STATUS_LABEL[r.from_status as InspectionStatus]} → ${STATUS_LABEL[r.to_status as InspectionStatus]}`}
                    {r.exception_flag && <span class="tag tag-danger" style="margin-left:8px;">异常</span>}
                  </div>
                  <div class="desc">{r.process_opinion}</div>
                  {r.exception_desc && <div class="desc" style="color:#ff4d4f;">异常原因：{r.exception_desc}</div>}
                  <div class="meta">
                    {r.operator_name}（{ROLE_LABEL[r.operator_role as Role]}）
                    {r.handler_name && ` → 下一处理：${r.handler_name}`}
                    {r.deadline && ` · 截止：${formatDate(r.deadline)}`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {processModalOpen.value && insp.value && (
        <div class="modal-mask" onClick$={(e) => { if ((e.target as HTMLElement).classList.contains('modal-mask')) processModalOpen.value = false; }}>
          <div class="modal-box">
            <div class="modal-header">
              <h3>处理首检记录</h3>
              <span class="close" onClick$={() => (processModalOpen.value = false)}>×</span>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>处理动作</label>
                <input value={actionLabel(processAction.value)} disabled />
              </div>
              <div class="form-row">
                <label>处理意见 <span style="color:#ff4d4f;">*</span></label>
                <textarea
                  rows={3}
                  value={processOpinion.value}
                  onInput$={(e) => (processOpinion.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
              {insp.value.attachments && insp.value.attachments.length > 0 && (processAction.value === 'process_verify' || processAction.value === 'reject_verify') && (
                <div class="form-row">
                  <label>勾选核验证据 <span style="color:#ff4d4f;">*</span></label>
                  <div class="attachment-list">
                    {insp.value.attachments.map((a) => (
                      <label key={a.id} class="attachment-item">
                        <input
                          type="checkbox"
                          checked={processEvidence.value.includes(a.id)}
                          onChange$={() => {
                            const cur = processEvidence.value;
                            processEvidence.value = cur.includes(a.id)
                              ? cur.filter((x) => x !== a.id)
                              : [...cur, a.id];
                          }}
                        />
                        📎 {a.file_name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              {(processAction.value === 'process_verify' || processAction.value === 'submit_verify') && (
                <div class="form-grid">
                  <div class="form-row">
                    <label>下一处理人</label>
                    <select value={processHandlerID.value} onChange$={(e) => (processHandlerID.value = (e.target as HTMLSelectElement).value)}>
                      <option value="">-- 自动指派 --</option>
                      {processAction.value === 'process_verify'
                        ? prodMgrUsers.value.map((u) => <option key={u.id} value={u.id}>{u.real_name}</option>)
                        : qualityUsers.value.map((u) => <option key={u.id} value={u.id}>{u.real_name}</option>)}
                    </select>
                  </div>
                  <div class="form-row">
                    <label>截止时间（可选）</label>
                    <input
                      type="datetime-local"
                      value={processDeadline.value}
                      onInput$={(e) => (processDeadline.value = (e.target as HTMLInputElement).value)}
                    />
                  </div>
                </div>
              )}
              <div class="form-row">
                <label>异常原因（若有）</label>
                <textarea
                  rows={2}
                  value={processException.value}
                  onInput$={(e) => (processException.value = (e.target as HTMLTextAreaElement).value)}
                  placeholder="如填写将同步到页面异常原因和处理记录"
                />
              </div>
              <div class="form-row">
                <label>审计备注</label>
                <textarea
                  rows={2}
                  value={processRemark.value}
                  onInput$={(e) => (processRemark.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (processModalOpen.value = false)}>取消</button>
              <button class="btn btn-primary" onClick$={submitProcess}>确认提交</button>
            </div>
          </div>
        </div>
      )}

      {uploadModalOpen.value && (
        <div class="modal-mask" onClick$={(e) => { if ((e.target as HTMLElement).classList.contains('modal-mask')) uploadModalOpen.value = false; }}>
          <div class="modal-box">
            <div class="modal-header">
              <h3>登记凭证附件</h3>
              <span class="close" onClick$={() => (uploadModalOpen.value = false)}>×</span>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>文件名称 <span style="color:#ff4d4f;">*</span></label>
                <input
                  placeholder="如：首件检验报告.pdf"
                  value={newFileName.value}
                  onInput$={(e) => (newFileName.value = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-row">
                <label>凭证类型</label>
                <select value={newEvidenceType.value} onChange$={(e) => (newEvidenceType.value = (e.target as HTMLSelectElement).value)}>
                  <option value="evidence_pick">领料单</option>
                  <option value="evidence_coc">COC出厂检验证书</option>
                  <option value="evidence_test">首件测试报告</option>
                  <option value="evidence_defect">不良照片/证据</option>
                  <option value="evidence_rectify">补正说明</option>
                  <option value="evidence_other">其他</option>
                </select>
              </div>
              <div style="color:#8c8c8c;font-size:12px;">演示环境将直接登记附件元数据。</div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (uploadModalOpen.value = false)}>取消</button>
              <button class="btn btn-primary" onClick$={submitAttachment}>登记</button>
            </div>
          </div>
        </div>
      )}

      {toast.value && <div class={{ toast: true, [toast.value.type]: true }}>{toast.value.msg}</div>}
    </div>
  );
});

export const head: DocumentHead = { title: '首检记录详情' };
