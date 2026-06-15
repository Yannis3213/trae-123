import { For, type Component } from 'solid-js';
import { StatusBadge, LevelBadge, EventFlags } from './StatusBadge';
import { Timeline } from './Timeline';
import { getEventTypeLabel } from '@/lib/api';
import { hasRole, getRoleName } from '@/lib/auth';
import type { EventItem } from '@/lib/types';

interface EventDetailProps {
  event: EventItem;
  onAction: (action: string) => void;
}

export const EventDetail: Component<EventDetailProps> = (props) => {
  const showAssignButton = () =>
    hasRole('quality_doctor') && props.event.status === 'pending_assign';

  const showVisitButton = () =>
    hasRole('quality_doctor') && props.event.status === 'assigned';

  const showArchiveButton = () =>
    hasRole('director') && props.event.status === 'visited';

  const showReturnButton = () =>
    hasRole('director') && props.event.status !== 'archived';

  const showSupplementButton = () =>
    hasRole('dept_secretary') &&
    (props.event.status === 'pending_assign' || props.event.status === 'returned');

  return (
    <div class="space-y-6">
      <div class="card">
        <div class="flex items-start justify-between mb-4">
          <div>
            <div class="flex items-center gap-3">
              <h2 class="text-xl font-bold text-gray-900">{props.event.event_no}</h2>
              <StatusBadge status={props.event.status} />
              <LevelBadge level={props.event.event_level} />
              <EventFlags event={props.event} />
            </div>
            <p class="text-gray-600 mt-1">{props.event.description}</p>
          </div>
          <div class="flex gap-2">
            {showSupplementButton() && (
              <button onClick={() => props.onAction('supplement')} class="btn-secondary">
                补正材料
              </button>
            )}
            {showAssignButton() && (
              <button onClick={() => props.onAction('assign')} class="btn-primary">
                转办
              </button>
            )}
            {showVisitButton() && (
              <button onClick={() => props.onAction('visit')} class="btn-primary">
                回访
              </button>
            )}
            {showArchiveButton() && (
              <button onClick={() => props.onAction('archive')} class="btn-success">
                复核归档
              </button>
            )}
            {showReturnButton() && (
              <button onClick={() => props.onAction('return')} class="btn-danger">
                退回
              </button>
            )}
          </div>
        </div>

        {props.event.return_reason && (
          <div class="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
            <div class="text-sm font-medium text-red-800">退回原因</div>
            <div class="text-sm text-red-700 mt-1">{props.event.return_reason}</div>
          </div>
        )}

        {props.event.missing_materials && (
          <div class="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div class="text-sm font-medium text-yellow-800">异常原因</div>
            <div class="text-sm text-yellow-700 mt-1">
              {props.event.conflict_reason || '缺少相关材料'}
            </div>
          </div>
        )}

        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <div class="text-sm text-gray-500">患者姓名</div>
            <div class="font-medium">{props.event.patient_name}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">患者ID</div>
            <div class="font-medium">{props.event.patient_id}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">所属科室</div>
            <div class="font-medium">{props.event.department}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">事件类型</div>
            <div class="font-medium">{getEventTypeLabel(props.event.event_type)}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">创建人</div>
            <div class="font-medium">{props.event.created_by}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">创建时间</div>
            <div class="font-medium">{props.event.created_at}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">更新时间</div>
            <div class="font-medium">{props.event.updated_at}</div>
          </div>
          {props.event.assigned_to && (
            <div>
              <div class="text-sm text-gray-500">当前处理人</div>
              <div class="font-medium">{props.event.assigned_to}</div>
            </div>
          )}
          {props.event.is_overdue && (
            <div>
              <div class="text-sm text-gray-500">逾期天数</div>
              <div class="font-medium text-red-600">{props.event.overdue_days} 天</div>
            </div>
          )}
        </div>
      </div>

      {props.event.attachments && props.event.attachments.length > 0 && (
        <div class="card">
          <h3 class="text-lg font-semibold mb-3">附件列表</h3>
          <div class="space-y-2">
            <For each={props.event.attachments}>
              {(att) => (
                <div class="flex items-center justify-between p-3 bg-gray-50 rounded">
                  <div class="flex items-center gap-3">
                    <span class="text-xl">📄</span>
                    <div>
                      <div class="font-medium">{att.name}</div>
                      <div class="text-sm text-gray-500">
                        {att.uploaded_by} · {att.uploaded_at}
                      </div>
                    </div>
                  </div>
                  <a href={att.url} class="text-primary-600 hover:text-primary-900">
                    下载
                  </a>
                </div>
              )}
            </For>
          </div>
        </div>
      )}

      <div class="card">
        <h3 class="text-lg font-semibold mb-3">处理时间线</h3>
        {props.event.timeline && props.event.timeline.length > 0 ? (
          <Timeline items={props.event.timeline} />
        ) : (
          <p class="text-gray-500 text-center py-4">暂无处理记录</p>
        )}
      </div>

      <div class="card">
        <h3 class="text-lg font-semibold mb-3">审计备注</h3>
        <div class="p-4 bg-gray-50 rounded text-sm text-gray-700">
          <div class="mb-2">
            <span class="font-medium">当前用户角色：</span>
            {getRoleName(hasRole('dept_secretary') ? 'dept_secretary' : hasRole('quality_doctor') ? 'quality_doctor' : 'director')}
          </div>
          <div>
            <span class="font-medium">可操作权限：</span>
            {showSupplementButton() && <span class="mr-2">补正材料</span>}
            {showAssignButton() && <span class="mr-2">转办</span>}
            {showVisitButton() && <span class="mr-2">回访</span>}
            {showArchiveButton() && <span class="mr-2">复核归档</span>}
            {showReturnButton() && <span>退回</span>}
            {!showSupplementButton() && !showAssignButton() && !showVisitButton() && !showArchiveButton() && !showReturnButton() && (
              <span class="text-gray-500">当前状态下无可操作权限</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
