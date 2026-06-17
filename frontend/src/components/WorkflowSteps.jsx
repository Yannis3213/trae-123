const STEPS = [
  { key: 'report', label: '用户报修', icon: '📋' },
  { key: 'dispatch', label: '抢险派工', icon: '🚒' },
  { key: 'review', label: '审核', icon: '✅' },
  { key: 'callback', label: '处置回访', icon: '📞' },
  { key: 'sync', label: '已同步', icon: '🔄' },
];

function getWorkflowState(order) {
  const node = order.workflow_node || 'pending_dispatch';
  const done = {};
  let current = 1;
  let callbackState = null;
  let conflict = false;

  done.report = true;

  switch (node) {
    case 'pending_dispatch':
      current = 2;
      break;
    case 'dispatched':
      done.dispatch = true;
      current = 3;
      break;
    case 'callback_available':
      done.dispatch = true;
      done.review = true;
      current = 4;
      callbackState = 'visit_available';
      break;
    case 'callback_done':
      done.dispatch = true;
      done.review = true;
      done.callback = true;
      current = 4;
      callbackState = 'visited';
      break;
    case 'synced':
      done.dispatch = true;
      done.review = true;
      done.callback = true;
      done.sync = true;
      current = 5;
      break;
    case 'conflict':
      done.dispatch = false;
      done.review = false;
      current = 3;
      conflict = true;
      break;
    default:
      current = 2;
  }

  return { done, current, callbackState, conflict };
}

export default function WorkflowSteps({ order }) {
  const { done, current, callbackState, conflict } = getWorkflowState(order);
  const hasDispatch = !!order.dispatch_time && !String(order.dispatch_time).startsWith('0001');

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

          if (conflict && step.key === 'review' && !hasDispatch) {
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
