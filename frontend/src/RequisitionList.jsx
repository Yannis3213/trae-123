import { createSignal, For, Show, onMount, createEffect } from 'solid-js';
import { useApp } from './store';
import { api } from './api';

export default function RequisitionList(props) {
  const store = useApp();
  const [requisitions, setRequisitions] = createSignal([]);
  const [stats, setStats] = createSignal(null);
  const [selectedItems, setSelectedItems] = createSignal([]);
  const [batchResult, setBatchResult] = createSignal(null);
  const [showBatchModal, setShowBatchModal] = createSignal(false);
  const [batchAction, setBatchAction] = createSignal('');

  const [filterStatus, setFilterStatus] = createSignal('');
  const [filterPriority, setFilterPriority] = createSignal('');
  const [filterResponsible, setFilterResponsible] = createSignal('');
  const [filterDeadlineFrom, setFilterDeadlineFrom] = createSignal('');
  const [filterDeadlineTo, setFilterDeadlineTo] = createSignal('');
  const [filterKeyword, setFilterKeyword] = createSignal('');

  const loadData = async () => {
    const stage = store.filterStage();
    const params = { stage };
    if (filterStatus()) params.status = filterStatus();
    if (filterPriority()) params.priority = filterPriority();
    if (filterResponsible()) params.responsible_person = filterResponsible();
    if (filterDeadlineFrom()) params.deadline_from = filterDeadlineFrom();
    if (filterDeadlineTo()) params.deadline_to = filterDeadlineTo();
    if (filterKeyword()) params.keyword = filterKeyword();

    const result = await api.listRequisitions(params);
    if (result.err) {
      props.showToast(result.err, 'error');
      setRequisitions([]);
    } else {
      setRequisitions(Array.isArray(result.ok) ? result.ok : []);
    }
    setSelectedItems([]);
    setBatchResult(null);
  };

  const loadStats = async () => {
    const result = await api.getStats();
    if (result.err) {
      props.showToast(result.err, 'error');
      setStats(null);
    } else {
      setStats(result.ok);
    }
  };

  onMount(() => { loadData(); loadStats(); });

  createEffect(() => {
    const stage = store.filterStage();
    const key = store.refreshKey();
    loadData();
    loadStats();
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

  const dueStatusLabel = {
    overdue: '逾期',
    'near-due': '临期',
    normal: '正常',
  };

  const selectedIds = () => selectedItems().map(it => it.id);

  const toggleSelect = (r) => {
    setSelectedItems(prev =>
      prev.some(x => x.id === r.id) ? prev.filter(x => x.id !== r.id) : [...prev, { id: r.id, version: r.version }]
    );
    setBatchResult(null);
  };

  const toggleAll = () => {
    const ids = selectedIds();
    if (ids.length === requisitions().length && requisitions().length > 0) {
      setSelectedItems([]);
    } else {
      setSelectedItems(requisitions().map(r => ({ id: r.id, version: r.version })));
    }
    setBatchResult(null);
  };

  const handleBatchAction = async () => {
    if (selectedItems().length === 0) {
      props.showToast('请先选择整改单', 'warning');
      return;
    }
    const result = await api.batchAction({
      items: selectedItems(),
      action: batchAction(),
      operator_id: store.user().id,
      operator_name: store.user().display_name,
      operator_role: store.user().role,
    });
    if (result.err) {
      props.showToast(result.err, 'error');
      return;
    }
    const batchData = result.ok;
    setBatchResult(batchData);
    if (batchData.failed && batchData.failed.length === 0) {
      props.showToast(`批量操作成功，共${batchData.success_ids.length}条`, 'success');
    } else if (batchData.success_ids && batchData.success_ids.length > 0) {
      props.showToast(`部分成功：${batchData.success_ids.length}条成功，${batchData.failed.length}条失败`, 'warning');
    } else {
      props.showToast('批量操作全部失败', 'error');
    }
    store.triggerRefresh();
  };

  const handleResetSeed = async () => {
    const result = await api.resetSeed();
    if (result.err) {
      props.showToast(result.err, 'error');
    } else {
      props.showToast('种子数据已重置', 'success');
      store.triggerRefresh();
    }
  };

  return (
    <div>
      <div class="page-header">
        <h2>{props.stageLabels[store.filterStage()]}</h2>
        <div class="page-header-actions">
          <Show when={store.user()?.role === 'store_manager' && store.filterStage() === 'registration'}>
            <button class="btn btn-primary" onClick={props.onCreateClick}>+ 新建整改单</button>
          </Show>
          <button class="btn" onClick={() => { loadData(); loadStats(); }}>刷新</button>
          <button class="btn btn-warning" onClick={handleResetSeed}>重置演示数据</button>
        </div>
      </div>

      <Show when={stats()}>
        <div class="stats-row">
          <div class="stat-card">
            <div class="stat-card-value">{stats().total}</div>
            <div class="stat-card-label">总计</div>
          </div>
          <div class="stat-card overdue">
            <div class="stat-card-value">{stats().overdue_count}</div>
            <div class="stat-card-label">逾期</div>
          </div>
          <div class="stat-card near-due">
            <div class="stat-card-value">{stats().near_due_count}</div>
            <div class="stat-card-label">临期</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-value">{stats().normal_count}</div>
            <div class="stat-card-label">正常</div>
          </div>
        </div>
      </Show>

      <div class="filter-bar">
        <select value={filterStatus()} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="">全部状态</option>
          <option value="pending_submit">待提交</option>
          <option value="submitted">已提交</option>
          <option value="verified">已核验</option>
          <option value="archived">已归档</option>
          <option value="rejected">已退回</option>
          <option value="resubmit">重新提交</option>
        </select>
        <select value={filterPriority()} onChange={(e) => setFilterPriority(e.target.value)}>
          <option value="">全部优先级</option>
          <option value="critical">紧急</option>
          <option value="high">高</option>
          <option value="medium">中</option>
          <option value="low">低</option>
        </select>
        <input
          type="text"
          placeholder="责任人"
          value={filterResponsible()}
          onInput={(e) => setFilterResponsible(e.target.value)}
        />
        <input
          type="date"
          value={filterDeadlineFrom()}
          onInput={(e) => setFilterDeadlineFrom(e.target.value)}
        />
        <input
          type="date"
          value={filterDeadlineTo()}
          onInput={(e) => setFilterDeadlineTo(e.target.value)}
        />
        <input
          type="text"
          placeholder="关键词搜索"
          value={filterKeyword()}
          onInput={(e) => setFilterKeyword(e.target.value)}
        />
        <button class="btn btn-primary btn-sm" onClick={loadData}>查询</button>
      </div>

      <Show when={selectedItems().length > 0}>
        <div class="batch-bar">
          <span>已选择 <span class="selected-count">{selectedItems().length}</span> 条</span>
          <Show when={store.user()?.role === 'store_manager' && store.filterStage() === 'registration'}>
            <button class="btn btn-primary btn-sm" onClick={() => { setBatchAction('submit'); setShowBatchModal(true); }}>批量提交</button>
          </Show>
          <Show when={store.user()?.role === 'qc_specialist' && store.filterStage() === 'verification'}>
            <button class="btn btn-success btn-sm" onClick={() => { setBatchAction('verify'); setShowBatchModal(true); }}>批量核验</button>
            <button class="btn btn-danger btn-sm" onClick={() => { setBatchAction('reject'); setShowBatchModal(true); }}>批量退回</button>
          </Show>
          <Show when={store.user()?.role === 'operations_manager' && store.filterStage() === 'archive'}>
            <button class="btn btn-success btn-sm" onClick={() => { setBatchAction('review'); setShowBatchModal(true); }}>批量归档</button>
            <button class="btn btn-danger btn-sm" onClick={() => { setBatchAction('reject'); setShowBatchModal(true); }}>批量退回</button>
          </Show>
        </div>
      </Show>

      <Show when={batchResult()}>
        <Show when={batchResult().failed && batchResult().failed.length > 0}>
          <div class="failure-list">
            <For each={batchResult().failed}>
              {(f) => (
                <div class="failure-item">
                  <span class="failure-id">{f.requisition_id}</span>：{f.reason}
                  <Show when={f.err_code}>
                    <span class="badge badge-error" style="margin-left:6px">{f.err_code}</span>
                  </Show>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>

      <div class="card">
        <div class="table-container">
          <Show
            when={requisitions().length > 0}
            fallback={
              <div class="empty-state">
                <p>📋</p>
                <p>当前阶段暂无整改单</p>
              </div>
            }
          >
            <table>
              <thead>
                <tr>
                  <th class="checkbox-cell">
                    <input
                      type="checkbox"
                      checked={selectedIds().length === requisitions().length && requisitions().length > 0}
                      onChange={toggleAll}
                    />
                  </th>
                  <th>编号</th>
                  <th>标题</th>
                  <th>门店</th>
                  <th>责任人</th>
                  <th>优先级</th>
                  <th>截止时间</th>
                  <th>到期状态</th>
                  <th>单据状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <For each={requisitions()}>
                  {(r) => {
                    const dueStatus = () => getDueStatus(r.deadline, r.status);
                    return (
                      <tr>
                        <td class="checkbox-cell">
                          <input
                            type="checkbox"
                            checked={selectedIds().includes(r.id)}
                            onChange={() => toggleSelect(r)}
                          />
                        </td>
                        <td style="font-family:monospace;font-size:12px">{r.id}</td>
                        <td>
                          <a
                            style="color:var(--primary);cursor:pointer"
                            onClick={() => {
                              store.setSelectedId(r.id);
                              store.setCurrentView('detail');
                            }}
                          >
                            {r.title}
                          </a>
                        </td>
                        <td>{r.store_name}</td>
                        <td>{r.responsible_person}</td>
                        <td><span class={`badge badge-${r.priority}`}>{props.priorityLabels[r.priority]}</span></td>
                        <td style="font-size:12px;white-space:nowrap">{r.deadline.replace('T', ' ').substring(0, 16)}</td>
                        <td><span class={`badge badge-${dueStatus()}`}>{dueStatusLabel[dueStatus()]}</span></td>
                        <td><span class={`badge badge-${r.status}`}>{props.statusLabels[r.status] || r.status}</span></td>
                        <td>
                          <button
                            class="btn btn-sm"
                            onClick={() => {
                              store.setSelectedId(r.id);
                              store.setCurrentView('detail');
                            }}
                          >
                            查看
                          </button>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </Show>
        </div>
      </div>

      <Show when={showBatchModal()}>
        <div class="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <h3>确认批量操作</h3>
            <p>将对 <strong>{selectedItems().length}</strong> 条整改单执行 <strong>{batchAction() === 'submit' ? '提交' : batchAction() === 'verify' ? '核验通过' : batchAction() === 'review' ? '复核归档' : '退回'}</strong> 操作，是否继续？</p>
            <div class="modal-actions">
              <button class="btn" onClick={() => setShowBatchModal(false)}>取消</button>
              <button class="btn btn-primary" onClick={() => { handleBatchAction(); setShowBatchModal(false); }}>确认</button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
