export function subTag(sub) {
  const map = {
    '顺利': 'sub-normal',
    '缺证据': 'sub-evidence',
    '逾期': 'sub-overdue',
    '退回补正': 'sub-return',
    '状态冲突': 'sub-conflict',
    '已归档': 'sub-archived',
    '越权操作': 'sub-conflict',
    '越权': 'sub-conflict',
  };
  return map[sub] || 'sub-normal';
}

export function statusTag(status) {
  const map = {
    '待核验': 'pending',
    '核验失败': 'failed',
    '核验完成': 'completed',
  };
  return map[status] || 'pending';
}
