import { useAuthStore } from '@/store/authStore';
import { AppointmentStatus, UserRole, STATUS_LABELS } from '@/types';

interface StatusPermission {
  canUpdate: boolean;
  nextStatus: AppointmentStatus | null;
  disabledReason?: string;
}

const ROLE_STATUS_MAP: Record<UserRole, AppointmentStatus> = {
  front_desk: 'pending_assign',
  dentist: 'transferred',
  director: 'followed_up',
};

const STATUS_FLOW: AppointmentStatus[] = ['pending_assign', 'transferred', 'followed_up'];

export function usePermission() {
  const user = useAuthStore((state) => state.user);
  
  const getStatusPermission = (currentStatus: AppointmentStatus): StatusPermission => {
    if (!user) {
      return { canUpdate: false, nextStatus: null, disabledReason: '请先登录' };
    }
    
    const userRole = user.role;
    const allowedStatus = ROLE_STATUS_MAP[userRole];
    const currentIdx = STATUS_FLOW.indexOf(currentStatus);
    const allowedIdx = STATUS_FLOW.indexOf(allowedStatus);
    
    if (currentIdx + 1 !== allowedIdx) {
      return {
        canUpdate: false,
        nextStatus: null,
        disabledReason: `当前状态为「${STATUS_LABELS[currentStatus]}」，您的角色无法执行此操作`,
      };
    }
    
    return {
      canUpdate: true,
      nextStatus: allowedStatus,
    };
  };
  
  const canBatchProcess = (status: AppointmentStatus): boolean => {
    if (!user) return false;
    const allowedStatus = ROLE_STATUS_MAP[user.role];
    const currentIdx = STATUS_FLOW.indexOf(status);
    const allowedIdx = STATUS_FLOW.indexOf(allowedStatus);
    return currentIdx + 1 === allowedIdx;
  };
  
  return {
    getStatusPermission,
    canBatchProcess,
    userRole: user?.role,
  };
}
