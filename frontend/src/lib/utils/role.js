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

export const getNextExpectedRole = (record) => {
  if (!record) return null;
  if (record.next_handler_role) {
    return record.next_handler_role;
  }
  const status = record.status;
  if (status === RECORD_STATUS.DRAFT) return ROLES.OPTICIAN;
  if (status === RECORD_STATUS.PENDING_REVIEW) {
    const history = record.processingHistory || [];
    const lastProcessing = history.length > 0 ? history[history.length - 1] : null;
    if (lastProcessing && lastProcessing.operator_role === ROLES.DOCTOR && lastProcessing.to_status === RECORD_STATUS.PENDING_REVIEW) {
      return ROLES.OPERATIONS;
    }
    return ROLES.DOCTOR;
  }
  return null;
};

export const canPerformActionOnRecord = (record, action, userRole) => {
  if (!record || !userRole) return false;
  const status = record.status;
  const expectedRole = getNextExpectedRole(record);

  if (action === 'submit') {
    return status === RECORD_STATUS.DRAFT && userRole === ROLES.OPTICIAN;
  }
  if (action === 'verify' || action === 'reject') {
    return status === RECORD_STATUS.PENDING_REVIEW && userRole === expectedRole && expectedRole === ROLES.DOCTOR;
  }
  if (action === 'archive' || action === 'return') {
    return status === RECORD_STATUS.PENDING_REVIEW && userRole === expectedRole && expectedRole === ROLES.OPERATIONS;
  }
  return false;
};

export const isMyTask = (record, userRole) => {
  const expectedRole = getNextExpectedRole(record);
  return expectedRole === userRole;
};
