export const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  pending_sign: { label: '待签收', cls: 'badge-pending' },
  exception_back: { label: '异常回传', cls: 'badge-exception' },
  signed: { label: '签收完成', cls: 'badge-signed' },
};

export const PHASE_MAP: Record<string, string> = {
  complaint: '住客投诉',
  remedy: '补救措施',
  review: '经理复盘',
};

export const ROLE_MAP: Record<string, string> = {
  registrar: '投诉处理登记员',
  auditor: '投诉处理审核主管',
  reviewer: '酒店集团复核负责人',
};

export const EXCEPTION_MAP: Record<string, string> = {
  missing_material: '缺材料',
  timeout: '超时/逾期',
  returned: '退回补正',
  status_conflict: '状态冲突',
  duplicate: '重复导入',
  data_diff: '数据差异',
};

export const ACTION_MAP: Record<string, string> = {
  import: '导入创建',
  import_timeout: '导入(逾期拦截)',
  missing_field: '导入(缺字段拦截)',
  sign: '签收',
  return: '退回补正',
  handle: '办理补救',
  review: '经理复盘',
  archive: '归档',
  correct: '补正',
  timeout: '超时标记',
  exception: '异常拦截',
  duplicate: '重复拦截',
  add_attachment: '补充附件',
};

export function formatTime(s: string | null | undefined): string {
  if (!s) return '-';
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return s;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  } catch {
    return s;
  }
}

export function formatDate(s: string | null | undefined): string {
  if (!s) return '-';
  try {
    const d = new Date(s);
    if (isNaN(d.getTime())) return s;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  } catch {
    return s;
  }
}
