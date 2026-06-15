import { createSignal, createEffect, For, type Component } from 'solid-js';
import { A } from '@solidjs/router';
import { Layout } from '@/components/Layout';
import { EventTable } from '@/components/EventTable';
import { ActionModal } from '@/components/ActionModal';
import { api } from '@/lib/api';
import { hasRole } from '@/lib/auth';
import type { EventItem, EventType, EventStatus, ActionData } from '@/lib/types';

const tabs: { key: EventType | 'all'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'adverse', label: '不良事件' },
  { key: 'report', label: '事件上报' },
  { key: 'rectification', label: '整改追踪' },
];

const EventList: Component = () => {
  const [events, setEvents] = createSignal<EventItem[]>([]);
  const [selectedIds, setSelectedIds] = createSignal<string[]>([]);
  const [activeTab, setActiveTab] = createSignal<EventType | 'all'>('all');
  const [statusFilter, setStatusFilter] = createSignal<EventStatus | ''>('');
  const [departmentFilter, setDepartmentFilter] = createSignal('');
  const [startDate, setStartDate] = createSignal('');
  const [endDate, setEndDate] = createSignal('');
  const [modalOpen, setModalOpen] = createSignal(false);
  const [modalAction, setModalAction] = createSignal('');
  const [loading, setLoading] = createSignal(false);

  createEffect(async () => {
    await loadEvents();
  });

  const loadEvents = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (activeTab() !== 'all') params.event_type = activeTab();
      if (statusFilter()) params.status = statusFilter();
      if (departmentFilter()) params.department = departmentFilter();
      if (startDate()) params.start_date = startDate();
      if (endDate()) params.end_date = endDate();

      const response = await api.getEvents(params);
      if (response.code === 200 && response.data) {
        setEvents(response.data.items);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(events().map((e) => e.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds(), id]);
    } else {
      setSelectedIds(selectedIds().filter((i) => i !== id));
    }
  };

  const openBatchModal = (action: string) => {
    if (selectedIds().length === 0) {
      alert('请先选择要操作的事件单');
      return;
    }
    setModalAction(action);
    setModalOpen(true);
  };

  const handleBatchAction = async (data: ActionData) => {
    try {
      const action = modalAction().replace('batch_', '');
      const response = await api.batchAction(selectedIds(), action, data);
      if (response.code === 200) {
        alert('批量操作成功');
        setSelectedIds([]);
        await loadEvents();
      } else {
        alert(response.message || '操作失败');
      }
    } catch {
      alert('操作失败，请重试');
    }
  };

  const resetFilters = () => {
    setStatusFilter('');
    setDepartmentFilter('');
    setStartDate('');
    setEndDate('');
  };

  return (
    <Layout>
      <div class="space-y-6">
        <div class="flex items-center justify-between">
          <h1 class="text-2xl font-bold text-gray-900">事件单管理</h1>
          <div class="flex gap-3">
            <A href="/events/new" class="btn-primary">
              + 新建事件单
            </A>
          </div>
        </div>

        <div class="card">
          <div class="flex border-b mb-4">
            <For each={tabs}>
              {(tab) => (
                <button
                  onClick={() => setActiveTab(tab.key)}
                  class={`px-6 py-3 font-medium border-b-2 transition-colors ${
                    activeTab() === tab.key
                      ? 'border-primary-500 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              )}
            </For>
          </div>

          <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div>
              <label class="label">状态</label>
              <select
                value={statusFilter()}
                onInput={(e) => setStatusFilter(e.target.value as EventStatus | '')}
                class="input"
              >
                <option value="">全部状态</option>
                <option value="pending_assign">待分派</option>
                <option value="assigned">已转办</option>
                <option value="visited">已回访</option>
                <option value="returned">已退回</option>
                <option value="archived">已归档</option>
              </select>
            </div>
            <div>
              <label class="label">科室</label>
              <select
                value={departmentFilter()}
                onInput={(e) => setDepartmentFilter(e.target.value)}
                class="input"
              >
                <option value="">全部科室</option>
                <For each={api.getDepartments()}>
                  {(dept) => <option value={dept}>{dept}</option>}
                </For>
              </select>
            </div>
            <div>
              <label class="label">开始日期</label>
              <input
                type="date"
                value={startDate()}
                onInput={(e) => setStartDate(e.target.value)}
                class="input"
              />
            </div>
            <div>
              <label class="label">结束日期</label>
              <input
                type="date"
                value={endDate()}
                onInput={(e) => setEndDate(e.target.value)}
                class="input"
              />
            </div>
          </div>

          <div class="flex justify-between items-center mb-4">
            <div class="flex gap-2">
              <button onClick={loadEvents} class="btn-secondary">
                🔍 查询
              </button>
              <button onClick={resetFilters} class="btn-secondary">
                重置
              </button>
            </div>

            <div class="flex gap-2">
              {selectedIds().length > 0 && (
                <span class="text-sm text-gray-500 self-center">
                  已选择 {selectedIds().length} 条
                </span>
              )}
              {hasRole('quality_doctor') && (
                <button
                  onClick={() => openBatchModal('batch_assign')}
                  disabled={selectedIds().length === 0}
                  class="btn-primary disabled:opacity-50"
                >
                  批量转办
                </button>
              )}
              {hasRole('director') && (
                <button
                  onClick={() => openBatchModal('batch_archive')}
                  disabled={selectedIds().length === 0}
                  class="btn-success disabled:opacity-50"
                >
                  批量复核
                </button>
              )}
            </div>
          </div>

          {loading() ? (
            <div class="text-center py-12">
              <div class="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full mx-auto mb-4" />
              <div class="text-gray-600">加载中...</div>
            </div>
          ) : (
            <EventTable
              events={events}
              selectedIds={selectedIds}
              onSelectAll={handleSelectAll}
              onSelectOne={handleSelectOne}
            />
          )}
        </div>
      </div>

      <ActionModal
        open={modalOpen()}
        action={modalAction()}
        onClose={() => setModalOpen(false)}
        onConfirm={handleBatchAction}
      />
    </Layout>
  );
};

export default EventList;
