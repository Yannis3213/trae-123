import type { UserRole } from '../types/auth';
import type { AdjustmentOrder } from '../types/order';

export const canEdit = (order: AdjustmentOrder, role: UserRole | undefined): boolean => {
  if (!role) return false;
  if (role === 'warehouse_keeper') {
    return ['draft', 'returned'].includes(order.status);
  }
  return false;
};

export const canSubmit = (order: AdjustmentOrder, role: UserRole | undefined): boolean => {
  if (!role) return false;
  if (role === 'warehouse_keeper') {
    return order.status === 'draft';
  }
  return false;
};

export const canResubmit = (order: AdjustmentOrder, role: UserRole | undefined): boolean => {
  if (!role) return false;
  if (role === 'warehouse_keeper') {
    return order.status === 'returned';
  }
  return false;
};

export const canReview = (order: AdjustmentOrder, role: UserRole | undefined): boolean => {
  if (!role) return false;
  if (role === 'warehouse_supervisor') {
    return ['submitted', 'resubmitted', 'reviewing'].includes(order.status);
  }
  return false;
};

export const canReturn = (order: AdjustmentOrder, role: UserRole | undefined): boolean => {
  if (!role) return false;
  if (role === 'warehouse_supervisor' || role === 'operation_manager') {
    return ['submitted', 'reviewing', 'rechecking', 'resubmitted'].includes(order.status);
  }
  return false;
};

export const canRecheck = (order: AdjustmentOrder, role: UserRole | undefined): boolean => {
  if (!role) return false;
  if (role === 'operation_manager') {
    return order.status === 'rechecking';
  }
  return false;
};

export const canArchive = (order: AdjustmentOrder, role: UserRole | undefined): boolean => {
  if (!role) return false;
  if (role === 'operation_manager') {
    return order.status === 'rechecking';
  }
  return false;
};

export const canCreate = (role: UserRole | undefined): boolean => {
  return role === 'warehouse_keeper';
};

export const canBatchImport = (role: UserRole | undefined): boolean => {
  return role === 'warehouse_keeper';
};
