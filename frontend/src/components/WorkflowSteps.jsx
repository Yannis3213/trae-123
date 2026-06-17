const STEPS = [
  { key: 'report', label: '用户报修', icon: '📋' },
  { key: 'dispatch', label: '抢险派工', icon: '🚒' },
  { key: 'review', label: '审核', icon: '✅' },
  { key: 'callback', label: '处置回访', icon: '📞' },
  { key: 'sync', label: '已同步', icon: '🔄' },
];

function getStepStatus(order) {
  const statusMap = {};
  statusMap.report = true;

  if (order.dispatch_time) {
    statusMap.dispatch = true;
  }

  if (order.status === '审核通过' || order.status === '已同步') {
    statusMap.review = true;
  }

  if (order.callback_time) {
    statusMap.callback = true;
  }

  if (order.status === '已同步') {
    statusMap.sync = true;
  }

  return statusMap;
}

function hasConflict(order) {
  return order.exception_reason && order.exception_reason.includes('冲突');
}

function getWorkflowState(order) {
  const done = getStepStatus(order);
  const state = { done, current: 1, callbackState: null, conflict: false };

  state.conflict = hasConflict(order);

  if (done.sync) {
    state.current = 5;
    return state;
  }

  if (done.callback) {
    state.callbackState = 'visited';
    state.current = 4;
  } else if (done.review) {
    state.callbackState = 'visit_available';
    state.current = 4;
  } else if (done.dispatch) {
    state.current = 3;
  } else {
    state.current = 2;
  }

  return state;
}

export default function WorkflowSteps({ order }) {
  const { done, current, callbackState, conflict } = getWorkflowState(order);

  return (
    <div className="workflow-wrapper">
      {conflict && (
        <div className="conflict-alert">
          ⚠️ 状态冲突：{order.exception_reason}
        </div>
      )}
      <div className="workflow-steps">
        {STEPS.map((step, i) => {
          const isDone = done[step.key];
          let isCurrent = !isDone && i + 1 === current;

          let stepCls = isDone ? 'step-done' : isCurrent ? 'step-current' : 'step-pending';
          let extraLabel = '';

          if (step.key === 'callback') {
            if (callbackState === 'visited') {
              stepCls = 'step-done';
              extraLabel = '（已回访）';
            } else if (callbackState === 'visit_available') {
              stepCls = 'step-available';
              extraLabel = '（可回访）';
            }
          }

          if (conflict && step.key === 'review' && !order.dispatch_time) {
            stepCls = 'step-conflict';
          }

          return (
            <div key={step.key} className={`workflow-step ${stepCls}`}>
              <div className="step-connector">
                {i > 0 && <div className={`connector-line ${isDone ? 'done' : ''}`} />}
              </div>
              <div className="step-circle">
                {stepCls === 'step-conflict' ? '⚠' : isDone ? '✓' : step.icon}
              </div>
              <div className="step-label">
                {step.label}
                {extraLabel && <span className="step-sublabel">{extraLabel}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
