import { createSignal, createEffect, type Component, For } from 'solid-js';
import { A } from '@solidjs/router';
import { api, getStatusLabel, getStatusColor } from '@/lib/api';
import { getCurrentUser, getRoleName } from '@/lib/auth';
import type { QueueItem } from '@/lib/types';

export const QueueView: Component = () => {
  const [queues, setQueues] = createSignal<QueueItem[]>([]);
  const [expandedQueue, setExpandedQueue] = createSignal<string | null>(null);

  createEffect(async () => {
    const user = getCurrentUser();
    if (!user) return;

    const response = await api.getEvents();
    const events = response.data?.items || [];

    let queueData: QueueItem[] = [];

    if (user.role === 'dept_secretary') {
      const pending = events.filter((e) => e.department === user.department && (e.status === 'pending_assign' || e.status === 'returned'));
      const missing = events.filter((e) => e.department === user.department && e.missing_materials);
      queueData = [
        {
          id: 'my_pending',
          name: '我的待补正',
          count: pending.length,
          items: pending,
        },
        {
          id: 'missing_materials',
          name: '缺材料队列',
          count: missing.length,
          items: missing,
        },
      ];
    } else if (user.role === 'quality_doctor') {
      const pending = events.filter((e) => e.status === 'pending_assign');
      const assigned = events.filter((e) => e.status === 'assigned');
      queueData = [
        {
          id: 'my_pending',
          name: '我的待处理',
          count: assigned.length,
          items: assigned,
        },
        {
          id: 'to_assign',
          name: '待分派',
          count: pending.length,
          items: pending,
        },
      ];
    } else if (user.role === 'director') {
      const toReview = events.filter((e) => e.status === 'visited');
      const returned = events.filter((e) => e.status === 'returned');
      queueData = [
        {
          id: 'to_review',
          name: '待复核',
          count: toReview.length,
          items: toReview,
        },
        {
          id: 'returned',
          name: '已退回',
          count: returned.length,
          items: returned,
        },
      ];
    }

    setQueues(queueData);
  });

  return (
    <div class="space-y-3">
      <div class="px-4 py-2 text-xs font-medium text-gray-500 uppercase">
        队列视图 - {getRoleName(getCurrentUser()?.role || 'dept_secretary')}
      </div>
      <For each={queues()}>
        {(queue) => (
          <div class="border rounded-lg overflow-hidden">
            <button
              onClick={() =>
                setExpandedQueue(expandedQueue() === queue.id ? null : queue.id)
              }
              class="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
            >
              <div class="flex items-center gap-2">
                <span class="text-lg">{expandedQueue() === queue.id ? '▼' : '▶'}</span>
                <span class="font-medium">{queue.name}</span>
                <span class="px-2 py-0.5 bg-primary-100 text-primary-700 text-xs font-medium rounded-full">
                  {queue.count}
                </span>
              </div>
            </button>
            {expandedQueue() === queue.id && queue.items.length > 0 && (
              <div class="border-t">
                <For each={queue.items}>
                  {(event) => (
                    <A
                      href={`/events/${event.id}`}
                      class="block px-4 py-2 hover:bg-gray-50 border-b last:border-b-0"
                    >
                      <div class="flex items-center justify-between">
                        <div>
                          <div class="text-sm font-medium">{event.event_no}</div>
                          <div class="text-xs text-gray-500">{event.patient_name}</div>
                        </div>
                        <span
                          class={`px-2 py-0.5 text-xs font-medium rounded-full ${getStatusColor(event.status)}`}
                        >
                          {getStatusLabel(event.status)}
                        </span>
                      </div>
                    </A>
                  )}
                </For>
              </div>
            )}
            {expandedQueue() === queue.id && queue.items.length === 0 && (
              <div class="border-t px-4 py-6 text-center text-sm text-gray-500">
                暂无数据
              </div>
            )}
          </div>
        )}
      </For>
    </div>
  );
};
