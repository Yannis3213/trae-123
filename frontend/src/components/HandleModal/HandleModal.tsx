import { component$, useStore, $ } from '@builder.io/qwik';
import { bookingApi, type BookingDetail, parseActionError } from '~/api';

interface Props {
  booking: BookingDetail;
  action: string;
  onClose$: () => void;
  onSuccess$: () => void;
}

interface FormState {
  opinion: string;
  remark: string;
  evidence: string;
  submitting: boolean;
  error: string;
}

const ACTION_CONFIG: Record<string, { title: string; btnClass: string; btnText: string }> = {
  sync: {
    title: '同步订舱申请',
    btnClass: 'btn-success',
    btnText: '确认同步',
  },
  reject: {
    title: '驳回收口',
    btnClass: 'btn-danger',
    btnText: '确认驳回',
  },
  process: {
    title: '办理订舱',
    btnClass: 'btn-primary',
    btnText: '确认办理',
  },
};

export default component$<Props>(({ booking, action, onClose$, onSuccess$ }) => {
  const config = ACTION_CONFIG[action] || ACTION_CONFIG.process;

  const state = useStore<FormState>({
    opinion: '',
    remark: '',
    evidence: '',
    submitting: false,
    error: '',
  });

  const handleSubmit = $(async () => {
    state.submitting = true;
    state.error = '';

    try {
      await bookingApi.handle(booking.id, booking.version, {
        action,
        opinion: state.opinion,
        remark: state.remark,
        evidence: state.evidence,
      });

      onSuccess$();
    } catch (err: any) {
      state.error = parseActionError(err.message || '操作失败');
    } finally {
      state.submitting = false;
    }
  });

  return (
    <div class="modal-mask" onClick$={onClose$}>
      <div class="modal" onClick$={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
        <div class="modal-header">
          <div class="modal-title">{config.title} - {booking.booking_no}</div>
          <button class="modal-close" onClick$={onClose$}>×</button>
        </div>
        <div class="modal-body">
          {state.error && <div class="alert alert-error">{state.error}</div>}

          {action === 'reject' && (
            <div class="alert alert-warning">
              驳回收口后，该订舱申请将标记为已驳回状态，无法继续流转。
            </div>
          )}

          {action === 'sync' && (
            <div class="alert alert-info">
              同步后，订舱申请将标记为已同步状态，表示已同步到外部系统。
            </div>
          )}

          <div class="form-item">
            <label class="form-label">处理意见</label>
            <textarea
              class="form-textarea"
              value={state.opinion}
              onInput$={(e: any) => (state.opinion = e.target.value)}
              placeholder="请输入处理意见..."
            />
          </div>

          <div class="form-item">
            <label class="form-label">证据</label>
            <textarea
              class="form-textarea"
              value={state.evidence}
              onInput$={(e: any) => (state.evidence = e.target.value)}
              placeholder="请输入相关证据..."
            />
          </div>

          <div class="form-item">
            <label class="form-label">备注</label>
            <textarea
              class="form-textarea"
              value={state.remark}
              onInput$={(e: any) => (state.remark = e.target.value)}
              placeholder="可选备注信息..."
            />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" onClick$={onClose$} disabled={state.submitting}>
            取消
          </button>
          <button
            class={`btn ${config.btnClass}`}
            onClick$={handleSubmit}
            disabled={state.submitting}
          >
            {state.submitting ? '提交中...' : config.btnText}
          </button>
        </div>
      </div>
    </div>
  );
});
