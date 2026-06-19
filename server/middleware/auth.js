const { getDb } = require("../db");

const ROLE_PERMISSIONS = {
  membership_consultant: {
    canCreate: true,
    canCorrect: true,
    canProcess: false,
    canReview: false,
    allowedStatusActions: {
      待派发: ["补正"],
    },
  },
  pt_supervisor: {
    canCreate: false,
    canCorrect: false,
    canProcess: true,
    canReview: false,
    allowedStatusActions: {
      待派发: ["接单处理"],
      处理中: ["完成处理", "退回"],
    },
  },
  store_manager: {
    canCreate: false,
    canCorrect: false,
    canProcess: false,
    canReview: true,
    allowedStatusActions: {
      处理中: ["复核通过", "退回"],
      已关闭: [],
    },
  },
};

function checkPermission(user, action) {
  const perms = ROLE_PERMISSIONS[user.role];
  if (!perms) return false;
  if (action === "create") return perms.canCreate;
  if (action === "correct") return perms.canCorrect;
  if (action === "process") return perms.canProcess;
  if (action === "review") return perms.canReview;
  return false;
}

function getStatusActions(user, currentStatus) {
  const perms = ROLE_PERMISSIONS[user.role];
  if (!perms) return [];
  return perms.allowedStatusActions[currentStatus] || [];
}

module.exports = { ROLE_PERMISSIONS, checkPermission, getStatusActions };
