import { component$, useContext, useSignal, useTask$, $, useStore, useVisibleTask$ } from '@builder.io/qwik';
import { useNavigate, type DocumentHead, routeLoader$, type RequestEvent } from '@builder.io/qwik-city';
import type { BorrowOrder } from '~/api';
import { api, clearAuth, getToken } from '~/api';
import { AppContext } from '../layout';
import AppShell from '~/components/AppShell';
import dayjs from 'dayjs';

export const useOrdersLoader = routeLoader$(async (ev: RequestEvent) => {
  const cookie = ev.cookie?.get('token')?.value;
  return { ok: true };
});

export default component$(() => {
  const app = useContext(AppContext);
  const nav = useNavigate();
  const loading = useSignal(false);
  const showCreateModal = useSignal(false);
  const showBatchModal = useSignal(false);
  const selectedBatchAction = useSignal('');
  const batchComment = useSignal('');
  const keyword = useSignal('');
  const warningFilter = useSignal('');
  const statusFilter = useSignal('');
  const deptFilter = useSignal('');
  const handlerFilter = useSignal('');
  const activeTab = useSignal<string>('all');

  const createForm = useStore({
    applicant: '',
    department: '',
    instrument_name: '',
    instrument_model: '',
    serial_no: '',
    quantity: 1,
    purpose: '',
    borrow_date: dayjs().format('YYYY-MM-DD'),
    expected_return_date: dayjs().add(7, 'day').format('YYYY-MM-DD'),
  });

  const loadList = $(async () => {
    if (!app.user) return;
    loading.value = true;
    const params: Record<string, string> = {};
    if (keyword.value) params.keyword = keyword.value;
    if (warningFilter.value) params.warning_level = warningFilter.value;
    if (statusFilter.value) params.status = statusFilter.value;
    if (deptFilter.value) params.department = deptFilter.value;
    if (handlerFilter.value) params.handler = handlerFilter.value;
    app.filterParams = params;
    try {
      const r = await api.getOrders(params);
      if (r.code === 0) {
        app.currentOrders = r.data.list;
        app.lastListResponse = r.data;
      } else if (r.code === 401) {
        clearAuth();
        nav('/');
      } else {
        app.showToast(r.message || '加载失败', 'error');
      }
    } catch (e: any) {
      app.showToast('网络错误：' + (e?.message || ''), 'error');
    } finally {
      loading.value = false;
    }
  });

  useVisibleTask$(() => {
    if (!app.user) {
      // 让守卫触发
      const t = getToken();
      if (!t) {
        nav('/');
      }
    }
    loadList();
  });

  const toggleSelect = $((id: string) => {
    const next = new Set(app.selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    app.setSelected(next);
  });

  const toggleSelectAll = $((checked: boolean) => {
    if (!app.currentOrders) return;
    const next = new Set<string>();
    if (checked) {
      for (const o of app.currentOrders) next.add(o.id);
    }
    app.setSelected(next);
  });

  const goDetail = $((id: string) => {
    nav(`/orders/${id}`);
  });

  const resetFilter = $(() => {
    keyword.value = '';
    warningFilter.value = '';
    statusFilter.value = '';
    deptFilter.value = '';
    handlerFilter.value = '';
    activeTab.value = 'all';
    setTimeout(() => loadList(), 10);
  });

  const createOrder = $(async () => {
    const form = createForm;
    if (!form.applicant || !form.department || !form.instrument_name || !form.purpose || !form.borrow_date || !form.expected_return_date) {
      app.showToast('请填写所有必填项', 'error');
      return;
    }
    try {
      const r = await api.createOrder(form);
      if (r.code === 0) {
        app.showToast('借用单创建成功', 'success');
        showCreateModal.value = false;
        Object.assign(createForm, {
          applicant: '', department: '', instrument_name: '',
          instrument_model: '', serial_no: '', quantity: 1, purpose: '',
          borrow_date: dayjs().format('YYYY-MM-DD'),
          expected_return_date: dayjs().add(7, 'day').format('YYYY-MM-DD'),
        });
        loadList();
      } else {
        app.showToast(r.message || '创建失败', 'error');
      }
    } catch (e: any) {
      app.showToast('网络错误', 'error');
    }
  });

  const getBatchActionsForRole = (): { key: string; label: string; cls?: string }[] => {
    if (!app.user) return [];
    switch (app.user.role) {
      case 'registrar':
        return [
          { key: 'submit', label: '批量提交审核' },
          { key: 'resubmit', label: '批量重新提交' },
          { key: 'submit_usage', label: '批量提交使用登记' },
        ];
      case 'auditor':
        return [
          { key: 'verify_pass', label: '批量核验通过', cls: 'success' },
          { key: 'verify_fail', label: '批量核验失败', cls: 'danger' },
          { key: 'submit_return', label: '批量归还验收通过', cls: 'success' },
        ];
      case 'reviewer':
        return [
          { key: 'review_pass', label: '批量复核通过', cls: 'success' },
          { key: 'review_fail', label: '批量复核退回', cls: 'danger' },
          { key: 'archive', label: '批量复核归档', cls: 'success' },
          { key: 'reject_archive', label: '批量退回补正', cls: 'warning' },
        ];
      default:
        return [];
    }
  };

  const startBatch = $((action: string) => {
    if (app.selectedIds.size === 0) {
      app.showToast('请先选择至少一条单据', 'error');
      return;
    }
    selectedBatchAction.value = action;
    batchComment.value = '';
    showBatchModal.value = true;
  });

  const executeBatch = $(async () => {
    if (app.selectedIds.size === 0) return;
    const idsList = app.currentOrders
      .filter(o => app.selectedIds.has(o.id))
      .map(o => ({ id: o.id, version: o.version }));
    try {
      const r = await api.batchAction({
        ids: idsList,
        action: selectedBatchAction.value,
        comment: batchComment.value,
      });
      showBatchModal.value = false;
      if (r.code === 0) {
        app.showToast(r.message, r.data.failed > 0 ? 'warning' : 'success');
        // 跳转到结果页，存入 sessionStorage
        sessionStorage.setItem('last_batch_result', JSON.stringify(r.data));
        sessionStorage.setItem('last_batch_action', selectedBatchAction.value);
        nav('/batch-result');
        app.setSelected(new Set());
        loadList();
      } else {
        app.showToast(r.message || '批量处理失败', 'error');
      }
    } catch (e: any) {
      app.showToast('网络错误', 'error');
    }
  });

  const stats = app.lastListResponse?.role_stats;
  const departments = app.lastListResponse?.departments || [];

  const displayOrders = app.currentOrders || [];
  const tabCounts = {
    all: displayOrders.length,
    overdue: displayOrders.filter(o => o.warning_level === 'overdue').length,
    warning: displayOrders.filter(o => o.warning_level === 'warning').length,
    normal: displayOrders.filter(o => o.warning_level === 'normal').length,
    pending: displayOrders.filter(o => o.display_status === '待核验').length,
    failed: displayOrders.filter(o => o.display_status === '核验失败').length,
  };

  const allSelected = displayOrders.length > 0 && app.selectedIds.size === displayOrders.length;
  const someSelected = app.selectedIds.size > 0 && !allSelected;

  return (
    <AppShell>
      <div class="page-head">
        <h2 class="page-title">📋 仪器借用单列表</h2>
        <div style={{ display: 'flex', gap: '10px' }}>
          {app.user?.role === 'registrar' && (
            <button class="primary" onClick$={() => (showCreateModal.value = true)}>
              ➕ 新建借用单
            </button>
          )}
          <button onClick$={loadList} disabled={loading.value}>
            {loading.value ? '加载中...' : '🔄 刷新'}
          </button>
        </div>
      </div>

      {stats && (
        <div class="stats-grid">
          <div class="stat-card">
            <div class="icon total">📋</div>
            <div>
              <div class="value">{stats.total}</div>
              <div class="label">可见单据总数</div>
            </div>
          </div>
          <div class="stat-card" onClick$={() => { warningFilter.value = 'overdue'; activeTab.value = 'overdue'; loadList(); }} style={{ cursor: 'pointer' }}>
            <div class="icon overdue">⚠️</div>
            <div>
              <div class="value">{stats.overdue}</div>
              <div class="label">已逾期</div>
            </div>
          </div>
          <div class="stat-card" onClick$={() => { warningFilter.value = 'warning'; activeTab.value = 'warning'; loadList(); }} style={{ cursor: 'pointer' }}>
            <div class="icon warning">⏰</div>
            <div>
              <div class="value">{stats.warning}</div>
              <div class="label">临期（3天内）</div>
            </div>
          </div>
          <div class="stat-card" onClick$={() => { warningFilter.value = 'normal'; activeTab.value = 'normal'; loadList(); }} style={{ cursor: 'pointer' }}>
            <div class="icon normal">✅</div>
            <div>
              <div class="value">{stats.normal}</div>
              <div class="label">正常期限</div>
            </div>
          </div>
          <div class="stat-card" onClick$={() => { statusFilter.value = ''; activeTab.value = 'pending'; warningFilter.value=''; loadList(); }} style={{ cursor: 'pointer' }}>
            <div class="icon pending">🔍</div>
            <div>
              <div class="value">{stats.display.pending}</div>
              <div class="label">待核验</div>
            </div>
          </div>
          <div class="stat-card" onClick$={() => { activeTab.value = 'failed'; loadList(); }} style={{ cursor: 'pointer' }}>
            <div class="icon failed">❌</div>
            <div>
              <div class="value">{stats.display.failed}</div>
              <div class="label">核验失败/待补正</div>
            </div>
          </div>
        </div>
      )}

      <div class="filter-bar">
        <div class="filter-row">
          <div class="field" style={{ marginBottom: 0 }}>
            <label>关键字搜索</label>
            <input
              type="text"
              placeholder="单号/申请人/仪器名称/用途"
              bind:value={keyword}
              onKeyDown$={(e: any) => e.key === 'Enter' && loadList()}
            />
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label>预警等级</label>
            <select bind:value={warningFilter}>
              <option value="">全部</option>
              <option value="normal">正常</option>
              <option value="warning">临期</option>
              <option value="overdue">逾期</option>
            </select>
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label>学院部门</label>
            <select bind:value={deptFilter}>
              <option value="">全部</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div class="field" style={{ marginBottom: 0 }}>
            <label>当前处理角色</label>
            <select bind:value={handlerFilter}>
              <option value="">全部</option>
              <option value="registrar">仪器借用登记员</option>
              <option value="auditor">仪器借用审核主管</option>
              <option value="reviewer">高校实验室复核负责人</option>
            </select>
          </div>
          <div class="field filter-actions" style={{ marginBottom: 0 }}>
            <button onClick$={loadList} disabled={loading.value}>🔍 查询</button>
            <button class="ghost" onClick$={resetFilter}>重置</button>
          </div>
        </div>

        <div class="tabs" style={{ marginTop: '12px' }}>
          <div class={`tab ${activeTab.value === 'all' ? 'active' : ''}`} onClick$={() => { activeTab.value = 'all'; warningFilter.value = ''; statusFilter.value = ''; loadList(); }}>
            全部 ({tabCounts.all})
          </div>
          <div class={`tab ${activeTab.value === 'overdue' ? 'active' : ''}`} onClick$={() => { activeTab.value = 'overdue'; warningFilter.value = 'overdue'; loadList(); }}>
            ⚠️ 逾期 ({tabCounts.overdue})
          </div>
          <div class={`tab ${activeTab.value === 'warning' ? 'active' : ''}`} onClick$={() => { activeTab.value = 'warning'; warningFilter.value = 'warning'; loadList(); }}>
            ⏰ 临期 ({tabCounts.warning})
          </div>
          <div class={`tab ${activeTab.value === 'normal' ? 'active' : ''}`} onClick$={() => { activeTab.value = 'normal'; warningFilter.value = 'normal'; loadList(); }}>
            ✅ 正常 ({tabCounts.normal})
          </div>
          <div class={`tab ${activeTab.value === 'pending' ? 'active' : ''}`} onClick$={() => { activeTab.value = 'pending'; statusFilter.value = ''; loadList(); }}>
            🔍 待核验 ({tabCounts.pending})
          </div>
          <div class={`tab ${activeTab.value === 'failed' ? 'active' : ''}`} onClick$={() => { activeTab.value = 'failed'; statusFilter.value = 'pending_registrar_correct'; loadList(); }}>
            ❌ 核验失败 ({tabCounts.failed})
          </div>
        </div>
      </div>

      <div class="table-wrap">
        <div class="table-toolbar">
          <div class="left">
            <input
              type="checkbox"
              checked={allSelected}
              // @ts-ignore
              indeterminate={someSelected}
              onChange$={(e: any) => toggleSelectAll(e.target.checked)}
              title="全选"
            />
            {app.selectedIds.size > 0 && (
              <span class="selected-count">已选 {app.selectedIds.size} 条</span>
            )}
            {app.selectedIds.size > 0 && (
              <button class="ghost sm" onClick$={() => app.setSelected(new Set())}>清空选择</button>
            )}
          </div>
          <div class="right">
            {getBatchActionsForRole().map(a => (
              <button
                key={a.key}
                class={`${a.cls || ''} sm`}
                disabled={app.selectedIds.size === 0}
                onClick$={() => startBatch(a.key)}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        {loading.value && <div class="loading">加载中...</div>}

        {!loading.value && displayOrders.length === 0 && (
          <div class="empty">
            <div style={{ fontSize: '40px', marginBottom: '10px' }}>📭</div>
            <div>暂无符合条件的借用单</div>
            <div style={{ fontSize: '12px', marginTop: '8px' }}>
              提示：角色视角不同，可见单据不同。可切换角色查看更多。
            </div>
          </div>
        )}

        {!loading.value && displayOrders.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '40px' }}></th>
                  <th>借用单号</th>
                  <th>申请人/学院</th>
                  <th>仪器信息</th>
                  <th>用途</th>
                  <th>借用日期</th>
                  <th>到期日 / 预警</th>
                  <th>单据状态</th>
                  <th>当前处理</th>
                  <th style={{ width: '100px' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {displayOrders.map((o: BorrowOrder) => (
                  <tr key={o.id} style={{ cursor: 'pointer' }} onClick$={() => goDetail(o.id)}>
                    <td onClick$={(e: Event) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={app.selectedIds.has(o.id)}
                        onChange$={() => toggleSelect(o.id)}
                      />
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, fontFamily: 'monospace' }}>{o.order_no}</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                        v{o.version} · {dayjs(o.created_at).format('MM-DD HH:mm')}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{o.applicant}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{o.department}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{o.instrument_name}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        {o.instrument_model || '—'}
                        {o.serial_no ? ` · ${o.serial_no}` : ''}
                      </div>
                      {o.quantity > 1 && (
                        <div style={{ fontSize: '11px', color: '#d97706' }}>× {o.quantity} 台</div>
                      )}
                    </td>
                    <td style={{ maxWidth: '200px' }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as any }}>
                        {o.purpose}
                      </div>
                    </td>
                    <td>
                      <div>{o.borrow_date}</div>
                    </td>
                    <td>
                      <div>{o.expected_return_date}</div>
                      <div style={{ marginTop: '4px' }}>
                        {o.warning_level === 'overdue' && (
                          <span class="badge badge-danger">
                            ⚠️ 逾期 {dayjs().diff(o.expected_return_date, 'day')} 天
                          </span>
                        )}
                        {o.warning_level === 'warning' && (
                          <span class="badge badge-warning">
                            ⏰ 临期 {dayjs(o.expected_return_date).diff(dayjs(), 'day') + 1} 天
                          </span>
                        )}
                        {o.warning_level === 'normal' && (
                          <span class="badge badge-success">✅ 正常</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span class={`badge ${
                        o.display_status === '核验失败' ? 'badge-danger' :
                        o.display_status === '核验完成' ? 'badge-success' :
                        'badge-primary'
                      }`}>
                        {o.display_status}
                      </span>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                        {o.status_name}
                      </div>
                    </td>
                    <td>
                      {o.handler_role_name ? (
                        <div>
                          <span class="badge badge-info">{o.handler_role_name}</span>
                        </div>
                      ) : (
                        <span class="badge badge-muted">—</span>
                      )}
                    </td>
                    <td onClick$={(e: Event) => e.stopPropagation()}>
                      <button class="sm primary" onClick$={() => goDetail(o.id)}>详情 / 办理</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreateModal.value && (
        <div class="modal-mask" onClick$={() => (showCreateModal.value = false)}>
          <div class="modal" onClick$={(e: Event) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>➕ 新建仪器借用单</h3>
              <button class="ghost sm" onClick$={() => (showCreateModal.value = false)}>✕</button>
            </div>
            <div class="modal-body">
              <div class="detail-grid">
                <div class="field"><label>申请人 *</label>
                  <input bind:value={createForm.applicant} placeholder="如：陈老师" /></div>
                <div class="field"><label>学院部门 *</label>
                  <input bind:value={createForm.department} placeholder="如：物理学院" /></div>
                <div class="field"><label>仪器名称 *</label>
                  <input bind:value={createForm.instrument_name} placeholder="如：电子显微镜" /></div>
                <div class="field"><label>型号规格</label>
                  <input bind:value={createForm.instrument_model} placeholder="如：JEM-2100" /></div>
                <div class="field"><label>资产编号</label>
                  <input bind:value={createForm.serial_no} placeholder="如：EM-001" /></div>
                <div class="field"><label>数量（台）</label>
                  <input type="number" min={1} bind:value={createForm.quantity as any} /></div>
                <div class="field"><label>借用日期 *</label>
                  <input type="date" bind:value={createForm.borrow_date} /></div>
                <div class="field"><label>预计归还日 *</label>
                  <input type="date" bind:value={createForm.expected_return_date} /></div>
                <div class="field full"><label>使用目的 *</label>
                  <textarea bind:value={createForm.purpose} rows={3} placeholder="简要说明借用用途" /></div>
              </div>
            </div>
            <div class="modal-foot">
              <button onClick$={() => (showCreateModal.value = false)}>取消</button>
              <button class="primary" onClick$={createOrder}>创建借用单</button>
            </div>
          </div>
        </div>
      )}

      {showBatchModal.value && (
        <div class="modal-mask" onClick$={() => (showBatchModal.value = false)}>
          <div class="modal" onClick$={(e: Event) => e.stopPropagation()}>
            <div class="modal-head">
              <h3>🔨 批量操作确认</h3>
              <button class="ghost sm" onClick$={() => (showBatchModal.value = false)}>✕</button>
            </div>
            <div class="modal-body">
              <div style={{ padding: '14px', background: '#eff6ff', borderRadius: '8px', marginBottom: '16px', border: '1px solid #bfdbfe' }}>
                <div style={{ marginBottom: '6px', fontSize: '13px', color: '#1e40af', fontWeight: 500 }}>
                  ⚙️ 即将执行动作：<strong>{selectedBatchAction.value}</strong>
                </div>
                <div style={{ fontSize: '13px' }}>
                  本次将处理 <strong style={{ color: '#1e40af' }}>{app.selectedIds.size}</strong> 条借用单。
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '8px' }}>
                  系统将逐条校验：角色权限、处理人归属、单据状态、版本号、必要证据、逾期拦截。
                  不通过的单据会单独返回失败原因，不会影响其他单据。
                </div>
              </div>
              <div class="field" style={{ marginBottom: 0 }}>
                <label>处理备注（可选）</label>
                <textarea bind:value={batchComment} rows={3} placeholder="如：月底集中批量处理" />
              </div>
            </div>
            <div class="modal-foot">
              <button onClick$={() => (showBatchModal.value = false)}>取消</button>
              <button class="primary" onClick$={executeBatch}>确认执行批量处理</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
});

export const head: DocumentHead = {
  title: '仪器借用单列表 - 高校实验室-月底集中处理仪器借用单系统',
};
