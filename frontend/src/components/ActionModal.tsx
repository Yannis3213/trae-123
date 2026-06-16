import { createSignal, createEffect, For, type Component } from 'solid-js';
import { api } from '@/lib/api';
import type { ActionModalProps, ActionData, User } from '@/lib/types';

const actionTitles: Record<string, string> = {
  assign: '转办事件单',
  visit: '回访事件单',
  review: '复核归档',
  return: '退回事件单',
  supplement: '补正',
  batch_assign: '批量转办',
  batch_review: '批量复核归档',
};

export const ActionModal: Component<ActionModalProps> = (props) => {
  const [remark, setRemark] = createSignal('');
  const [evidence, setEvidence] = createSignal('');
  const [reason, setReason] = createSignal('');
  const [handlerId, setHandlerId] = createSignal<number | ''>('');
  const [description, setDescription] = createSignal('');
  const [errors, setErrors] = createSignal<Record<string, string>>({});
  const [users, setUsers] = createSignal<User[]>([]);

  const isReturnAction = () => props.action === 'return';
  const isAssignAction = () => props.action === 'assign' || props.action === 'batch_assign';
  const isVisitAction = () => props.action === 'visit';
  const isSupplementAction = () => props.action === 'supplement';

  createEffect(async () => {
    if (isAssignAction() && props.open) {
      try {
        const allUsers = await api.getUsers();
        const doctors = allUsers.filter((u) => u.role === '质控医生');
        setUsers(doctors);
      } catch {}
    }
  });

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (isReturnAction() && !reason().trim()) {
      newErrors.reason = '请填写退回原因';
    }
    if (isAssignAction() && !handlerId()) {
      newErrors.handler_id = '请选择处理人';
    }
    if (isSupplementAction() && !remark().trim()) {
      newErrors.remark = '请填写补充说明';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    const data: ActionData = {
      remark: remark() || undefined,
      evidence: evidence() || undefined,
      reason: reason() || undefined,
      handler_id: handlerId() ? Number(handlerId()) : undefined,
    };
    if (isSupplementAction() || isVisitAction()) {
      data.description = description() || undefined;
    }
    props.onConfirm(data);
    handleClose();
  };

  const handleClose = () => {
    setRemark('');
    setEvidence('');
    setReason('');
    setHandlerId('');
    setDescription('');
    setErrors({});
    props.onClose();
  };

  if (!props.open) return null;

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div class="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
        <div class="flex items-center justify-between px-6 py-4 border-b">
          <h3 class="text-lg font-semibold text-gray-900">
            {actionTitles[props.action] || '操作确认'}
          </h3>
          <button
            onClick={handleClose}
            class="text-gray-400 hover:text-gray-600 text-xl"
          >
            ×
          </button>
        </div>
        <div class="p-6 space-y-4">
          {props.event && (
            <div class="p-3 bg-gray-50 rounded text-sm">
              <div class="font-medium">{props.event.event_no}</div>
              <div class="text-gray-600 mt-1">{props.event.description}</div>
            </div>
          )}

          {isAssignAction() && (
            <div>
              <label class="label">
                处理人 <span class="text-red-500">*</span>
              </label>
              <select
                value={handlerId()}
                onInput={(e) => setHandlerId(Number(e.target.value) || '')}
                class={`input ${errors().handler_id ? 'border-red-500' : ''}`}
              >
                <option value="">请选择处理人</option>
                <For each={users()}>
                  {(user) => (
                    <option value={user.id}>
                      {user.name} ({user.department || user.role})
                    </option>
                  )}
                </For>
              </select>
              {errors().handler_id && (
                <p class="text-red-500 text-xs mt-1">{errors().handler_id}</p>
              )}
            </div>
          )}

          {isSupplementAction() && (
            <div class="space-y-3">
              <div>
                <label class="label">
                  补充说明 <span class="text-red-500">*</span>
                </label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark(e.target.value)}
                  class={`input resize-none ${errors().remark ? 'border-red-500' : ''}`}
                  rows={3}
                  placeholder="请输入补充说明..."
                />
                {errors().remark && (
                  <p class="text-red-500 text-xs mt-1">{errors().remark}</p>
                )}
              </div>
              <div>
                <label class="label">补充描述</label>
                <textarea
                  value={description()}
                  onInput={(e) => setDescription(e.target.value)}
                  class="input resize-none"
                  rows={3}
                  placeholder="补充事件描述（可选）..."
                />
              </div>
            </div>
          )}

          {!isSupplementAction() && (
            <div>
              <label class="label">处理意见</label>
              <textarea
                value={remark()}
                onInput={(e) => setRemark(e.target.value)}
                class="input resize-none"
                rows={3}
                placeholder="请输入处理意见..."
              />
            </div>
          )}

          {isReturnAction() && (
            <div>
              <label class="label">
                退回原因 <span class="text-red-500">*</span>
              </label>
              <textarea
                value={reason()}
                onInput={(e) => setReason(e.target.value)}
                class={`input resize-none ${errors().reason ? 'border-red-500' : ''}`}
                rows={3}
                placeholder="请输入退回原因..."
              />
              {errors().reason && (
                <p class="text-red-500 text-xs mt-1">{errors().reason}</p>
              )}
            </div>
          )}

          {isVisitAction() && (
            <>
              <div>
                <label class="label">回访描述</label>
                <textarea
                  value={description()}
                  onInput={(e) => setDescription(e.target.value)}
                  class="input resize-none"
                  rows={3}
                  placeholder="请输入回访情况描述..."
                />
              </div>
              <div>
                <label class="label">回访证据</label>
                <input
                  type="text"
                  value={evidence()}
                  onInput={(e) => setEvidence(e.target.value)}
                  class="input"
                  placeholder="回访证据说明..."
                />
              </div>
            </>
          )}
        </div>
        <div class="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button onClick={handleClose} class="btn-secondary">
            取消
          </button>
          <button onClick={handleSubmit} class="btn-primary">
            确认
          </button>
        </div>
      </div>
    </div>
  );
};
