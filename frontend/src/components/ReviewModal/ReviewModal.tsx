import { component$, useStore, $ } from '@builder.io/qwik';
import { bookingApi, type BookingDetail, parseActionError } from '~/api';

interface Props {
  booking: BookingDetail;
  onClose$: () => void;
  onSuccess$: () => void;
}

interface FormState {
  passed: boolean;
  opinion: string;
  remark: string;
  evidence: string;
  submitting: boolean;
  error: string;
}

export default component$<Props>(({ booking, onClose$, onSuccess$ }) => {
  const state = useStore<FormState>({
    passed: true,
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
      await bookingApi.review(booking.id, booking.version, {
        passed: state.passed,
        opinion: state.opinion,
        remark: state.remark,
        evidence: state.evidence,
      });

      onSuccess$();
    } catch (err: any) {
      state.error = parseActionError(err.message || '审核失败');
    } finally {
      state.submitting = false;
    }
  });

  return (
    <div class="modal-mask" onClick$={onClose$}>
      <div class="modal" onClick$={(e) => e.stopPropagation()} style={{ maxWidth: '500px' }}>
        <div class="modal-header">
          <div class="modal-title">审核订舱申请 - {booking.booking_no}</div>
          <button class="modal-close" onClick$={onClose$}>×</button>
        </div>
        <div class="modal-body">
          {state.error && <div class="alert alert-error">{state.error}</div>}

          <div class="form-item">
            <label class="form-label">审核结果</label>
            <div style={{ display: 'flex', gap: '24px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="radio"
                  name="review_result"
                  checked={state.passed}
                  onChange$={() => (state.passed = true)}
                />
                <span style={{ color: '#52c41a' }}>审核通过</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="radio"
                  name="review_result"
                  checked={!state.passed}
                  onChange$={() => (state.passed = false)}
                />
                <span style={{ color: '#fa8c16' }}>驳回（待补正）</span>
              </label>
            </div>
          </div>

          <div class="form-item">
            <label class="form-label">审核意见 {!state.passed && <span style={{ color: '#f5222d' }}>*</span>}</label>
            <textarea
              class="form-textarea"
              value={state.opinion}
              onInput$={(e: any) => (state.opinion = e.target.value)}
              placeholder={state.passed ? '请输入审核意见...' : '请输入驳回原因和补正要求...'}
            />
          </div>

          <div class="form-item">
            <label class="form-label">证据</label>
            <textarea
              class="form-textarea"
              value={state.evidence}
              onInput$={(e: any) => (state.evidence = e.target.value)}
              placeholder="请输入支持审核结论的证据..."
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
            class={`btn ${state.passed ? 'btn-success' : 'btn-warning'}`}
            onClick$={handleSubmit}
            disabled={state.submitting}
          >
            {state.submitting ? '提交中...' : state.passed ? '通过' : '驳回'}
          </button>
        </div>
      </div>
    </div>
  );
});
