import type { Component, Accessor } from 'solid-js';
import { For } from 'solid-js';
import { A } from '@solidjs/router';
import { StatusBadge, LevelBadge, EventFlags } from './StatusBadge';
import { getEventTypeLabel } from '@/lib/api';
import type { EventItem } from '@/lib/types';

interface EventTableProps {
  events: Accessor<EventItem[]>;
  selectedIds: Accessor<string[]>;
  onSelectAll: (checked: boolean) => void;
  onSelectOne: (id: string, checked: boolean) => void;
}

export const EventTable: Component<EventTableProps> = (props) => {
  const allSelected = () => {
    const events = props.events();
    return events.length > 0 && events.every((e) => props.selectedIds().includes(e.id));
  };

  return (
    <div class="overflow-x-auto">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left">
              <input
                type="checkbox"
                checked={allSelected()}
                onInput={(e) => props.onSelectAll(e.target.checked)}
                class="w-4 h-4 text-primary-600 border-gray-300 rounded"
              />
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              事件单号
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              患者
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              科室
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              类型
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              等级
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              状态
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              标记
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              创建时间
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              操作
            </th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          {props.events().length === 0 ? (
            <tr>
              <td colspan="10" class="px-4 py-12 text-center text-gray-500">
                暂无数据
              </td>
            </tr>
          ) : (
            <For each={props.events()}>
              {(event) => (
                <tr class="hover:bg-gray-50">
                  <td class="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={props.selectedIds().includes(event.id)}
                      onInput={(e) => props.onSelectOne(event.id, e.target.checked)}
                      class="w-4 h-4 text-primary-600 border-gray-300 rounded"
                    />
                  </td>
                  <td class="px-4 py-3">
                    <div class="text-sm font-medium text-gray-900">{event.event_no}</div>
                  </td>
                  <td class="px-4 py-3">
                    <div class="text-sm text-gray-900">{event.patient_name}</div>
                    <div class="text-xs text-gray-500">{event.patient_id}</div>
                  </td>
                  <td class="px-4 py-3 text-sm text-gray-900">{event.department}</td>
                  <td class="px-4 py-3 text-sm text-gray-900">{getEventTypeLabel(event.event_type)}</td>
                  <td class="px-4 py-3">
                    <LevelBadge level={event.event_level} />
                  </td>
                  <td class="px-4 py-3">
                    <StatusBadge status={event.status} />
                  </td>
                  <td class="px-4 py-3">
                    <EventFlags event={event} />
                  </td>
                  <td class="px-4 py-3 text-sm text-gray-500">{event.created_at}</td>
                  <td class="px-4 py-3 text-sm">
                    <A href={`/events/${event.id}`} class="text-primary-600 hover:text-primary-900">
                      查看详情
                    </A>
                  </td>
                </tr>
              )}
            </For>
          )}
        </tbody>
      </table>
    </div>
  );
};
