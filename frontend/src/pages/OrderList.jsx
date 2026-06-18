import { createSignal, onMount, Show, For } from 'solid-js';
import { createStore } from 'solid-js/store';
import { useNavigate, A } from '../router.jsx';
import { api, showToast, useAuthStore } from '../store/auth.jsx';
import {
  StatusBadge, WarningBadge, RoleBadge, ExceptionBadge,
  Modal, Pagination, formatTime
} from '../components/Common.jsx';

export default function OrderList() {
  const navigate = useNavigate();
  const { userRole, permissions, currentUser } = useAuthStore();
  const [loading, setLoading] = createSignal(false);
  const [orders, setOrders] = createSignal([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [perPage] = createSignal(10);

  const [filters, setFilters] = createStore({
    keyword: '',
    status: '',
    exception_type: '',
    warning_level: '',
    handler_role: '',
    only_my: false,
  });

  const [selected, setSelected] = createSignal(new Set());
  const [selAll, setSelAll] = createSignal(false);

  const [createModal, setCreateModal] = createSignal(false);
  const [form, setForm] = createSignal({});
  const [users, setUsers] = createSignal([]);

  const [returnModal, setReturnModal] = createStore({ open: false, forBatch: false });
  const [returnForm, setReturnForm] = createStore({
    reason: '', exception_type: 'returned', back_to_role: 'meeting_auditor'
  });

  const [deadlineModal, setDeadlineModal] = createStore({ open: false });
  const [deadlineForm, setDeadlineForm] = createStore({ deadline: '' });

  onMount(async () => {
    try {
      setUsers(await api.getUsers());
    } catch {}
    load();
  });

  async function load() {
    try {
      setLoading(true);
      const params = {
        page: page(),
        per_page: perPage(),
        ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v !== false))
      };
      if (filters.only_my) params.only_my = 'true';
      const data = await api.listOrders(params);
      setOrders(data.items || []);
      setTotal(data.total || 0);
      setSelected(new Set());
      setSelAll(false);
    } catch (e) {
      showToast(e.message || '加载失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  function toggleSel(id) {
    const s = new Set(selected());
    if (s.has(id)) s.delete(id); else s.add(id);
    setSelected(s);
  }

  function toggleSelAll() {
    if (selected().size === orders().length && orders().length > 0) {
      setSelected(new Set());
      setSelAll(false);
    } else {
      setSelected(new Set(orders().map(o => o.id)));
      setSelAll(true);
    }
  }

  function submitFilter() {
    setPage(1);
    load();
  }

  function resetFilter() {
    setFilters({
      keyword: '', status: '', exception_type: '',
      warning_level: '', handler_role: '', only_my: false
    });
    setPage(1);
    load();
  }

  async function doCreate() {
    try {
      setLoading(true);
      const payload = { ...form() };
      if (!payload.title || !payload.meeting_date) {
        showToast('请填写会议标题和日期', 'warning');
        return;
      }
      await api.createOrder(payload);
      showToast('会议订单创建成功，已提交至客房主管签收办理', 'success');
      setCreateModal(false);
      setForm({});
      load();
    } catch (e) {
      if (e.status === 409) {
        showToast(e.message || '并发冲突，请刷新重试', 'error');
      } else {
        showToast(e.message || '创建失败', 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  async function doBatchSignOff() {
    if (selected().size === 0) { showToast('请先选择订单', 'warning'); return; }
    try {
      setLoading(true);
      const r = await api.batchAction({
        ids: [...selected()],
        action: 'sign_off',
        remark: '月底集中批量办理'
      });
      showToast(`批量办理：成功 ${r.success} 条，失败 ${r.failed} 条`, r.failed ? 'warning' : 'success');
      load();
    } catch (e) {
      showToast(e.message || '操作失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function doBatchArchive() {
    if (selected().size === 0) { showToast('请先选择订单', 'warning'); return; }
    try {
      setLoading(true);
      const r = await api.batchAction({
        ids: [...selected()],
        action: 'archive',
        remark: '月底集中批量归档'
      });
      showToast(`批量归档：成功 ${r.success} 条，失败 ${r.failed} 条`, r.failed ? 'warning' : 'success');
      load();
    } catch (e) {
      showToast(e.message || '操作失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function doBatchSetDeadline() {
    if (selected().size === 0) { showToast('请先选择订单', 'warning'); return; }
    if (!deadlineForm.deadline) { showToast('请选择截止时间', 'warning'); return; }
    try {
      setLoading(true);
      const iso = new Date(deadlineForm.deadline).toISOString();
      const r = await api.batchAction({
        ids: [...selected()],
        action: 'set_deadline',
        deadline: iso
      });
      showToast(`批量设置截止时间：成功 ${r.success} 条，失败 ${r.failed} 条`, r.failed ? 'warning' : 'success');
      setDeadlineModal('open', false);
      setDeadlineForm('deadline', '');
      load();
    } catch (e) {
      showToast(e.message || '操作失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function doBatchReturn() {
    if (selected().size === 0) { showToast('请先选择订单', 'warning'); return; }
    if (!returnForm.reason) { showToast('请填写退回原因', 'warning'); return; }
    try {
      setLoading(true);
      const r = await api.batchAction({
        ids: [...selected()],
        action: 'return_for_correction',
        reason: returnForm.reason,
        exception_type: returnForm.exception_type,
        back_to_role: returnForm.back_to_role,
      });
      showToast(`批量退回：成功 ${r.success} 条，失败 ${r.failed} 条`, r.failed ? 'warning' : 'success');
      setReturnModal('open', false);
      setReturnForm({ reason: '', exception_type: 'returned', back_to_role: 'meeting_auditor' });
      load();
    } catch (e) {
      showToast(e.message || '操作失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function doExport() {
    try {
      await api.exportCsv({ include_completed: 'true' });
      showToast('已开始导出 CSV', 'success');
    } catch (e) {
      showToast(e.message || '导出失败', 'error');
    }
  }

  return (
    <div>
      <div class="page-header">
        <div>
          <h2 class="page-title">会议订单</h2>
          <div class="page-subtitle">列表筛选进入详情办理，支持批量推进 · 月底集中处理</div>
        </div>
      </div>

      <div class="filter-bar">
        <div class="filter-item">
          <label>关键词</label>
          <input
            placeholder="订单号/标题/部门/联系人"
            value={filters.keyword}
            onInput={e => setFilters('keyword', e.target.value)}
          />
        </div>
        <div class="filter-item">
          <label>订单状态</label>
          <select
            value={filters.status}
            onChange={e => setFilters('status', e.target.value)}
          >
            <option value="">全部</option>
            <option value="pending_sign">待签收</option>
            <option value="exception_return">异常回传</option>
            <option value="signed_completed">签收完成</option>
          </select>
        </div>
        <div class="filter-item">
          <label>异常类型</label>
          <select
            value={filters.exception_type}
            onChange={e => setFilters('exception_type', e.target.value)}
          >
            <option value="">全部</option>
            <option value="missing_material">缺材料</option>
            <option value="overdue">逾期</option>
            <option value="returned">退回</option>
            <option value="concurrency_conflict">并发冲突</option>
          </select>
        </div>
        <div class="filter-item">
          <label>预警等级</label>
          <select
            value={filters.warning_level}
            onChange={e => setFilters('warning_level', e.target.value)}
          >
            <option value="">全部</option>
            <option value="normal">正常</option>
            <option value="warn">预警</option>
            <option value="danger">紧急</option>
          </select>
        </div>
        <div class="filter-item">
          <label>当前处理环节</label>
          <select
            value={filters.handler_role}
            onChange={e => setFilters('handler_role', e.target.value)}
          >
            <option value="">全部</option>
            <option value="meeting_registrar">前厅接待（待补正）</option>
            <option value="meeting_auditor">客房主管（待办理）</option>
            <option value="group_reviewer">值班经理（待复核）</option>
          </select>
        </div>
        <div class="filter-item" style={{ flexDirection: 'row', alignItems: 'center', minWidth: 120 }}>
          <label class="checkbox">
            <input
              type="checkbox"
              checked={filters.only_my}
              onChange={e => setFilters('only_my', e.target.checked)}
            />
            只看我的待办
          </label>
        </div>
        <div class="filter-actions">
          <button onClick={resetFilter}>重置</button>
          <button class="primary" onClick={submitFilter}>查询</button>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <Show when={userRole() === 'meeting_registrar' && permissions().can_create}>
            <button class="primary" onClick={() => setCreateModal(true)}>+ 新建会议订单</button>
          </Show>
        </div>
        <div class="toolbar-right">
          <button onClick={doExport}>📤 导出 CSV</button>
          <button onClick={load}>🔄 刷新</button>
        </div>
      </div>

      <Show when={selected().size > 0}>
        <div class="selected-bar">
          <span>已选 <strong>{selected().size}</strong> 项</span>
          <Show when={userRole() === 'meeting_auditor' && permissions().can_sign_off}>
            <button class="primary" onClick={doBatchSignOff}>批量签收办理</button>
          </Show>
          <Show when={userRole() === 'group_reviewer' && permissions().can_archive}>
            <button class="success" onClick={doBatchArchive}>批量复核归档</button>
          </Show>
          <button onClick={() => setDeadlineModal('open', true)}>批量设置截止时间</button>
          <Show when={userRole() === 'meeting_auditor' || userRole() === 'group_reviewer'}>
            <button class="danger" onClick={() => setReturnModal({ open: true, forBatch: true })}>批量退回</button>
          </Show>
          <button onClick={() => { setSelected(new Set()); setSelAll(false); }}>取消选择</button>
        </div>
      </Show>

      <div class="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table>
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input
                  type="checkbox"
                  checked={orders().length > 0 && selected().size === orders().length}
                  onChange={toggleSelAll}
                />
              </th>
              <th>订单号</th>
              <th>会议标题</th>
              <th>会议日期/时间</th>
              <th>场地</th>
              <th>主办部门</th>
              <th>状态</th>
              <th>当前处理环节</th>
              <th>异常</th>
              <th>预警</th>
              <th>截止时间</th>
              <th style={{ width: 80 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            <Show when={orders().length === 0 && !loading()}>
              <tr><td colspan="12"><div class="empty-state">暂无数据，请调整筛选条件</div></td></tr>
            </Show>
            <For each={orders()}>
              {o => (
                <tr style={{
                  background: o.warning_level === 'danger' ? '#fffbfb'
                    : o.warning_level === 'warn' ? '#fffdf5' : undefined
                }}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selected().has(o.id)}
                      onChange={() => toggleSel(o.id)}
                    />
                  </td>
                  <td style={{ fontFamily: 'SFMono-Regular, Consolas, monospace', fontSize: 12 }}>
                    {o.order_no}
                  </td>
                  <td>
                    <span class="link" onClick={() => navigate(`/orders/${o.id}`)}>
                      {o.title}
                    </span>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div>{o.meeting_date || '-'}</div>
                    <div style={{ color: '#8c8c8c', fontSize: 12 }}>
                      {o.start_time || ''} - {o.end_time || ''}
                    </div>
                  </td>
                  <td>{o.venue || '-'}</td>
                  <td>{o.host_department || '-'}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td><RoleBadge role={o.current_handler_role} /></td>
                  <td><ExceptionBadge type={o.exception_type} /></td>
                  <td><WarningBadge level={o.warning_level} /></td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div>{formatTime(o.deadline)}</div>
                  </td>
                  <td>
                    <button class="small primary" onClick={() => navigate(`/orders/${o.id}`)}>办理</button>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
        <div style={{ padding: '0 16px' }}>
          <Pagination
            page={page()}
            perPage={perPage()}
            total={total()}
            onPageChange={(p) => { setPage(p); load(); }}
          />
        </div>
      </div>

      <Modal
        open={createModal()}
        title="新建会议订单（前厅接待 - 会议预订登记）"
        onClose={() => setCreateModal(false)}
        footer={
          <>
            <button onClick={() => setCreateModal(false)}>取消</button>
            <button class="primary" onClick={doCreate}>创建并提交</button>
          </>
        }
      >
        <OrderForm form={form} setForm={setForm} users={users()} mode="create" />
      </Modal>

      <Modal
        open={deadlineModal.open}
        title="批量设置截止时间"
        onClose={() => setDeadlineModal('open', false)}
        footer={
          <>
            <button onClick={() => setDeadlineModal('open', false)}>取消</button>
            <button class="primary" onClick={doBatchSetDeadline}>确认设置</button>
          </>
        }
      >
        <div class="form-item">
          <label>统一截止时间（已选 {selected().size} 条）</label>
          <input
            type="datetime-local"
            value={deadlineForm.deadline}
            onInput={e => setDeadlineForm('deadline', e.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={returnModal.open}
        title={`批量退回（已选 ${selected().size} 条）`}
        onClose={() => setReturnModal('open', false)}
        footer={
          <>
            <button onClick={() => setReturnModal('open', false)}>取消</button>
            <button class="danger" onClick={doBatchReturn}>确认退回</button>
          </>
        }
      >
        <Show when={userRole() === 'group_reviewer'}>
          <div class="form-item" style={{ marginBottom: 16 }}>
            <label>退回到</label>
            <select
              value={returnForm.back_to_role}
              onChange={e => setReturnForm('back_to_role', e.target.value)}
            >
              <option value="meeting_auditor">客房主管（重新办理）</option>
              <option value="meeting_registrar">前厅接待（重新补正）</option>
            </select>
          </div>
        </Show>
        <div class="form-item" style={{ marginBottom: 16 }}>
          <label>异常类型</label>
          <select
            value={returnForm.exception_type}
            onChange={e => setReturnForm('exception_type', e.target.value)}
          >
            {userRole() === 'meeting_auditor' && <option value="missing_material">缺材料</option>}
            <option value="returned">退回（不通过）</option>
          </select>
        </div>
        <div class="form-item">
          <label>退回原因 *</label>
          <textarea
            placeholder="请填写批量退回原因..."
            rows={5}
            value={returnForm.reason}
            onInput={e => setReturnForm('reason', e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}

function OrderForm({ form, setForm, users, mode = 'edit' }) {
  function setF(k, v) {
    const nf = { ...form(), [k]: v };
    setForm(nf);
  }
  const auditorUsers = users.filter(u => u.role === 'meeting_auditor');

  return (
    <div>
      <div class="section-title">会议预订信息</div>
      <div class="form-grid">
        <div class="form-item">
          <label>会议标题 *</label>
          <input value={form().title || ''} onInput={e => setF('title', e.target.value)} placeholder="如：集团Q2季度高管例会" />
        </div>
        <div class="form-item">
          <label>会议类型</label>
          <select value={form().meeting_type || ''} onChange={e => setF('meeting_type', e.target.value)}>
            <option value="">请选择</option>
            <option>季度例会</option><option>月度会议</option><option>区域会议</option>
            <option>战略会议</option><option>技术评审</option><option>协调会</option>
            <option>供应商大会</option><option>筹备会议</option><option>其他</option>
          </select>
        </div>
        <div class="form-item">
          <label>会议日期 *</label>
          <input type="date" value={form().meeting_date || ''} onInput={e => setF('meeting_date', e.target.value)} />
        </div>
        <div class="form-item">
          <label>开始时间 *</label>
          <input type="time" value={form().start_time || ''} onInput={e => setF('start_time', e.target.value)} />
        </div>
        <div class="form-item">
          <label>结束时间 *</label>
          <input type="time" value={form().end_time || ''} onInput={e => setF('end_time', e.target.value)} />
        </div>
        <div class="form-item">
          <label>场地 *</label>
          <input value={form().venue || ''} onInput={e => setF('venue', e.target.value)} placeholder="如：一号宴会厅A区" />
        </div>
        <div class="form-item">
          <label>主办部门</label>
          <input value={form().host_department || ''} onInput={e => setF('host_department', e.target.value)} placeholder="如：总裁办" />
        </div>
        <div class="form-item">
          <label>预计人数</label>
          <input type="number" value={form().expected_attendees || ''} onInput={e => setF('expected_attendees', e.target.value)} />
        </div>
        <div class="form-item">
          <label>联系人</label>
          <input value={form().host_contact || ''} onInput={e => setF('host_contact', e.target.value)} />
        </div>
        <div class="form-item">
          <label>联系电话</label>
          <input value={form().host_phone || ''} onInput={e => setF('host_phone', e.target.value)} />
        </div>
        {mode === 'create' && auditorUsers.length > 0 && (
          <div class="form-item">
            <label>指派客房主管</label>
            <select value={form().assigned_to || ''} onChange={e => setF('assigned_to', e.target.value ? Number(e.target.value) : null)}>
              <option value="">由客房主管池签收</option>
              {auditorUsers.map(u => (
                <option value={u.id}>{u.full_name} ({u.department || ''})</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div class="section-title">场地布置</div>
      <div class="form-grid">
        <div class="form-item">
          <label>布置要求</label>
          <input value={form().layout_requirement || ''} onInput={e => setF('layout_requirement', e.target.value)} placeholder="如：课桌式、35人" />
        </div>
        <div class="form-item">
          <label>设备需求</label>
          <input value={form().equipment || ''} onInput={e => setF('equipment', e.target.value)} placeholder="如：投影仪、麦克风、白板" />
        </div>
        <div class="form-item full-width">
          <label>餐饮安排</label>
          <input value={form().catering || ''} onInput={e => setF('catering', e.target.value)} placeholder="如：茶歇（咖啡、点心）、自助午餐" />
        </div>
      </div>

      <div class="section-title">费用确认</div>
      <div class="form-grid">
        <div class="form-item">
          <label>预算金额 (元)</label>
          <input type="number" value={form().budget_amount || ''} onInput={e => setF('budget_amount', e.target.value)} />
        </div>
        <div class="form-item">
          <label>实际金额 (元)</label>
          <input type="number" value={form().actual_amount || ''} onInput={e => setF('actual_amount', e.target.value)} />
        </div>
        <div class="form-item">
          <label>结算状态</label>
          <select value={form().settlement_status || '未结算'} onChange={e => setF('settlement_status', e.target.value)}>
            <option>未结算</option><option>已对账</option><option>已结算</option>
          </select>
        </div>
        <div class="form-item full-width">
          <label>发票信息</label>
          <input value={form().invoice_info || ''} onInput={e => setF('invoice_info', e.target.value)} placeholder="发票抬头、税号等" />
        </div>
      </div>
    </div>
  );
}
