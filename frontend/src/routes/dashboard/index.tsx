import { component$, useSignal, useVisibleTask$, $, useComputed$ } from '@builder.io/qwik';
import { type DocumentHead, useNavigate } from '@builder.io/qwik-city';
import {
  listInspections,
  getStatistics,
  processInspection,
  batchProcess,
  getInspection,
  formatDate,
  deadlineDiff,
  listUsers,
  getStoredUser,
} from '~/api';
import type { FirstInspection, ProcessRequest, Statistics, User, InspectionStatus, WarningLevel } from '~/types';
import { STATUS_LABEL, STATUS_COLOR, WARNING_LABEL, WARNING_COLOR, ROLE_LABEL } from '~/types';

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<User | null>(null);
  const stats = useSignal<Statistics | null>(null);
  const list = useSignal<FirstInspection[]>([]);
  const total = useSignal(0);
  const page = useSignal(1);
  const size = useSignal(20);
  const loading = useSignal(false);

  const fStatus = useSignal<string>('');
  const fWarning = useSignal<string>('');
  const fKeyword = useSignal<string>('');
  const fMaterial = useSignal<string>('');
  const fLine = useSignal<string>('');

  const selected = useSignal<Record<string, boolean>>({});
  const processModalOpen = useSignal(false);
  const batchModalOpen = useSignal(false);
  const processItem = useSignal<FirstInspection | null>(null);
  const processAction = useSignal('');
  const processOpinion = useSignal('');
  const processRemark = useSignal('');
  const processException = useSignal('');
  const processEvidence = useSignal<string[]>([]);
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

  const qualityUsers = useSignal<User[]>([]);
  const prodMgrUsers = useSignal<User[]>([]);
  const materialUsers = useSignal<User[]>([]);

  const processHandlerID = useSignal('');
  const processDeadline = useSignal('');

  useVisibleTask$(async () => {
    user.value = getStoredUser();
    await loadAll();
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

  const loadAll = $(async () => {
    loading.value = true;
    try {
      const [s, l] = await Promise.all([getStatistics(), fetchList()]);
      if (s.code === 200 && s.data) stats.value = s.data;
    } finally {
      loading.value = false;
    }
  });

  const fetchList = async () => {
    const res = await listInspections({
      status: fStatus.value || undefined,
      warning_level: fWarning.value || undefined,
      keyword: fKeyword.value || undefined,
      material_code: fMaterial.value || undefined,
      production_line: fLine.value || undefined,
      page: page.value,
      size: size.value,
    });
    if (res.code === 200 && res.data) {
      list.value = res.data.list;
      total.value = res.data.total;
    }
    return res;
  };

  const doSearch = $(() => {
    page.value = 1;
    fetchList();
  });

  const resetFilter = $(() => {
    fStatus.value = '';
    fWarning.value = '';
    fKeyword.value = '';
    fMaterial.value = '';
    fLine.value = '';
    page.value = 1;
    fetchList();
  });

  const selectedIDs = useComputed$(() => Object.keys(selected.value).filter((k) => selected.value[k]));
  const selectedItems = useComputed$(() => list.value.filter((i) => selected.value[i.id]));

  const toggleSelect = $((id: string) => {
    selected.value = { ...selected.value, [id]: !selected.value[id] };
  });

  const toggleAll = $(() => {
    const allSelected = list.value.every((i) => selected.value[i.id]);
    const next: Record<string, boolean> = {};
    if (!allSelected) {
      list.value.forEach((i) => (next[i.id] = true));
    }
    selected.value = next;
  });

  const canHandle = (insp: FirstInspection, action: string): boolean => {
    if (!user.value) return false;
    const r = user.value.role;
    switch (action) {
      case 'submit_verify':
        return r === 'material_staff' && (insp.status === 'pending_verify' || insp.status === 'verify_failed');
      case 'process_verify':
        return r === 'quality_engineer' && insp.status === 'pending_verify';
      case 'reject_verify':
        return r === 'quality_engineer' && insp.status === 'pending_verify';
      case 'confirm_archive':
        return r === 'production_manager' && insp.status === 'verify_completed';
      case 'reject_archive':
        return r === 'production_manager' && insp.status === 'verify_completed';
    }
    return false;
  };

  const availableActions = useComputed$(() => {
    if (!user.value) return [];
    const r = user.value.role;
    if (r === 'material_staff') return [{ key: 'submit_verify', label: '重新提交核验' }];
    if (r === 'quality_engineer') return [
      { key: 'process_verify', label: '核验通过' },
      { key: 'reject_verify', label: '核验驳回' },
    ];
    if (r === 'production_manager') return [
      { key: 'confirm_archive', label: '确认归档' },
      { key: 'reject_archive', label: '退回补正' },
    ];
    return [];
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
    if (!processOpinion.value.trim()) {
      showToast('error', '处理意见必填');
      return;
    }
    const action = processAction.value;
    const needEvidence = action === 'process_verify' || action === 'reject_verify';
    if (needEvidence && processEvidence.value.length === 0 && processItem.value.attachments && processItem.value.attachments.length > 0) {
      // 提示，但不强制阻止（后端会校验）
    }
    let handlerID = processHandlerID.value;
    let handlerName = '';
    if (action === 'process_verify') {
      // 转派到生产经理
      if (!handlerID && prodMgrUsers.value.length > 0) {
        handlerID = prodMgrUsers.value[0].id;
        handlerName = prodMgrUsers.value[0].real_name;
      }
    } else if (action === 'reject_verify' || action === 'reject_archive') {
      // 退回到物料员
      handlerID = processItem.value.initiator_id;
      handlerName = processItem.value.initiator_name;
    } else if (action === 'submit_verify') {
      if (!handlerID && qualityUsers.value.length > 0) {
        handlerID = qualityUsers.value[0].id;
        handlerName = qualityUsers.value[0].real_name;
      }
    }

    const payload: ProcessRequest = {
      inspection_id: processItem.value.id,
      action,
      process_opinion: processOpinion.value,
      audit_remark: processRemark.value || undefined,
      exception_desc: processException.value || undefined,
      evidence_ids: processEvidence.value,
      version: processItem.value.version,
      handler_id: handlerID || undefined,
      deadline: processDeadline.value || undefined,
    };
    const res = await processInspection(payload);
    if (res.code === 200) {
      showToast('success', '处理成功');
      processModalOpen.value = false;
      loadAll();
    } else {
      showToast('error', res.message || '处理失败');
    }
  });

  const openBatch = $((action: string) => {
    if (selectedIDs.value.length === 0) {
      showToast('warn', '请先选择记录');
      return;
    }
    batchAction.value = action;
    batchOpinion.value = '';
    batchAuditRemark.value = '';
    batchResult.value = null;
    batchModalOpen.value = true;
  });

  const submitBatch = $(async () => {
    if (!batchOpinion.value.trim()) {
      showToast('error', '处理意见必填');
      return;
    }
    if (selectedItems.value.length === 0) { showToast('warn', '没有选中的记录'); return; }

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
    loadAll();
  });

  const gotoDetail = $((id: string) => {
    nav(`/dashboard/${id}`);
  });

  const gotoRegister = $(() => {
    nav('/dashboard/register');
  });

  const totalPages = Math.ceil(total.value / size.value) || 1;

  return (
    <div>
      {stats.value && (
        <div class="stats-grid">
          <div class="stat-card">
            <div class="label">首检记录总数</div>
            <div class="value">{stats.value.total}</div>
          </div>
          <div class="stat-card warn">
            <div class="label">待核验</div>
            <div class="value">{stats.value.pending_verify}</div>
          </div>
          <div class="stat-card danger">
            <div class="label">核验失败</div>
            <div class="value">{stats.value.verify_failed}</div>
          </div>
          <div class="stat-card">
            <div class="label">核验完成</div>
            <div class="value">{stats.value.verify_completed}</div>
          </div>
          <div class="stat-card success">
            <div class="label">已归档</div>
            <div class="value">{stats.value.archived}</div>
          </div>
          <div class="stat-card danger">
            <div class="label">已逾期</div>
            <div class="value">{stats.value.overdue}</div>
          </div>
          <div class="stat-card warn">
            <div class="label">临期（24h内）</div>
            <div class="value">{stats.value.approaching}</div>
          </div>
          <div class="stat-card gray">
            <div class="label">我的待办</div>
            <div class="value">{stats.value.my_pending}</div>
          </div>
        </div>
      )}

      <div class="card">
        <div class="filter-bar">
          <div class="item">
            <label>状态：</label>
            <select value={fStatus.value} onChange$={(e) => (fStatus.value = (e.target as HTMLSelectElement).value)}>
              <option value="">全部</option>
              <option value="pending_verify">待核验</option>
              <option value="verify_failed">核验失败</option>
              <option value="verify_completed">核验完成</option>
              <option value="archived">已归档</option>
            </select>
          </div>
          <div class="item">
            <label>到期：</label>
            <select value={fWarning.value} onChange$={(e) => (fWarning.value = (e.target as HTMLSelectElement).value)}>
              <option value="">全部</option>
              <option value="normal">正常</option>
              <option value="approaching">临期</option>
              <option value="overdue">逾期</option>
            </select>
          </div>
          <div class="item">
            <label>关键词：</label>
            <input placeholder="单号/物料/批次" value={fKeyword.value} onInput$={(e) => (fKeyword.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="item">
            <label>物料：</label>
            <input placeholder="物料编码" value={fMaterial.value} onInput$={(e) => (fMaterial.value = (e.target as HTMLInputElement).value)} />
          </div>
          <div class="item">
            <label>产线：</label>
            <input placeholder="产线" value={fLine.value} onInput$={(e) => (fLine.value = (e.target as HTMLInputElement).value)} />
          </div>
          <button class="btn btn-primary" onClick$={doSearch}>查询</button>
          <button class="btn" onClick$={resetFilter}>重置</button>
        </div>

        <div class="toolbar">
          <div class="left">
            {user.value?.role === 'material_staff' && (
              <button class="btn btn-primary" onClick$={gotoRegister}>+ 登记首检记录</button>
            )}
            <span style="color:#6b7280;font-size:13px;">
              已选 <b style="color:#1890ff;">{selectedIDs.value.length}</b> / {list.value.length} 条
            </span>
          </div>
          <div class="right">
            {availableActions.value.map((a) => (
              <button
                key={a.key}
                class={{
                  btn: true,
                  'btn-sm': true,
                  'btn-success': a.key.includes('process') || a.key === 'confirm_archive' || a.key === 'submit_verify',
                  'btn-danger': a.key.includes('reject'),
                }}
                onClick$={() => openBatch(a.key)}
              >
                批量{a.label}
              </button>
            ))}
            <button class="btn btn-sm" onClick$={loadAll} disabled={loading.value}>
              {loading.value ? '加载中...' : '刷新'}
            </button>
          </div>
        </div>

        <div style="overflow:auto;">
          <table>
            <thead>
              <tr>
                <th style="width:36px;">
                  <input
                    type="checkbox"
                    checked={list.value.length > 0 && list.value.every((i) => selected.value[i.id])}
                    onChange$={toggleAll}
                  />
                </th>
                <th class="nowrap">首检单号</th>
                <th>物料名称</th>
                <th class="nowrap">物料编码</th>
                <th class="nowrap">规格</th>
                <th class="nowrap">批次号</th>
                <th class="nowrap">数量</th>
                <th class="nowrap">产线</th>
                <th class="nowrap">工单号</th>
                <th class="nowrap">状态</th>
                <th class="nowrap">到期预警</th>
                <th class="nowrap">剩余/逾期</th>
                <th class="nowrap">发起人</th>
                <th class="nowrap">当前处理人</th>
                <th class="nowrap">发起时间</th>
                <th class="nowrap">操作</th>
              </tr>
            </thead>
            <tbody>
              {list.value.length === 0 && (
                <tr><td colSpan={16} class="empty">{loading.value ? '加载中...' : '暂无数据'}</td></tr>
              )}
              {list.value.map((insp) => (
                <tr key={insp.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={!!selected.value[insp.id]}
                      onChange$={() => toggleSelect(insp.id)}
                    />
                  </td>
                  <td class="nowrap">
                    <span class="link" onClick$={() => gotoDetail(insp.id)}>{insp.inspection_no}</span>
                  </td>
                  <td>{insp.material_name}</td>
                  <td class="nowrap">{insp.material_code}</td>
                  <td class="nowrap">{insp.spec || '-'}</td>
                  <td class="nowrap">{insp.batch_no}</td>
                  <td class="nowrap">{insp.quantity}</td>
                  <td class="nowrap">{insp.production_line || '-'}</td>
                  <td class="nowrap">{insp.work_order_no || '-'}</td>
                  <td class="nowrap">
                    <span
                      class={{
                        tag: true,
                        'tag-warn': insp.status === 'pending_verify',
                        'tag-danger': insp.status === 'verify_failed',
                        'tag-info': insp.status === 'verify_completed',
                        'tag-success': insp.status === 'archived',
                      }}
                      style={{ color: STATUS_COLOR[insp.status as InspectionStatus], borderColor: STATUS_COLOR[insp.status as InspectionStatus] }}
                    >
                      {STATUS_LABEL[insp.status as InspectionStatus]}
                    </span>
                  </td>
                  <td class="nowrap">
                    <span
                      class={{
                        tag: true,
                        'tag-success': insp.warning_level === 'normal',
                        'tag-warn': insp.warning_level === 'approaching',
                        'tag-danger': insp.warning_level === 'overdue',
                      }}
                      style={{ color: WARNING_COLOR[insp.warning_level as WarningLevel] }}
                    >
                      {WARNING_LABEL[insp.warning_level as WarningLevel]}
                    </span>
                  </td>
                  <td class="nowrap" style={{ color: WARNING_COLOR[insp.warning_level as WarningLevel] }}>
                    {deadlineDiff(insp.deadline)}
                  </td>
                  <td class="nowrap">{insp.initiator_name}</td>
                  <td class="nowrap">{insp.current_handler || '-'}</td>
                  <td class="nowrap">{formatDate(insp.initiate_time)}</td>
                  <td class="nowrap">
                    <button class="btn btn-sm" onClick$={() => gotoDetail(insp.id)}>详情</button>
                    {canHandle(insp, 'submit_verify') && (
                      <button class="btn btn-sm btn-success" onClick$={() => openProcess(insp, 'submit_verify')}>重提</button>
                    )}
                    {canHandle(insp, 'process_verify') && (
                      <button class="btn btn-sm btn-success" onClick$={() => openProcess(insp, 'process_verify')}>通过</button>
                    )}
                    {canHandle(insp, 'reject_verify') && (
                      <button class="btn btn-sm btn-danger" onClick$={() => openProcess(insp, 'reject_verify')}>驳回</button>
                    )}
                    {canHandle(insp, 'confirm_archive') && (
                      <button class="btn btn-sm btn-success" onClick$={() => openProcess(insp, 'confirm_archive')}>归档</button>
                    )}
                    {canHandle(insp, 'reject_archive') && (
                      <button class="btn btn-sm btn-danger" onClick$={() => openProcess(insp, 'reject_archive')}>退回</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div class="pagination">
          <span class="page-info">共 {total.value} 条，第 {page.value} / {totalPages} 页</span>
          <button class="btn btn-sm" disabled={page.value <= 1} onClick$={() => { page.value--; fetchList(); }}>上一页</button>
          <button class="btn btn-sm" disabled={page.value >= totalPages} onClick$={() => { page.value++; fetchList(); }}>下一页</button>
        </div>
      </div>

      {processModalOpen.value && processItem.value && (
        <div class="modal-mask" onClick$={(e) => { if ((e.target as HTMLElement).classList.contains('modal-mask')) processModalOpen.value = false; }}>
          <div class="modal-box">
            <div class="modal-header">
              <h3>处理：{processItem.value.inspection_no}</h3>
              <span class="close" onClick$={() => (processModalOpen.value = false)}>×</span>
            </div>
            <div class="modal-body">
              <div class="info-grid" style="margin-bottom:16px;">
                <div class="info-item"><span class="label">物料：</span><span class="value">{processItem.value.material_name}</span></div>
                <div class="info-item"><span class="label">批次：</span><span class="value">{processItem.value.batch_no}</span></div>
                <div class="info-item"><span class="label">当前状态：</span><span class="value">{STATUS_LABEL[processItem.value.status as InspectionStatus]}</span></div>
                <div class="info-item"><span class="label">预警：</span><span class="value" style={{color: WARNING_COLOR[processItem.value.warning_level as WarningLevel]}}>{WARNING_LABEL[processItem.value.warning_level as WarningLevel]}</span></div>
              </div>
              <div class="form-row">
                <label>处理动作</label>
                <input value={{
                  submit_verify: '提交/重新提交核验',
                  process_verify: '核验通过',
                  reject_verify: '核验驳回',
                  confirm_archive: '确认归档',
                  reject_archive: '退回补正',
                }[processAction.value] || processAction.value} disabled />
              </div>
              <div class="form-row">
                <label>处理意见 <span style="color:#ff4d4f;">*</span></label>
                <textarea
                  rows={3}
                  placeholder="请填写处理意见"
                  value={processOpinion.value}
                  onInput$={(e) => (processOpinion.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
              {processItem.value.attachments && processItem.value.attachments.length > 0 && (
                <div class="form-row">
                  <label>勾选核验证据（提交核验/驳回必选）</label>
                  <div class="attachment-list">
                    {processItem.value.attachments.map((a) => (
                      <label key={a.id} class="attachment-item">
                        <input
                          type="checkbox"
                          checked={processEvidence.value.includes(a.id)}
                          onChange$={() => {
                            const cur = processEvidence.value;
                            if (cur.includes(a.id)) {
                              processEvidence.value = cur.filter((x) => x !== a.id);
                            } else {
                              processEvidence.value = [...cur, a.id];
                            }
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
                    <label>指派处理人</label>
                    <select value={processHandlerID.value} onChange$={(e) => (processHandlerID.value = (e.target as HTMLSelectElement).value)}>
                      <option value="">-- 自动指派 --</option>
                      {processAction.value === 'process_verify'
                        ? prodMgrUsers.value.map((u) => <option key={u.id} value={u.id}>{u.real_name}（{ROLE_LABEL[u.role]}）</option>)
                        : qualityUsers.value.map((u) => <option key={u.id} value={u.id}>{u.real_name}（{ROLE_LABEL[u.role]}）</option>)}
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
                  placeholder="描述异常情况，将同步到页面和接口"
                  value={processException.value}
                  onInput$={(e) => (processException.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <div class="form-row">
                <label>审计备注</label>
                <textarea
                  rows={2}
                  placeholder="内部备忘，不会流转给下一个环节"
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

      {batchModalOpen.value && (
        <div class="modal-mask" onClick$={(e) => { if ((e.target as HTMLElement).classList.contains('modal-mask')) batchModalOpen.value = false; }}>
          <div class="modal-box wide">
            <div class="modal-header">
              <h3>批量处理 {selectedIDs.value.length} 条记录</h3>
              <span class="close" onClick$={() => (batchModalOpen.value = false)}>×</span>
            </div>
            <div class="modal-body">
              <div class="form-row">
                <label>处理动作</label>
                <select value={batchAction.value} onChange$={(e) => (batchAction.value = (e.target as HTMLSelectElement).value)}>
                  {availableActions.value.map((a) => (
                    <option key={a.key} value={a.key}>{a.label}</option>
                  ))}
                </select>
              </div>
              <div class="form-row">
                <label>统一处理意见 <span style="color:#ff4d4f;">*</span></label>
                <textarea
                  rows={3}
                  placeholder="该意见将应用到所有选中记录"
                  value={batchOpinion.value}
                  onInput$={(e) => (batchOpinion.value = (e.target as HTMLTextAreaElement).value)}
                />
              </div>
              <div class="form-row">
                <label>审计备注</label>
                <textarea rows={2} placeholder="审计备注会写入每条记录的 audit_remarks，包括成功和失败项"
                  value={batchAuditRemark.value} onInput$={(e) => (batchAuditRemark.value = (e.target as HTMLTextAreaElement).value)} />
              </div>
              <div style="background:#fff7e6;padding:10px 14px;border-radius:4px;font-size:12px;color:#8c6d1f;margin-bottom:12px;">
                ⚠️ 注意：批量处理会逐条校验角色、状态、版本和证据。<b>逾期单不会整批放行</b>，每条失败都会单独给出原因，成功/失败记录会在详情留下处理痕迹。
              </div>
              <div style="max-height:180px;overflow:auto;border:1px solid #f0f0f0;border-radius:4px;padding:8px;">
                {selectedItems.value.map((i) => (
                  <div key={i.id} style={{padding:'6px 4px',borderBottom:'1px solid #f5f5f5',display:'flex',justifyContent:'space-between'}}>
                    <span>{i.inspection_no}</span>
                    <span style="color:#6b7280;">{i.material_name} · {STATUS_LABEL[i.status as InspectionStatus]}</span>
                  </div>
                ))}
              </div>
              {batchResult.value && (
                <div class="batch-result">
                  <h4>处理结果</h4>
                  <div class="summary">
                    共处理 <b>{batchResult.value.items.length}</b> 条：
                    <span class="s">成功 {batchResult.value.success_count}</span>，
                    <span class="f">失败 {batchResult.value.fail_count}</span>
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
              {!batchResult.value && <button class="btn btn-primary" onClick$={submitBatch}>确认批量处理</button>}
            </div>
          </div>
        </div>
      )}

      {toast.value && (
        <div class={{ toast: true, [toast.value.type]: true }}>{toast.value.msg}</div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: '首检记录台账 - 月底集中处理系统',
};
