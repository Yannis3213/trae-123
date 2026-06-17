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

function getCurrentStep(order) {
  const done = getStepStatus(order);
  if (done.sync) return 5;
  if (done.callback) return 4;
  if (done.review) return 3;
  if (done.dispatch) return 2;
  return 1;
}

export default function WorkflowSteps({ order }) {
  const done = getStepStatus(order);
  const current = getCurrentStep(order);

  return (
    <div className="workflow-steps">
      {STEPS.map((step, i) => {
        const isDone = done[step.key];
        const isCurrent = i + 1 === current && !isDone;
        const cls = isDone ? 'step-done' : isCurrent ? 'step-current' : 'step-pending';
        return (
          <div key={step.key} className={`workflow-step ${cls}`}>
            <div className="step-connector">
              {i > 0 && <div className={`connector-line ${isDone ? 'done' : ''}`} />}
            </div>
            <div className="step-circle">
              {isDone ? '✓' : step.icon}
            </div>
            <div className="step-label">{step.label}</div>
          </div>
        );
      })}
    </div>
  );
}
