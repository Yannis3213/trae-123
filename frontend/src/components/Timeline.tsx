import { For, type Component } from 'solid-js';
import type { ProcessingRecord } from '@/lib/types';

export const Timeline: Component<{ items: ProcessingRecord[] }> = (props) => {
  return (
    <div class="relative">
      <For each={props.items}>
        {(item, index) => (
          <div class="flex gap-4 pb-6 last:pb-0">
            <div class="flex flex-col items-center">
              <div class={`w-3 h-3 rounded-full ${
                index() === props.items.length - 1 ? 'bg-primary-500' : 'bg-gray-300'
              }`} />
              {index() < props.items.length - 1 && (
                <div class="w-0.5 flex-1 bg-gray-200 mt-1" />
              )}
            </div>
            <div class="flex-1 pb-1">
              <div class="flex items-center gap-2">
                <span class="font-medium text-gray-900">{item.action}</span>
                <span class="text-sm text-gray-500">{item.created_at}</span>
              </div>
              <div class="text-sm text-gray-600 mt-0.5">
                {item.operator_name || ''}
                {item.operator_role && (
                  <>
                    <span class="text-gray-400 mx-1">·</span>
                    {item.operator_role}
                  </>
                )}
              </div>
              {item.status_before && item.status_after && (
                <div class="text-xs text-gray-400 mt-0.5">
                  {item.status_before} → {item.status_after}
                </div>
              )}
              {item.description && (
                <div class="mt-2 p-2 bg-gray-50 rounded text-sm text-gray-700">
                  <span class="text-gray-500 text-xs">描述：</span>
                  {item.description}
                </div>
              )}
              {item.remark && (
                <div class="mt-2 p-2 bg-gray-50 rounded text-sm text-gray-700">
                  {item.remark}
                </div>
              )}
              {item.evidence && (
                <div class="mt-1 text-xs text-primary-600">
                  📎 证据：{item.evidence}
                </div>
              )}
            </div>
          </div>
        )}
      </For>
    </div>
  );
};
