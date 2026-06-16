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
  { key: '不良事件', label: '不良事件' },
  { key: '事件上报', label: '事件上报' },
  { key: '整改追踪', label: '整改追踪' },
];

const EventList: Component = () => {
  const [events, setEvents] = createSignal<EventItem[]>([]);
  const [selectedIds, setSelectedIds] = createSignal<number[]>([]);
  const [activeTab, setActiveTab] = createSignal<EventType | 'all'>('all');
  const [statusFilter, setStatusFilter] = createSignal<EventStatus | ''>('');
  const [departmentFilter, setDepartmentFilter] = createSignal('');
  const [keyword, setKeyword] = createSignal('');
  const [modalOpen, setModalOpen] = createSignal(false);
  const [modalAction, setModalAction] = createSignal('');
  const [loading, setLoading] = createSignal(false);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);

  createEffect(async () => {
    await loadEvents();
  });

  const loadEvents = async () => {
    setLoading(true);
    try {
      const params: any = { page: page(), page_size: 20 };
      if (statusFilter()) params.status = statusFilter();
      if (departmentFilter()) params.department = departmentFilter();
      if (keyword()) params.keyword = keyword();

      const response = await api.getEvents(params);
      let items = response.items || [];

      if (activeTab() !== 'all') {
        items = items.filter((e) => e.event_type === activeTab());
      }

      setEvents(items);
      setTotal(response.total);
    } catch {
      setEvents([]);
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

  const handleSelectOne = (id: number, checked: boolean) => {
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
      const action = modalAction();
      if (action === 'batch_assign') {
        if (!data.handler_id) {
          alert('请选择处理人');
          return;
        }
        await api.batchAssign(selectedIds(), data.handler_id, data.remark);
      } else if (action === 'batch_review') {
        await api.batchReview(selectedIds(), data.remark);
      }
      alert('批量操作成功');
      setSelectedIds([]);
      await loadEvents();
    } catch (e: any) {
      alert(e.message || '操作失败，请重试');
    }
  };

  const resetFilters = () => {
    setStatusFilter('');
    setDepartmentFilter('');
    setKeyword('');
    setPage(1);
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
                <option value="待分派">待分派</option>
                <option value="已转办">已转办</option>
                <option value="已回访">已回访</option>
                <option value="已退回">已退回</option>
                <option value="已归档">已归档</option>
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
              <label class="label">关键词</label>
              <input
                type="text"
                value={keyword()}
                onInput={(e) => setKeyword(e.target.value)}
                class="input"
                placeholder="患者姓名/事件单号"
              />
            </div>
            <div class="flex items-end gap-2">
              <button onClick={loadEvents} class="btn-secondary">
                🔍 查询
              </button>
              <button onClick={resetFilters} class="btn-secondary">
                重置
              </button>
            </div>
          </div>

          <div class="flex justify-between items-center mb-4">
            <div class="text-sm text-gray-500">
              共 {total()} 条记录
            </div>
            <div class="flex gap-2">
              {selectedIds().length > 0 && (
                <span class="text-sm text-gray-500 self-center">
                  已选择 {selectedIds().length} 条
                </span>
              )}
              {hasRole('质控医生') && (
                <button
                  onClick={() => openBatchModal('batch_assign')}
                  disabled={selectedIds().length === 0}
                  class="btn-primary disabled:opacity-50"
                >
                  批量转办
                </button>
              )}
              {hasRole('医务部主任') && (
                <button
                  onClick={() => openBatchModal('batch_review')}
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
