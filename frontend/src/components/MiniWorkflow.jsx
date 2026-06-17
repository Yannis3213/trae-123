const NODE_LABELS = {
  report: '报修',
  dispatch: '派工',
  review: '审核',
  callback: '回访',
  sync: '同步',
};

function getDoneNodes(workflowNode) {
  switch (workflowNode) {
    case 'pending_dispatch':
      return ['report'];
    case 'dispatched':
      return ['report', 'dispatch'];
    case 'callback_available':
      return ['report', 'dispatch', 'review'];
    case 'callback_done':
      return ['report', 'dispatch', 'review', 'callback'];
    case 'synced':
      return ['report', 'dispatch', 'review', 'callback', 'sync'];
    case 'conflict':
      return ['report'];
    default:
      return ['report'];
  }
}

export default function MiniWorkflow({ order }) {
  const node = order.workflow_node || 'pending_dispatch';
  const done = getDoneNodes(node);
  const allSteps = ['report', 'dispatch', 'review', 'callback', 'sync'];
  const isVisitAvailable = node === 'callback_available';
  const hasConflict = node === 'conflict';

  return (
    <div className="mini-workflow">
      {allSteps.map((s, i) => {
        const isDone = done.includes(s);
        const isAvailable = s === 'callback' && isVisitAvailable;
        const isConflict = hasConflict && s === 'review';
        return (
          <span
            key={s}
            className={`mini-node ${isDone ? 'done' : ''} ${isAvailable ? 'available' : ''} ${isConflict ? 'conflict' : ''}`}
            title={isAvailable ? '可回访' : isConflict ? '状态冲突' : isDone ? '已完成' : '未开始'}
          >
            {NODE_LABELS[s]}
            {i < allSteps.length - 1 && <span className="mini-arrow">→</span>}
          </span>
        );
      })}
    </div>
  );
}
