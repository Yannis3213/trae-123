import type { Component } from 'solid-js';
import { getStatusLabel, getStatusColor, getEventLevelLabel, getEventLevelColor } from '@/lib/api';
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
      {getEventLevelLabel(props.level)}
    </span>
  );
};

export const EventFlags: Component<{ event: EventItem }> = (props) => {
  return (
    <span class="inline-flex items-center gap-1">
      {props.event.missing_materials && (
        <span
          class="text-yellow-600 cursor-help"
          title={`缺材料：${props.event.conflict_reason || '缺少相关材料'}`}
        >
          ⚠️
        </span>
      )}
      {props.event.is_overdue && (
        <span
          class="text-red-600 cursor-help"
          title={`已逾期 ${props.event.overdue_days || 0} 天`}
        >
          ⏰
          {props.event.overdue_days && (
            <span class="text-xs text-red-600 ml-0.5">+{props.event.overdue_days}d</span>
          )}
        </span>
      )}
      {props.event.has_conflict && (
        <span
          class="text-orange-600 cursor-help"
          title={`冲突：${props.event.conflict_reason || '存在并发冲突，请刷新'}`}
        >
          🔄
        </span>
      )}
    </span>
  );
};
