import type { Role } from '../types.js';

export interface PermissionContext {
  userId: number;
  role: Role;
  city?: string;
}

export interface PermissionFilter {
  sql: string;
  params: any[];
}

export function buildOrderPermissionFilter(user: PermissionContext): PermissionFilter {
  const sqlParts: string[] = [];
  const params: any[] = [];

  switch (user.role) {
    case 'registrar':
      sqlParts.push('registrar_id = ?');
      params.push(user.userId);
      break;

    case 'audit_supervisor':
      sqlParts.push('(status = ? OR status = ?)');
      params.push('pending_dispatch', 'returned_for_correction');
      break;

    case 'review_leader':
      sqlParts.push('(status = ? OR status = ? OR status = ?)');
      params.push('processing', 'reviewing', 'closed');
      break;

    case 'dispatch_customer_service':
      sqlParts.push('(status = ? OR status = ? OR status = ?)');
      params.push('pending_dispatch', 'processing', 'returned_for_correction');
      break;

    case 'service_supervisor':
      sqlParts.push('(status = ? OR status = ?)');
      params.push('processing', 'reviewing');
      break;

    case 'city_manager':
      sqlParts.push('city = ?');
      params.push(user.city || '');
      break;

    default:
      break;
  }

  return {
    sql: sqlParts.length > 0 ? `(${sqlParts.join(' AND ')})` : '1=1',
    params,
  };
}

export function canAccessOrder(user: PermissionContext, order: {
  registrar_id: number;
  status: string;
  city?: string;
}): boolean {
  switch (user.role) {
    case 'registrar':
      return order.registrar_id === user.userId;

    case 'audit_supervisor':
      return order.status === 'pending_dispatch' || order.status === 'returned_for_correction';

    case 'review_leader':
      return order.status === 'processing' || order.status === 'reviewing' || order.status === 'closed';

    case 'dispatch_customer_service':
      return order.status === 'pending_dispatch' || order.status === 'processing' || order.status === 'returned_for_correction';

    case 'service_supervisor':
      return order.status === 'processing' || order.status === 'reviewing';

    case 'city_manager':
      return order.city === user.city;

    default:
      return false;
  }
}

export const roleQueueNames: Record<Role, string> = {
  registrar: '我的登记队列',
  audit_supervisor: '审核办理队列',
  review_leader: '复核归档队列',
  dispatch_customer_service: '派单客服队列',
  service_supervisor: '服务督导队列',
  city_manager: '城市经理队列',
};
