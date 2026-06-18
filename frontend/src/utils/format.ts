export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '-';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hours}:${minutes}`;
}

export function formatDateTime(dateStr: string | null | undefined): string {
  return formatDate(dateStr);
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function getStatusText(status: string): string {
  const statusMap: Record<string, string> = {
    draft: '草稿',
    pending_review: '待审核',
    reviewed: '审核通过',
    archived: '已归档',
    synced: '已同步',
    correction_required: '需补正',
  };
  return statusMap[status] || status;
}

export function getStatusClass(status: string): string {
  const classMap: Record<string, string> = {
    draft: 'status-draft',
    pending_review: 'status-pending',
    reviewed: 'status-reviewed',
    archived: 'status-archived',
    synced: 'status-synced',
    correction_required: 'status-correction',
  };
  return classMap[status] || 'status-pending';
}

export function getBusinessLineText(line: string): string {
  const lineMap: Record<string, string> = {
    registration: '进度报告登记',
    verification: '过程核验',
    archiving: '复核归档',
    all: '全部',
  };
  return lineMap[line] || line;
}

export function getStageText(stage: string | null): string {
  const map: Record<string, string> = {
    registration: '登记环节',
    verification: '核验环节',
    archiving: '归档环节',
  };
  return stage ? (map[stage] || stage) : '登记环节';
}

export function getFileIcon(fileType: string | null): string {
  if (!fileType) return '📄';
  if (fileType.startsWith('image/')) return '🖼️';
  if (fileType.startsWith('video/')) return '🎬';
  if (fileType.includes('pdf')) return '📕';
  if (fileType.includes('word') || fileType.includes('document')) return '📘';
  if (fileType.includes('sheet') || fileType.includes('excel')) return '📗';
  return '📄';
}

export function getActionText(action: string): string {
  const actionMap: Record<string, string> = {
    create_report: '创建报告',
    update_report: '更新报告',
    upload_attachment: '上传附件',
    submit_report: '提交审核',
    review_approve: '审核通过',
    review_reject: '审核退回',
    archive: '归档',
    archive_reject: '归档退回',
    batch_archive: '批量归档',
    sync: '同步',
    create_correction: '发起补正',
    resolve_correction: '完成补正',
  };
  return actionMap[action] || action;
}

export function getRoleText(role: string): string {
  const roleMap: Record<string, string> = {
    progress_registrar: '进度登记员',
    review_supervisor: '进度审核主管',
    review_chief: '工程监理公司复核负责人',
    chief_representative: '总监代表',
  };
  return roleMap[role] || role;
}
