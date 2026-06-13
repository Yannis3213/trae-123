export const ROLES = {
  OPTICIAN: 'optometrist',
  DOCTOR: 'ophthalmologist',
  OPERATIONS: 'operation_supervisor'
};

export const ROLE_LABELS = {
  [ROLES.OPTICIAN]: '验光师',
  [ROLES.DOCTOR]: '眼科医生',
  [ROLES.OPERATIONS]: '运营主管'
};

export const RECORD_STATUS = {
  DRAFT: 'draft',
  PENDING_REVIEW: 'pending_review',
  ARCHIVED: 'archived'
};

export const STATUS_LABELS = {
  [RECORD_STATUS.DRAFT]: '草稿',
  [RECORD_STATUS.PENDING_REVIEW]: '待复核',
  [RECORD_STATUS.ARCHIVED]: '已归档'
};

export const canCreateDraft = (role) => {
  return role === ROLES.OPTICIAN;
};

export const canSubmitForReview = (role, status) => {
  return role === ROLES.OPTICIAN && status === RECORD_STATUS.DRAFT;
};

export const canReview = (role, status) => {
  return role === ROLES.DOCTOR && status === RECORD_STATUS.PENDING_REVIEW;
};

export const canArchive = (role, status) => {
  return role === ROLES.OPERATIONS && status === RECORD_STATUS.PENDING_REVIEW;
};

export const canEditDraft = (role, status) => {
  return role === ROLES.OPTICIAN && status === RECORD_STATUS.DRAFT;
};

export const canViewRecords = (role) => {
  return Object.values(ROLES).includes(role);
};

export const canBatchProcess = (role, status) => {
  if (role === ROLES.DOCTOR && status === RECORD_STATUS.PENDING_REVIEW) {
    return true;
  }
  if (role === ROLES.OPERATIONS && status === RECORD_STATUS.PENDING_REVIEW) {
    return true;
  }
  return false;
};

export const getAvailableActions = (role, status) => {
  const actions = [];
  
  if (canEditDraft(role, status)) {
    actions.push('edit');
  }
  if (canSubmitForReview(role, status)) {
    actions.push('submit');
  }
  if (canReview(role, status)) {
    actions.push('verify');
    actions.push('reject');
    actions.push('return');
  }
  if (canArchive(role, status)) {
    actions.push('archive');
    actions.push('return');
  }
  
  return actions;
};

export const hasAnyPermission = (role, permissions) => {
  return permissions.some(perm => perm(role));
};
