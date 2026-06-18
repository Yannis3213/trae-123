export const STATUS_MAP: Record<string, string> = {
  pending: "待审核",
  approved: "审核通过",
  synced: "已同步",
  rejected: "已驳回",
  correcting: "补正中",
};

export const ROLE_MAP: Record<string, string> = {
  registrar: "线索核查登记员",
  supervisor: "线索核查审核主管",
  reviewer: "派出所复核负责人",
};

export const ROLE_ACTION_MAP: Record<string, { action: string; label: string; remarkRequired?: boolean }[]> = {
  registrar: [
    { action: "correct", label: "补正", remarkRequired: true },
    { action: "submit_correction", label: "提交补正" },
    { action: "resubmit", label: "重新提交" },
  ],
  supervisor: [
    { action: "approve", label: "审核通过" },
    { action: "reject", label: "驳回", remarkRequired: true },
  ],
  reviewer: [
    { action: "review", label: "复核归档" },
    { action: "return_to_pending", label: "退回待审核" },
  ],
};

export const ROLE_STATUS_FILTER: Record<string, { value: string; label: string }[]> = {
  registrar: [
    { value: "", label: "全部" },
    { value: "pending", label: "待审核" },
    { value: "correcting", label: "补正中" },
    { value: "rejected", label: "已驳回" },
  ],
  supervisor: [
    { value: "", label: "全部" },
    { value: "pending", label: "待审核" },
    { value: "approved", label: "审核通过" },
  ],
  reviewer: [
    { value: "", label: "全部" },
    { value: "approved", label: "审核通过" },
    { value: "synced", label: "已同步" },
  ],
};
