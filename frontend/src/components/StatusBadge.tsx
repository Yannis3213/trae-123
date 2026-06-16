import type { Component } from 'solid-js';
import { getStatusLabel, getStatusColor, getEventLevelColor } from '@/lib/api';
import type { EventItem } from '@/lib/types';

export const StatusBadge: Component<{ status: EventItem['status'] }> = (props) => {
  return (
    <span class={`px-2 py-1 text-xs font-medium rounded-full ${getStatusColor(props.status)}`}>
      {getStatusLabel(props.status)}
    </span>
  );
};

export const LevelBadge: Component<{ level: EventItem['event_level'] }> = (props) => {
  return (
    <span class={`px-2 py-1 text-xs font-medium rounded-full ${getEventLevelColor(props.level)}`}>
      {props.level}
    </span>
  );
};

export const EventFlags: Component<{ event: EventItem }> = (props) => {
  return (
    <span class="inline-flex items-center gap-1">
      {props.event.is_missing_material === 1 && (
        <span
          class="text-yellow-600 cursor-help"
          title="缺少材料：需补正相关记录"
        >
          ⚠️
        </span>
      )}
      {props.event.is_overdue === 1 && (
        <span
          class="text-red-600 cursor-help"
          title="已逾期：超过处理时限"
        >
          ⏰
        </span>
      )}
      {props.event.conflict_flag === 1 && (
        <span
          class="text-orange-600 cursor-help"
          title="导入冲突：事件单号重复，请查看详情"
        >
          🔄
        </span>
      )}
    </span>
  );
};
