import { createSignal, Show, For, onMount } from 'solid-js';
import { useApp } from './store';
import { api } from './api';
import LoginPage from './LoginPage';
import RequisitionList from './RequisitionList';
import RequisitionDetail from './RequisitionDetail';
import CreateRequisition from './CreateRequisition';

export default function App() {
  const store = useApp();
  const [toasts, setToasts] = createSignal([]);
  const [showCreate, setShowCreate] = createSignal(false);

  const addToast = (msg, type = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  };

  const showToast = (msg, type) => addToast(msg, type);

  const stageLabels = {
    registration: '巡检整改单登记',
    verification: '过程核验',
    archive: '复核归档',
  };

  const stageIcons = {
    registration: '📋',
    verification: '🔍',
    archive: '📁',
  };

  const roleLabels = {
    store_manager: '门店店长',
    qc_specialist: '品控专员',
    operations_manager: '营运经理',
  };

  const statusLabels = {
    draft: '待提交',
    submitted: '已提交',
    verified: '已核验',
    archived: '已归档',
    rejected: '已退回',
    resubmitted: '重新提交',
  };

  const priorityLabels = {
    critical: '紧急',
    high: '高',
    medium: '中',
    low: '低',
  };

  const handleLogout = () => {
    store.setUser(null);
    store.setCurrentView('list');
    store.setSelectedId(null);
  };

  const handleNavClick = (stage) => {
    store.setFilterStage(stage);
    store.setCurrentView('list');
    store.setSelectedId(null);
  };

  return (
    <Show
      when={store.user()}
      fallback={<LoginPage showToast={showToast} />}
    >
      <div class="app-layout">
        <aside class="sidebar">
          <div class="sidebar-logo">
            <h1>餐饮连锁总部</h1>
            <small>月底集中处理巡检整改单系统</small>
          </div>
          <div class="role-switcher">
            <button
              class={`role-btn ${store.user()?.role === 'store_manager' ? 'active' : ''}`}
              onClick={() => store.setUser({ ...store.user(), role: 'store_manager', display_name: store.user()?.role === 'store_manager' ? store.user().display_name : '张店长', store_name: store.user()?.role === 'store_manager' ? store.user().store_name : '朝阳旗舰店' })}
            >
              门店店长
            </button>
            <button
              class={`role-btn ${store.user()?.role === 'qc_specialist' ? 'active' : ''}`}
              onClick={() => store.setUser({ ...store.user(), role: 'qc_specialist', display_name: '王品控', store_name: null })}
            >
              品控专员
            </button>
            <button
              class={`role-btn ${store.user()?.role === 'operations_manager' ? 'active' : ''}`}
              onClick={() => store.setUser({ ...store.user(), role: 'operations_manager', display_name: '赵营运经理', store_name: null })}
            >
              营运经理
            </button>
          </div>
          <nav class="sidebar-nav">
            <For each={['registration', 'verification', 'archive']}>
              {(stage) => (
                <div
                  class={`sidebar-nav-item ${store.filterStage() === stage ? 'active' : ''}`}
                  onClick={() => handleNavClick(stage)}
                >
                  <span class="sidebar-nav-icon">{stageIcons[stage]}</span>
                  {stageLabels[stage]}
                </div>
              )}
            </For>
          </nav>
          <div class="sidebar-user">
            <div class="sidebar-user-name">{store.user()?.display_name}</div>
            <div class="sidebar-user-role">{roleLabels[store.user()?.role]}</div>
            <button class="btn btn-sm" style="margin-top:8px;width:100%" onClick={handleLogout}>
              退出登录
            </button>
          </div>
        </aside>

        <main class="main-content">
          <Show when={store.currentView() === 'list'}>
            <RequisitionList
              showToast={showToast}
              onCreateClick={() => setShowCreate(true)}
              stageLabels={stageLabels}
              statusLabels={statusLabels}
              priorityLabels={priorityLabels}
            />
          </Show>
          <Show when={store.currentView() === 'detail' && store.selectedId()}>
            <RequisitionDetail
              showToast={showToast}
              statusLabels={statusLabels}
              priorityLabels={priorityLabels}
              stageLabels={stageLabels}
              roleLabels={roleLabels}
            />
          </Show>
          <Show when={showCreate()}>
            <CreateRequisition
              showToast={showToast}
              onClose={() => setShowCreate(false)}
            />
          </Show>
        </main>

        <div class="toast-container">
          <For each={toasts()}>
            {(t) => (
              <div class={`toast toast-${t.type}`}>{t.msg}</div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}
