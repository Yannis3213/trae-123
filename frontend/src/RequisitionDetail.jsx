import { createSignal, For, Show, onMount, createEffect } from 'solid-js';
import { useApp } from './store';
import { api } from './api';

export default function RequisitionDetail(props) {
  const store = useApp();
  const [requisition, setRequisition] = createSignal(null);
  const [logs, setLogs] = createSignal([]);
  const [editing, setEditing] = createSignal(false);
  const [editData, setEditData] = createSignal({});
  const [rejectReason, setRejectReason] = createSignal('');
  const [showRejectModal, setShowRejectModal] = createSignal(false);

  const loadData = async () => {
    const id = store.selectedId();
    if (!id) return;
    const result = await api.getRequisition(id);
    if (result.err) {
      props.showToast(result.err, 'error');
      setRequisition(null);
    } else {
      setRequisition(result.ok);
    }
    const logResult = await api.getOperationLogs(id);
    if (logResult.err) {
      setLogs([]);
    } else {
      setLogs(Array.isArray(logResult.ok) ? logResult.ok : []);
    }
  };

  onMount(loadData);

  createEffect(() => {
    const key = store.refreshKey();
    if (store.selectedId()) {
      loadData();
    }
  });

  const getDueStatus = (deadline, status) => {
    if (status === 'archived') return 'normal';
    const now = new Date();
    const dl = new Date(deadline);
    const diff = dl - now;
    const threeDays = 3 * 24 * 60 * 60 * 1000;
    if (diff < 0) return 'overdue';
    if (diff < threeDays) return 'near-due';
    return 'normal';
  };

  const dueStatusLabel = { overdue: '逾期', 'near-due': '临期', normal: '正常' };

  const canEdit = () => {
    const r = requisition();
    const u = store.user();
    if (!r || !u) return false;
    return u.role === 'store_manager' && (r.status === 'draft' || r.status === 'rejected' || r.status === 'resubmitted');
  };

  const canSubmit = () => {
    const r = requisition();
    const u = store.user();
    if (!r || !u) return false;
    return u.role === 'store_manager' && (r.status === 'draft' || r.status === 'rejected' || r.status === 'resubmitted');
  };

  const canVerify = () => {
    const r = requisition();
    const u = store.user();
    if (!r || !u) return false;
    return u.role === 'qc_specialist' && r.status === 'submitted';
  };

  const canReview = () => {
    const r = requisition();
    const u = store.user();
    if (!r || !u) return false;
    return u.role === 'operations_manager' && r.status === 'verified';
  };

  const canReject = () => {
    const r = requisition();
    const u = store.user();
    if (!r || !u) return false;
    return (u.role === 'qc_specialist' && r.status === 'submitted') ||
           (u.role === 'operations_manager' && r.status === 'verified');
  };

  const handleAction = async (action) => {
    const r = requisition();
    const u = store.user();
    const result = await api.changeStatus(r.id, {
      action,
      operator_id: u.id,
      operator_name: u.display_name,
      operator_role: u.role,
      version: r.version,
    });
    if (result.err) {
      props.showToast(result.err, 'error');
      loadData();
    } else {
      props.showToast(action === 'submit' ? '提交成功' : action === 'verify' ? '核验通过' : action === 'review' ? '归档成功' : '操作成功', 'success');
      store.triggerRefresh();
    }
  };

  const handleReject = async () => {
    const r = requisition();
    const u = store.user();
    const result = await api.changeStatus(r.id, {
      action: 'reject',
      reason: rejectReason(),
      operator_id: u.id,
      operator_name: u.display_name,
      operator_role: u.role,
      version: r.version,
    });
    if (result.err) {
      props.showToast(result.err, 'error');
      loadData();
    } else {
      props.showToast('已退回', 'warning');
      setShowRejectModal(false);
      setRejectReason('');
      store.triggerRefresh();
    }
  };

  const startEdit = () => {
    const r = requisition();
    setEditData({
      title: r.title,
      store_name: r.store_name,
      responsible_person: r.responsible_person,
      priority: r.priority,
      deadline: r.deadline.substring(0, 10),
      inspection_category: r.inspection_category,
      inspection_items: r.inspection_items,
      rectification_items: r.rectification_items,
      review_items: r.review_items,
      evidence_urls: r.evidence_urls,
      version: r.version,
    });
    setEditing(true);
  };

  const saveEdit = async () => {
    const r = requisition();
    const result = await api.updateRequisition(r.id, editData());
    if (result.err) {
      props.showToast(result.err, 'error');
      loadData();
    } else {
      props.showToast('保存成功', 'success');
      setEditing(false);
      store.triggerRefresh();
    }
  };

  const actionLabels = {
    create: '创建',
    submit: '提交',
    verify: '核验',
    review: '复核',
    reject: '退回',
    resubmit: '重新提交',
  };

  return (
    <Show when={requisition()}>
      <div>
        <div class="back-link" onClick={() => store.setCurrentView('list')}>
          ← 返回列表
        </div>

        <div class="page-header">
          <h2>{requisition().title}</h2>
          <div class="page-header-actions">
            <Show when={canEdit() && !editing()}>
              <button class="btn" onClick={startEdit}>编辑</button>
            </Show>
            <Show when={editing()}>
              <button class="btn btn-primary" onClick={saveEdit}>保存</button>
              <button class="btn" onClick={() => setEditing(false)}>取消</button>
            </Show>
            <Show when={canSubmit() && !editing()}>
              <button class="btn btn-primary" onClick={() => handleAction('submit')}>提交</button>
            </Show>
            <Show when={canVerify()}>
              <button class="btn btn-success" onClick={() => handleAction('verify')}>核验通过</button>
            </Show>
            <Show when={canReview()}>
              <button class="btn btn-success" onClick={() => handleAction('review')}>确认归档</button>
            </Show>
            <Show when={canReject()}>
              <button class="btn btn-danger" onClick={() => setShowRejectModal(true)}>退回</button>
            </Show>
          </div>
        </div>

        <Show when={requisition().rejection_reason}>
          <div style="background:#fce8e6;color:var(--danger);padding:12px 16px;border-radius:var(--radius);margin-bottom:16px;font-size:14px">
            <strong>退回原因：</strong>{requisition().rejection_reason}
          </div>
        </Show>

        <div style="display:flex;gap:12px;margin-bottom:20px">
          <span class={`badge badge-${requisition().status}`}>
            {props.statusLabels[requisition().status] || requisition().status}
          </span>
          <span class={`badge badge-${requisition().priority}`}>
            {props.priorityLabels[requisition().priority]}
          </span>
          <span class={`badge badge-${getDueStatus(requisition().deadline, requisition().status)}`}>
            {dueStatusLabel[getDueStatus(requisition().deadline, requisition().status)]}
          </span>
          <span style="font-size:13px;color:var(--text-secondary)">
            当前阶段：{props.stageLabels[requisition().stage]}
          </span>
        </div>

        <Show when={!editing()}>
          <div class="detail-section">
            <h3>门店巡检</h3>
            <div class="detail-grid">
              <div class="detail-field">
                <label>门店名称</label>
                <div class="value">{requisition().store_name}</div>
              </div>
              <div class="detail-field">
                <label>巡检类别</label>
                <div class="value">{requisition().inspection_category}</div>
              </div>
              <div class="detail-field">
                <label>责任人</label>
                <div class="value">{requisition().responsible_person}</div>
              </div>
              <div class="detail-field">
                <label>截止时间</label>
                <div class="value">{requisition().deadline.replace('T', ' ').substring(0, 16)}</div>
              </div>
              <div class="detail-field full">
                <label>巡检问题描述</label>
                <div class="value" style="white-space:pre-wrap">{requisition().inspection_items}</div>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <h3>问题整改</h3>
            <div class="detail-grid">
              <div class="detail-field full">
                <label>整改措施</label>
                <div class="value" style="white-space:pre-wrap">{requisition().rectification_items}</div>
              </div>
              <div class="detail-field full">
                <label>整改证据</label>
                <div class="value">
                  <Show
                    when={requisition().evidence_urls && requisition().evidence_urls !== '[]'}
                    fallback={<span style="color:var(--danger)">未上传证据</span>}
                  >
                    <div class="evidence-list">
                      <For each={(() => { try { return JSON.parse(requisition().evidence_urls); } catch(e) { return []; } })()}>
                        {(url) => <span class="evidence-tag">{url}</span>}
                      </For>
                    </div>
                  </Show>
                </div>
              </div>
            </div>
          </div>

          <div class="detail-section">
            <h3>复查销项</h3>
            <div class="detail-grid">
              <div class="detail-field full">
                <label>复查结论</label>
                <div class="value">
                  {requisition().review_items || '暂无'}
                </div>
              </div>
            </div>
          </div>
        </Show>

        <Show when={editing()}>
          <div class="detail-section">
            <h3>编辑巡检整改单</h3>
            <div class="form-grid">
              <div class="form-group">
                <label>标题</label>
                <input type="text" value={editData().title} onInput={(e) => setEditData({ ...editData(), title: e.target.value })} />
              </div>
              <div class="form-group">
                <label>门店名称</label>
                <input type="text" value={editData().store_name} onInput={(e) => setEditData({ ...editData(), store_name: e.target.value })} />
              </div>
              <div class="form-group">
                <label>责任人</label>
                <input type="text" value={editData().responsible_person} onInput={(e) => setEditData({ ...editData(), responsible_person: e.target.value })} />
              </div>
              <div class="form-group">
                <label>优先级</label>
                <select value={editData().priority} onChange={(e) => setEditData({ ...editData(), priority: e.target.value })}>
                  <option value="critical">紧急</option>
                  <option value="high">高</option>
                  <option value="medium">中</option>
                  <option value="low">低</option>
                </select>
              </div>
              <div class="form-group">
                <label>截止时间</label>
                <input type="date" value={editData().deadline} onInput={(e) => setEditData({ ...editData(), deadline: e.target.value })} />
              </div>
              <div class="form-group">
                <label>巡检类别</label>
                <input type="text" value={editData().inspection_category} onInput={(e) => setEditData({ ...editData(), inspection_category: e.target.value })} />
              </div>
              <div class="form-group full">
                <label>巡检问题描述</label>
                <textarea value={editData().inspection_items} onInput={(e) => setEditData({ ...editData(), inspection_items: e.target.value })} />
              </div>
              <div class="form-group full">
                <label>整改措施</label>
                <textarea value={editData().rectification_items} onInput={(e) => setEditData({ ...editData(), rectification_items: e.target.value })} />
              </div>
              <div class="form-group full">
                <label>复查结论</label>
                <textarea value={editData().review_items} onInput={(e) => setEditData({ ...editData(), review_items: e.target.value })} />
              </div>
              <div class="form-group full">
                <label>证据文件（JSON 数组格式）</label>
                <textarea value={editData().evidence_urls} onInput={(e) => setEditData({ ...editData(), evidence_urls: e.target.value })} />
              </div>
            </div>
          </div>
        </Show>

        <div class="detail-section">
          <h3>操作记录</h3>
          <div class="log-timeline">
            <For each={logs()}>
              {(log) => (
                <div class="log-item">
                  <div class="log-item-header">
                    <span class="log-item-action">{actionLabels[log.action] || log.action}</span>
                    <span class="log-item-time">{log.created_at.replace('T', ' ').substring(0, 16)}</span>
                    <Show when={log.version != null}>
                      <span class="badge badge-version">v{log.version}</span>
                    </Show>
                    <Show when={log.err_code}>
                      <span class="badge badge-error">{log.err_code}</span>
                    </Show>
                  </div>
                  <div class="log-item-detail">
                    {log.operator}（{props.roleLabels[log.operator_role] || log.operator_role}）{log.detail}
                  </div>
                </div>
              )}
            </For>
            <Show when={logs().length === 0}>
              <div class="empty-state" style="padding:24px">
                <p>暂无操作记录</p>
              </div>
            </Show>
          </div>
        </div>

        <Show when={showRejectModal()}>
          <div class="modal-overlay" onClick={() => setShowRejectModal(false)}>
            <div class="modal" onClick={(e) => e.stopPropagation()}>
              <h3>退回整改单</h3>
              <div class="form-group" style="margin-top:12px">
                <label>退回原因</label>
                <textarea
                  value={rejectReason()}
                  onInput={(e) => setRejectReason(e.target.value)}
                  placeholder="请说明退回原因"
                  style="min-height:120px"
                />
              </div>
              <div class="modal-actions">
                <button class="btn" onClick={() => setShowRejectModal(false)}>取消</button>
                <button class="btn btn-danger" onClick={handleReject} disabled={!rejectReason().trim()}>确认退回</button>
              </div>
            </div>
          </div>
        </Show>
      </div>
    </Show>
  );
}
