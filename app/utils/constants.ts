export const ROLE_CONFIG = {
  membership_consultant: {
    label: "会籍顾问",
    color: "#3b82f6",
    canCreate: true,
    canCorrect: true,
    canProcess: false,
    canReview: false,
  },
  pt_supervisor: {
    label: "私教主管",
    color: "#10b981",
    canCreate: false,
    canCorrect: false,
    canProcess: true,
    canReview: false,
  },
  store_manager: {
    label: "门店经理",
    color: "#f59e0b",
    canCreate: false,
    canCorrect: false,
    canProcess: false,
    canReview: true,
  },
};

export const STATUS_CONFIG = {
  待派发: { color: "#f59e0b", bgColor: "#fef3c7", actions: { membership_consultant: ["补正"], pt_supervisor: ["接单处理"] } },
  处理中: { color: "#3b82f6", bgColor: "#dbeafe", actions: { pt_supervisor: ["完成处理", "退回"], store_manager: ["复核通过", "退回"] } },
  已关闭: { color: "#6b7280", bgColor: "#f3f4f6", actions: {} },
};

export const PRIORITY_CONFIG = {
  高: { color: "#ef4444", bgColor: "#fee2e2" },
  中: { color: "#f59e0b", bgColor: "#fef3c7" },
  低: { color: "#6b7280", bgColor: "#f3f4f6" },
};

export const RENEWAL_TYPE_CONFIG = {
  提醒: { label: "续费提醒", color: "#3b82f6", bgColor: "#dbeafe" },
  优惠: { label: "优惠审批", color: "#10b981", bgColor: "#d1fae5" },
  支付回写: { label: "支付回写", color: "#8b5cf6", bgColor: "#ede9fe" },
};

export function getStatusActions(status, role) {
  return STATUS_CONFIG[status]?.actions[role] || [];
}
