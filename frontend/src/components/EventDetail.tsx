import { For, type Component } from 'solid-js';
import { StatusBadge, LevelBadge, EventFlags } from './StatusBadge';
import { Timeline } from './Timeline';
import { hasRole, getRoleName } from '@/lib/auth';
import type { EventItem } from '@/lib/types';

interface EventDetailProps {
  event: EventItem;
  onAction: (action: string) => void;
  onUploadAttachment: (file: File) => void;
}

export const EventDetail: Component<EventDetailProps> = (props) => {
  const showAssignButton = () =>
    hasRole('质控医生') && props.event.status === '待分派';

  const showVisitButton = () =>
    hasRole('质控医生') && props.event.status === '已转办';

  const showReviewButton = () =>
    hasRole('医务部主任') && props.event.status === '已回访';

  const showReturnButton = () =>
    hasRole('医务部主任') && (props.event.status === '已转办' || props.event.status === '已回访');

  const showSupplementButton = () =>
    hasRole('科室秘书') && props.event.status === '已退回';

  const showUploadButton = () =>
    hasRole('科室秘书');

  const currentRole = () => {
    if (hasRole('科室秘书')) return '科室秘书' as const;
    if (hasRole('质控医生')) return '质控医生' as const;
    return '医务部主任' as const;
  };

  const handleFileChange = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files[0]) {
      props.onUploadAttachment(target.files[0]);
      target.value = '';
    }
  };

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
                补正
              </button>
            )}
            {showUploadButton() && (
              <label class="btn-secondary cursor-pointer">
                上传附件
                <input type="file" class="hidden" onInput={handleFileChange} />
              </label>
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
            {showReviewButton() && (
              <button onClick={() => props.onAction('review')} class="btn-success">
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

        {props.event.exceptions && props.event.exceptions.length > 0 && (
          <div class="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div class="text-sm font-medium text-yellow-800">异常信息</div>
            <For each={props.event.exceptions}>
              {(ex) => (
                <div class="text-sm text-yellow-700 mt-1">
                  {ex.exception_type}：{ex.reason}
                  {ex.detail && ` - ${ex.detail}`}
                </div>
              )}
            </For>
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
            <div class="font-medium">{props.event.event_type}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">事件等级</div>
            <div class="font-medium">{props.event.event_level}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">事件日期</div>
            <div class="font-medium">{props.event.event_date}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">创建人</div>
            <div class="font-medium">{props.event.created_by_name || '-'}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">当前处理人</div>
            <div class="font-medium">{props.event.current_handler_name || '-'}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">创建时间</div>
            <div class="font-medium">{props.event.created_at}</div>
          </div>
          <div>
            <div class="text-sm text-gray-500">更新时间</div>
            <div class="font-medium">{props.event.updated_at}</div>
          </div>
        </div>
      </div>

      {props.event.description && (
        <div class="card">
          <h3 class="text-lg font-semibold mb-2">事件描述</h3>
          <p class="text-gray-700 whitespace-pre-wrap">{props.event.description}</p>
        </div>
      )}

      {props.event.processing_records && (() => {
        const visitRecord = [...props.event.processing_records]
          .reverse()
          .find((r) => r.action === '回访');
        if (!visitRecord) return null;
        return (
          <div class="card border-l-4 border-l-primary-500">
            <h3 class="text-lg font-semibold mb-3">回访信息</h3>
            <div class="space-y-3">
              <div class="flex items-center gap-2 text-sm text-gray-500">
                <span>{visitRecord.operator_name || '-'}</span>
                <span>·</span>
                <span>{visitRecord.operator_role || '-'}</span>
                <span>·</span>
                <span>{visitRecord.created_at}</span>
              </div>
              {visitRecord.description && (
                <div>
                  <div class="text-sm text-gray-500 mb-1">回访描述</div>
                  <div class="text-sm text-gray-700 whitespace-pre-wrap">
                    {visitRecord.description}
                  </div>
                </div>
              )}
              {visitRecord.evidence && (
                <div>
                  <div class="text-sm text-gray-500 mb-1">回访证据</div>
                  <div class="text-sm text-primary-700 font-medium">
                    📎 {visitRecord.evidence}
                  </div>
                </div>
              )}
              {visitRecord.remark && (
                <div>
                  <div class="text-sm text-gray-500 mb-1">处理意见</div>
                  <div class="text-sm text-gray-700 p-2 bg-gray-50 rounded">
                    {visitRecord.remark}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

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
                      <div class="font-medium">{att.file_name}</div>
                      <div class="text-sm text-gray-500">
                        {att.upload_by_name || '-'} · {att.upload_at}
                        {att.file_size && ` · ${(att.file_size / 1024).toFixed(1)} KB`}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </For>
          </div>
        </div>
      )}

      <div class="card">
        <h3 class="text-lg font-semibold mb-3">处理时间线</h3>
        {props.event.processing_records && props.event.processing_records.length > 0 ? (
          <Timeline items={props.event.processing_records} />
        ) : (
          <p class="text-gray-500 text-center py-4">暂无处理记录</p>
        )}
      </div>

      {props.event.audit_notes && props.event.audit_notes.length > 0 && (
        <div class="card">
          <h3 class="text-lg font-semibold mb-3">审计备注</h3>
          <div class="space-y-2">
            <For each={props.event.audit_notes}>
              {(note) => (
                <div class="p-3 bg-gray-50 rounded">
                  <div class="flex items-center justify-between">
                    <span class="text-sm font-medium text-gray-700">{note.note_type}</span>
                    <span class="text-xs text-gray-500">{note.author_name || '-'} · {note.created_at}</span>
                  </div>
                  <div class="text-sm text-gray-600 mt-1">{note.content}</div>
                </div>
              )}
            </For>
          </div>
        </div>
      )}

      <div class="card">
        <h3 class="text-lg font-semibold mb-3">操作权限</h3>
        <div class="p-4 bg-gray-50 rounded text-sm text-gray-700">
          <div class="mb-2">
            <span class="font-medium">当前用户角色：</span>
            {getRoleName(currentRole())}
          </div>
          <div>
            <span class="font-medium">可操作权限：</span>
            {showSupplementButton() && <span class="mr-2">补正</span>}
            {showAssignButton() && <span class="mr-2">转办</span>}
            {showVisitButton() && <span class="mr-2">回访</span>}
            {showReviewButton() && <span class="mr-2">复核归档</span>}
            {showReturnButton() && <span>退回</span>}
            {!showSupplementButton() && !showAssignButton() && !showVisitButton() && !showReviewButton() && !showReturnButton() && (
              <span class="text-gray-500">当前状态下无可操作权限</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
