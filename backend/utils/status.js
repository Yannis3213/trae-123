const STATUS_MAP = {
  DRAFT: '待提交',
  PENDING_CONFIRMATION: '待确认',
  ACCOUNT_PERIOD_PROCESSING: '账期授信中',
  LIMIT_REVIEW_PROCESSING: '额度审核中',
  EFFECTIVE_CONFIRMATION: '生效确认中',
  PENDING_REVIEW: '待复核',
  ABNORMAL: '异常',
  PENDING_CORRECTION: '待补正',
  RECHECKED: '已复查',
  EFFECTIVE: '已生效',
  REJECTED: '已驳回'
};

const ROLE_MAP = {
  credit_clerk: '授信登记员',
  credit_supervisor: '授信审核主管',
  platform_reviewer: 'B2B平台复核负责人',
  merchant_operations: '商家运营',
  platform_investment: '平台招商'
};

const MODULE_MAP = {
  account_period: '放账期授信',
  limit_review: '额度审核',
  effective_confirmation: '生效确认'
};

const EXCEPTION_TYPE_MAP = {
  MISSING_MATERIAL: '材料缺失',
  OVERTIME: '超时未处理',
  EXPIRED: '逾期',
  STATUS_CONFLICT: '状态冲突',
  VERSION_CONFLICT: '版本冲突',
  DUPLICATE_SUBMIT: '重复提交',
  EVIDENCE_MISSING: '证据缺失',
  DUPLICATE_BACKFILL: '重复回填',
  ONLINE_OFFLINE_CONFLICT: '线上线下冲突',
  OVERWRITE_REQUEST: '覆盖请求'
};

function getStatusText(status) {
  return STATUS_MAP[status] || status;
}

function getRoleText(role) {
  return ROLE_MAP[role] || role;
}

function getModuleText(moduleType) {
  return MODULE_MAP[moduleType] || moduleType;
}

function getExceptionTypeText(type) {
  return EXCEPTION_TYPE_MAP[type] || type;
}

const EVIDENCE_TYPE_MAP = {
  account_period: [
    { key: 'BUSINESS_LICENSE', label: '营业执照', required: true },
    { key: 'TAX_CERTIFICATE', label: '税务登记证', required: true },
    { key: 'FINANCIAL_REPORT', label: '财务报表', required: true },
    { key: 'OTHER', label: '其他材料', required: false }
  ],
  limit_review: [
    { key: 'CREDIT_REPORT', label: '征信报告', required: true },
    { key: 'RISK_ASSESSMENT', label: '风险评估表', required: true },
    { key: 'APPROVAL_DOC', label: '审批文件', required: true },
    { key: 'OTHER', label: '其他材料', required: false }
  ],
  effective_confirmation: [
    { key: 'CONTRACT', label: '合同文件', required: true },
    { key: 'APPROVAL_FORM', label: '审批单', required: true },
    { key: 'SIGNATURE_PAGE', label: '签字页', required: true },
    { key: 'OTHER', label: '其他材料', required: false }
  ]
};

const LEGACY_EVIDENCE_TYPE_MAP = {
  business_license: 'BUSINESS_LICENSE',
  tax_certificate: 'TAX_CERTIFICATE',
  financial_statement: 'FINANCIAL_REPORT',
  financial_report: 'FINANCIAL_REPORT',
  credit_report: 'CREDIT_REPORT',
  risk_assessment: 'RISK_ASSESSMENT',
  approval_doc: 'APPROVAL_DOC',
  contract: 'CONTRACT',
  approval_form: 'APPROVAL_FORM',
  signature: 'SIGNATURE_PAGE',
  signature_page: 'SIGNATURE_PAGE',
  other: 'OTHER'
};

function normalizeEvidenceType(rawType) {
  if (!rawType) return rawType;
  if (EVIDENCE_TYPE_MAP.account_period.some(e => e.key === rawType) ||
      EVIDENCE_TYPE_MAP.limit_review.some(e => e.key === rawType) ||
      EVIDENCE_TYPE_MAP.effective_confirmation.some(e => e.key === rawType)) {
    return rawType;
  }
  const normalized = LEGACY_EVIDENCE_TYPE_MAP[String(rawType).toLowerCase()];
  return normalized || rawType;
}

function getEvidenceTypeLabel(moduleType, evidenceType) {
  const types = EVIDENCE_TYPE_MAP[moduleType] || [];
  const normalized = normalizeEvidenceType(evidenceType);
  const found = types.find(t => t.key === normalized);
  if (found) return found.label;
  for (const mt of Object.keys(EVIDENCE_TYPE_MAP)) {
    const f = EVIDENCE_TYPE_MAP[mt].find(t => t.key === normalized);
    if (f) return f.label;
  }
  return evidenceType;
}

function getRequiredEvidenceTypes(moduleType) {
  return (EVIDENCE_TYPE_MAP[moduleType] || []).filter(e => e.required).map(e => e.key);
}

const VALID_MODULE_TYPES = ['account_period', 'limit_review', 'effective_confirmation'];

const STATUS_COLORS = {
  DRAFT: '#9ca3af',
  PENDING_CONFIRMATION: '#3b82f6',
  ACCOUNT_PERIOD_PROCESSING: '#f97316',
  LIMIT_REVIEW_PROCESSING: '#f97316',
  EFFECTIVE_CONFIRMATION: '#8b5cf6',
  PENDING_REVIEW: '#eab308',
  ABNORMAL: '#ef4444',
  PENDING_CORRECTION: '#92400e',
  RECHECKED: '#22c55e',
  EFFECTIVE: '#22c55e',
  REJECTED: '#6b7280'
};

module.exports = {
  STATUS_MAP,
  ROLE_MAP,
  MODULE_MAP,
  EXCEPTION_TYPE_MAP,
  EVIDENCE_TYPE_MAP,
  LEGACY_EVIDENCE_TYPE_MAP,
  VALID_MODULE_TYPES,
  getStatusText,
  getRoleText,
  getModuleText,
  getExceptionTypeText,
  getEvidenceTypeLabel,
  normalizeEvidenceType,
  getRequiredEvidenceTypes,
  STATUS_COLORS
};
