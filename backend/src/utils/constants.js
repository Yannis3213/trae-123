import dayjs from 'dayjs';

export const STATUS_FLOW = {
  pending_accept: {
    label: '待接单',
    next: {
      accepted: ['auditor'],
      returned: ['auditor']
    },
    roles: ['auditor']
  },
  accepted: {
    label: '已接单',
    next: {
      material_approved: ['auditor'],
      returned: ['auditor'],
      pending_accept: ['auditor']
    },
    roles: ['auditor']
  },
  material_approved: {
    label: '资料审核通过',
    next: {
      inspection_confirmed: ['auditor'],
      reviewing: ['auditor'],
      returned: ['auditor']
    },
    roles: ['auditor']
  },
  inspection_confirmed: {
    label: '巡检确认',
    next: {
      reviewing: ['auditor'],
      returned: ['auditor']
    },
    roles: ['auditor']
  },
  reviewing: {
    label: '复核中',
    next: {
      passed: ['reviewer'],
      returned: ['reviewer'],
      accepted: ['reviewer'],
      material_approved: ['reviewer'],
      inspection_confirmed: ['reviewer']
    },
    roles: ['reviewer']
  },
  passed: { label: '验收通过', next: {}, roles: [] },
  returned: {
    label: '退回补正',
    next: {
      pending_accept: ['registrar']
    },
    roles: ['registrar']
  }
};

export const ROLE_MAP = {
  registrar: '装修审批登记员（客服管家）',
  auditor: '装修审批审核主管（维修主管）',
  reviewer: '物业服务中心复核负责人（项目经理）'
};

export const ROLE_NAME = {
  registrar: '装修审批登记员',
  auditor: '装修审批审核主管',
  reviewer: '物业服务中心复核负责人'
};

export const ROLE_SHORT = {
  registrar: '客服管家',
  auditor: '维修主管',
  reviewer: '项目经理'
};

export const WARNING_LEVEL = {
  normal: '正常',
  warning: '临期',
  overdue: '逾期'
};

export function calcWarningLevel(deadline) {
  if (!deadline) return 'normal';
  const now = dayjs();
  const dl = dayjs(deadline);
  if (now.isAfter(dl)) return 'overdue';
  if (now.add(1, 'day').isAfter(dl)) return 'warning';
  return 'normal';
}

export function canTransition(fromStatus, toStatus, role) {
  const flow = STATUS_FLOW[fromStatus];
  if (!flow || !flow.next || !flow.next[toStatus]) return false;
  const allowedRoles = flow.next[toStatus];
  if (!Array.isArray(allowedRoles) || !allowedRoles.includes(role)) return false;
  return true;
}

export function generateApprovalNo() {
  const date = dayjs().format('YYYYMMDD');
  const rand = Math.floor(Math.random() * 9000 + 1000);
  return `ZX${date}${rand}`;
}
