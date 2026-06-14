import { component$, useSignal, useVisibleTask$, $, useComputed$ } from '@builder.io/qwik';
import { type DocumentHead, useNavigate } from '@builder.io/qwik-city';
import {
  listInspections,
  processInspection,
  batchProcess,
  getInspection,
  formatDate,
  deadlineDiff,
  getStoredUser,
  listUsers,
} from '~/api';
import type { FirstInspection, ProcessRequest, User, InspectionStatus, WarningLevel } from '~/types';
import { STATUS_LABEL, STATUS_COLOR, WARNING_LABEL, WARNING_COLOR, ROLE_LABEL } from '~/types';

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<User | null>(null);
  const list = useSignal<FirstInspection[]>([]);
  const total = useSignal(0);
  const page = useSignal(1);
  const size = useSignal(50);
  const loading = useSignal(false);

  const fStatus = useSignal<string>('pending_verify');
  const fWarning = useSignal<string>('');
  const fKeyword = useSignal<string>('');
  const fScope = useSignal<string>('my');

  const selected = useSignal<Record<string, boolean>>({});
  const processModalOpen = useSignal(false);
  const batchModalOpen = useSignal(false);
  const processItem = useSignal<FirstInspection | null>(null);
  const processAction = useSignal('process_verify');
  const processOpinion = useSignal('');
  const processRemark = useSignal('');
  const processException = useSignal('');
  const processEvidence = useSignal<string[]>([]);
  const processHandlerID = useSignal('');
  const processDeadline = useSignal('');
  const batchAction = useSignal('process_verify');
  const batchOpinion = useSignal('');
  const batchAuditRemark = useSignal('');
  const batchResult = useSignal<{
    success_count: number;
    fail_count: number;
    items: {
      inspection_id: string;
      inspection_no: string;
      success: boolean;
      message: string;
      error_code?: string;
      error_category?: string;
      status?: InspectionStatus;
      current_handler?: string;
      version?: number;
    }[];
  } | null>(null);
  const toast = useSignal<{ type: string; msg: string } | null>(null);

  const prodMgrUsers = useSignal<User[]>([]);
  const qualityUsers = useSignal<User[]>([]);

  useVisibleTask$(async () => {
    user.value = getStoredUser();
    const [pm, qe] = await Promise.all([
      listUsers('production_manager'),
      listUsers('quality_engineer'),
    ]);
    if (pm.code === 200 && pm.data) prodMgrUsers.value = pm.data;
    if (qe.code === 200 && qe.data) qualityUsers.value = qe.data;
    await fetchList();
  });

  const showToast = $((type: string, msg: string) => {
    toast.value = { type, msg };
    setTimeout(() => (toast.value = null), 2500);
  });

  const fetchList = async () => {
    loading.value = true;
    try {
      const res = await listInspections({
        status: fStatus.value || undefined,
        warning_level: fWarning.value || undefined,
        keyword: fKeyword.value || undefined,
        scope: fScope.value || undefined,
        page: page.value,
        size: size.value,
      });
      if (res.code === 200 && res.data) {
        list.value = res.data.list;
        total.value = res.data.total;
      }
    } finally {
      loading.value = false;
    }
  };

  const doSearch = $(() => { page.value = 1; fetchList(); });

  const selectedIDs = useComputed$(() => Object.keys(selected.value).filter((k) => selected.value[k]));
  const selectedItems = useComputed$(() => list.value.filter((i) => selected.value[i.id]));

  const toggleSelect = $((id: string) => {
    selected.value = { ...selected.value, [id]: !selected.value[id] };
  });

  const toggleAll = $(() => {
    const all = list.value.every((i) => selected.value[i.id]);
    const next: Record<string, boolean> = {};
    if (!all) list.value.forEach((i) => (next[i.id] = true));
    selected.value = next;
  });

  const openProcess = $(async (insp: FirstInspection, action: string) => {
    const detail = await getInspection(insp.id);
    if (detail.code !== 200 || !detail.data) {
      showToast('error', '加载详情失败');
      return;
    }
    processItem.value = detail.data;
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
    if (!processItem.value) return;
    if (!processOpinion.value.trim()) { showToast('error', '处理意见必填'); return; }
    const needEvidence = processAction.value === 'process_verify' || processAction.value === 'reject_verify';
    if (needEvidence && processEvidence.value.length === 0) {
      showToast('error', '请至少勾选一个核验证据');
      return;
    }
    let handlerID = processHandlerID.value;
    if (processAction.value === 'process_verify' && !handlerID && prodMgrUsers.value.length > 0) {
      handlerID = prodMgrUsers.value[0].id;
    }
    const payload: ProcessRequest = {
      inspection_id: processItem.value.id,
      action: processAction.value,
      process_opinion: processOpinion.value,
      audit_remark: processRemark.value || undefined,
      exception_desc: processException.value || undefined,
      evidence_ids: processEvidence.value,
      version: processItem.value.version,
      handler_id: handlerID || undefined,
      deadline: processDeadline.value ? new Date(processDeadline.value).toISOString() : undefined,
    };
    const res = await processInspection(payload);
    if (res.code === 200) {
      showToast('success', '处理成功');
      processModalOpen.value = false;
      fetchList();
    } else {
      showToast('error', res.message || '处理失败');
    }
  });

  const openBatch = $((action: string) => {
    if (selectedIDs.value.length === 0) { showToast('warn', '请先选择记录'); return; }
    batchAction.value = action;
    batchOpinion.value = '';
    batchAuditRemark.value = '';
    batchResult.value = null;
    batchModalOpen.value = true;
  });

  const submitBatch = $(async () => {
    if (!batchOpinion.value.trim()) { showToast('error', '处理意见必填'); return; }
    if (selectedItems.value.length === 0) { showToast('warn', '请先选择记录'); return; }

    const items: ProcessRequest[] = [];
    const localFailures: typeof batchResult.value extends null ? never : NonNullable<typeof batchResult.value>['items'] = [];

    for (const insp of selectedItems.value) {
      const detail = await getInspection(insp.id);
      if (detail.code === 200 && detail.data) {
        const d = detail.data;
        items.push({
          inspection_id: d.id,
          action: batchAction.value,
          process_opinion: batchOpinion.value,
          audit_remark: batchAuditRemark.value,
          version: d.version,
          evidence_ids: (d.attachments || []).slice(0, 2).map((a) => a.id),
        });
      } else {
        localFailures.push({
          inspection_id: insp.id,
          inspection_no: insp.inspection_no,
          success: false,
          message: detail.message || '详情加载失败',
          error_code: 'LOAD_FAILED',
          error_category: '客户端异常',
          status: insp.status as InspectionStatus,
          current_handler: insp.current_handler,
          version: insp.version,
        });
      }
    }
    if (items.length === 0 && localFailures.length === 0) { showToast('error', '加载记录详情失败'); return; }

    let successCount = 0;
    let failCount = 0;
    let allItems: typeof batchResult.value extends null ? never : NonNullable<typeof batchResult.value>['items'] = [];

    if (items.length > 0) {
      const res = await batchProcess({ items, action: batchAction.value, common_opinion: batchOpinion.value, common_audit_remark: batchAuditRemark.value });
      if (res.code === 200 && res.data) {
        successCount = res.data.success_count;
        failCount = res.data.fail_count;
        allItems = res.data.items;
      } else {
        showToast('error', res.message || '批量处理失败');
        return;
      }
    }

    allItems = [...allItems, ...localFailures];
    failCount += localFailures.length;

    batchResult.value = { success_count: successCount, fail_count: failCount, items: allItems };
    selected.value = {};
    fetchList();
  });

  const totalPages = Math.ceil(total.value / size.value) || 1;

  return (
    <div>
      <div class="toolbar">
        <div class="left"><h3 style="font-size:16px;">过程核验（品质工程师）</h3></div>
        <div class="right">
          <button class="btn btn-sm" onClick$={fetchList}>刷新</button>
        </div>
      </div>
      <div class="card">
        <div class="filter-bar">
          <div class="item">
            <label>范围：</label>
            <select value={fScope.value} onChange$={(e) => (fScope.value = (e.target as HTMLSelectElement).value)}>
              <option value="my">我的待办</option>
              <option value="">全部</option>
            </select>
          </div>
          <div class="item">
            <label>状态：</label>
            <select value={fStatus.value} onChange$={(e) => (fStatus.value = (e.target as HTMLSelectElement).value)}>
              <option value="">全部</option>
              <option value="pending_verify">待核验</option>
              <option value="verify_failed">核验失败（可重提）</option>
            </select>
          </div>
          <div class="item">
            <label>到期：</label>
            <select value={fWarning.value} onChange$={(e) => (fWarning.value = (e.target as HTMLSelectElement).value)}>
              <option value="">全部</option>
              <option value="overdue">逾期</option>
              <option value="approaching">临期</option>
              <option value="normal">正常</option>
            </select>
          </div>
          <div class="item">
            <label>关键词：</label>
            <input placeholder="单号/物料/批次" value={fKeyword.value} onInput$={(e) => (fKeyword.value = (e.target as HTMLInputElement).value)} />
          </div>
          <button class="btn btn-primary" onClick$={doSearch}>查询</button>
        </div>

        <div class="toolbar">
          <div class="left">
            已选 <b style="color:#1890ff;">{selectedIDs.value.length}</b> 条
          </div>
          <div class="right">
            <button class="btn btn-sm btn-success" onClick$={() => openBatch('process_verify')}>批量核验通过</button>
            <button class="btn btn-sm btn-danger" onClick$={() => openBatch('reject_verify')}>批量核验驳回</button>
          </div>
        </div>

        <div style="overflow:auto;">
          <table>
            <thead>
              <tr>
                <th style="width:36px;"><input type="checkbox" checked={list.value.length > 0 && list.value.every((i) => selected.value[i.id])} onChange$={toggleAll} /></th>
                <th>首检单号</th>
                <th>物料名称</th>
                <th>批次号</th>
                <th>数量</th>
                <th>产线</th>
                <th>状态</th>
                <th>预警</th>
                <th>剩余/逾期</th>
                <th>发起人</th>
                <th>发起时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {list.value.length === 0 && <tr><td colSpan={12} class="empty">{loading.value ? '加载中...' : '暂无待核验记录'}</td></tr>}
              {list.value.map((insp) => (
                <tr key={insp.id}>
                  <td><input type="checkbox" checked={!!selected.value[insp.id]} onChange$={() => toggleSelect(insp.id)} /></td>
                  <td class="nowrap"><span class="link" onClick$={() => nav(`/dashboard/${insp.id}`)}>{insp.inspection_no}</span></td>
                  <td>{insp.material_name}</td>
                  <td class="nowrap">{insp.batch_no}</td>
                  <td>{insp.quantity}</td>
                  <td>{insp.production_line || '-'}</td>
                  <td class="nowrap">
                    <span class="tag" style={{ color: STATUS_COLOR[insp.status as InspectionStatus], borderColor: STATUS_COLOR[insp.status as InspectionStatus] }}>
                      {STATUS_LABEL[insp.status as InspectionStatus]}
                    </span>
                  </td>
                  <td class="nowrap">
                    <span class="tag" style={{ color: WARNING_COLOR[insp.warning_level as WarningLevel] }}>
                      {WARNING_LABEL[insp.warning_level as WarningLevel]}
                    </span>
                  </td>
                  <td style={{ color: WARNING_COLOR[insp.warning_level as WarningLevel] }}>{deadlineDiff(insp.deadline)}</td>
                  <td>{insp.initiator_name}</td>
                  <td>{formatDate(insp.initiate_time)}</td>
                  <td class="nowrap">
                    <button class="btn btn-sm" onClick$={() => nav(`/dashboard/${insp.id}`)}>详情</button>
                    {insp.status === 'pending_verify' && (
                      <>
                        <button class="btn btn-sm btn-success" onClick$={() => openProcess(insp, 'process_verify')}>通过</button>
                        <button class="btn btn-sm btn-danger" onClick$={() => openProcess(insp, 'reject_verify')}>驳回</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div class="pagination">
          <span class="page-info">共 {total.value} 条</span>
          <button class="btn btn-sm" disabled={page.value <= 1} onClick$={() => { page.value--; fetchList(); }}>上一页</button>
          <button class="btn btn-sm" disabled={page.value >= totalPages} onClick$={() => { page.value++; fetchList(); }}>下一页</button>
        </div>
      </div>

      {processModalOpen.value && processItem.value && (
        <div class="modal-mask" onClick$={(e) => { if ((e.target as HTMLElement).classList.contains('modal-mask')) processModalOpen.value = false; }}>
          <div class="modal-box">
            <div class="modal-header">
              <h3>处理核验</h3>
              <span class="close" onClick$={() => (processModalOpen.value = false)}>×</span>
            </div>
            <div class="modal-body">
              <div style="margin-bottom:12px;color:#6b7280;">
                <b style="color:#1f2937;">{processItem.value.inspection_no}</b> · {processItem.value.material_name} · {processItem.value.batch_no}
              </div>
              <div class="form-row">
                <label>处理动作</label>
                <select value={processAction.value} onChange$={(e) => (processAction.value = (e.target as HTMLSelectElement).value)}>
                  <option value="process_verify">核验通过</option>
                  <option value="reject_verify">核验驳回（退回补正）</option>
                </select>
              </div>
              <div class="form-row">
                <label>处理意见 <span style="color:#ff4d4f;">*</span></label>
                <textarea rows={3} value={processOpinion.value} onInput$={(e) => (processOpinion.value = (e.target as HTMLTextAreaElement).value)} />
              </div>
              {processItem.value.attachments && processItem.value.attachments.length > 0 && (
                <div class="form-row">
                  <label>勾选核验证据 <span style="color:#ff4d4f;">*</span></label>
                  <div class="attachment-list">
                    {processItem.value.attachments.map((a) => (
                      <label key={a.id} class="attachment-item">
                        <input
                          type="checkbox"
                          checked={processEvidence.value.includes(a.id)}
                          onChange$={() => {
                            processEvidence.value = processEvidence.value.includes(a.id)
                              ? processEvidence.value.filter((x) => x !== a.id)
                              : [...processEvidence.value, a.id];
                          }}
                        />
                        📎 {a.file_name}
                      </label>
                    ))}
                  </div>
                </div>
              )}
              {processAction.value === 'process_verify' && (
                <div class="form-grid">
                  <div class="form-row">
                    <label>下一处理人（生产经理）</label>
                    <select value={processHandlerID.value} onChange$={(e) => (processHandlerID.value = (e.target as HTMLSelectElement).value)}>
                      <option value="">-- 自动指派 --</option>
                      {prodMgrUsers.value.map((u) => <option key={u.id} value={u.id}>{u.real_name}（{ROLE_LABEL[u.role]}）</option>)}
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
                <textarea rows={2} value={processException.value} onInput$={(e) => (processException.value = (e.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row">
                <label>审计备注</label>
                <textarea rows={2} value={processRemark.value} onInput$={(e) => (processRemark.value = (e.target as HTMLTextAreaElement).value)} />
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (processModalOpen.value = false)}>取消</button>
              <button class="btn btn-primary" onClick$={submitProcess}>确认</button>
            </div>
          </div>
        </div>
      )}

      {batchModalOpen.value && (
        <div class="modal-mask" onClick$={(e) => { if ((e.target as HTMLElement).classList.contains('modal-mask')) batchModalOpen.value = false; }}>
          <div class="modal-box wide">
            <div class="modal-header">
              <h3>批量核验 {selectedIDs.value.length} 条</h3>
              <span class="close" onClick$={() => (batchModalOpen.value = false)}>×</span>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>动作</label>
                <select value={batchAction.value} onChange$={(e) => (batchAction.value = (e.target as HTMLSelectElement).value)}>
                  <option value="process_verify">核验通过</option>
                  <option value="reject_verify">核验驳回</option>
                </select>
              </div>
              <div class="form-row">
                <label>统一处理意见 <span style="color:#ff4d4f;">*</span></label>
                <textarea rows={3} value={batchOpinion.value} onInput$={(e) => (batchOpinion.value = (e.target as HTMLTextAreaElement).value)} />
              </div>
              <div class="form-row">
                <label>审计备注</label>
                <textarea rows={2} placeholder="审计备注会写入每条记录的 audit_remarks，包括成功和失败项"
                  value={batchAuditRemark.value} onInput$={(e) => (batchAuditRemark.value = (e.target as HTMLTextAreaElement).value)} />
              </div>
              <div style="background:#fff7e6;padding:10px 14px;border-radius:4px;font-size:12px;color:#8c6d1f;">
                ⚠️ 批量核验会逐条拦截：状态非 pending_verify、版本冲突、缺证据、越权、逾期都会失败，结果逐条列出。
              </div>
              {batchResult.value && (
                <div class="batch-result">
                  <div class="summary">
                    共处理 <b>{batchResult.value.items.length}</b> 条，
                    成功 <span class="s">{batchResult.value.success_count}</span>，
                    失败 <span class="f">{batchResult.value.fail_count}</span>
                  </div>
                  <div style="overflow:auto;max-height:320px;">
                    <table style="width:100%;font-size:12px;border-collapse:collapse;">
                      <thead>
                        <tr style="background:#fafafa;">
                          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #f0f0f0;">首检单号</th>
                          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #f0f0f0;">结果</th>
                          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #f0f0f0;">当前状态</th>
                          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #f0f0f0;">当前处理人</th>
                          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #f0f0f0;">版本</th>
                          <th style="text-align:left;padding:6px 8px;border-bottom:1px solid #f0f0f0;">说明</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchResult.value.items.map((it) => (
                          <tr key={it.inspection_id}>
                            <td style="padding:6px 8px;border-bottom:1px solid #f5f5f5;"><b>{it.inspection_no || it.inspection_id}</b></td>
                            <td style="padding:6px 8px;border-bottom:1px solid #f5f5f5;">
                              {it.success
                                ? <span style="color:#52c41a;">✓ 成功</span>
                                : <span style="color:#ff4d4f;">✗ 失败</span>}
                              {it.error_code && (
                                <span style="margin-left:6px;padding:1px 6px;background:#fff1f0;color:#d9363e;border-radius:3px;font-size:11px;">{it.error_code}</span>
                              )}
                              {it.error_category && (
                                <span style="margin-left:4px;color:#8c6d1f;font-size:11px;">[{it.error_category}]</span>
                              )}
                            </td>
                            <td style="padding:6px 8px;border-bottom:1px solid #f5f5f5;">
                              {it.status ? STATUS_LABEL[it.status] : '-'}
                            </td>
                            <td style="padding:6px 8px;border-bottom:1px solid #f5f5f5;">{it.current_handler || '-'}</td>
                            <td style="padding:6px 8px;border-bottom:1px solid #f5f5f5;">v{it.version || '?'}</td>
                            <td style="padding:6px 8px;border-bottom:1px solid #f5f5f5;color:#6b7280;">{it.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            <div class="modal-footer">
              <button class="btn" onClick$={() => (batchModalOpen.value = false)}>{batchResult.value ? '关闭' : '取消'}</button>
              {!batchResult.value && <button class="btn btn-primary" onClick$={submitBatch}>确认</button>}
            </div>
          </div>
        </div>
      )}

      {toast.value && <div class={{ toast: true, [toast.value.type]: true }}>{toast.value.msg}</div>}
    </div>
  );
});

export const head: DocumentHead = { title: '过程核验' };
