export interface User {
  id: number;
  username: string;
  realName: string;
  role: string;
  roleName: string;
  department: string;
  phone: string;
}

export interface LoginResponse {
  token: string;
  userInfo: User;
}

export type OrderStatus = '草稿' | '待复核' | '已归档';
export type UserRole = 'customer_service' | 'dispatcher' | 'operations_manager';

export interface ShippingOrder {
  id: number;
  orderNo: string;
  version: number;
  currentStatus: OrderStatus;
  currentHandler: string;
  auditRemark: string;
  isSupplement: boolean;
  originalOrderId?: number;
  orderDate: string;
  customerName: string;
  customerContact: string;
  customerPhone: string;
  goodsName: string;
  goodsWeight: string;
  goodsVolume: string;
  goodsQuantity: number;
  shipFrom: string;
  shipTo: string;
  planShipDate: string;
  planArriveDate: string;
  freightFee: string;
  paymentMethod: string;
  delegateRemark: string;
  vehiclePlate: string;
  driverName: string;
  driverPhone: string;
  vehicleType: string;
  loadWeight: string;
  dispatchDate: string;
  dispatchRemark: string;
  actualShipDate: string;
  actualArriveDate: string;
  signDate: string;
  signPerson: string;
  signPhone: string;
  signStatus: string;
  signImage: string;
  signRemark: string;
  receiptNo: string;
  receiptStatus: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetailResponse {
  order: ShippingOrder;
  supplements: ShippingOrder[];
  original?: ShippingOrder;
}

export interface AuditLog {
  id: number;
  orderId: number;
  orderNo: string;
  operatorId: number;
  operatorName: string;
  operatorRole: UserRole;
  action: string;
  prevStatus: OrderStatus;
  currStatus: OrderStatus;
  prevHandler: string;
  currHandler: string;
  prevVersion: number;
  currVersion: number;
  failureReason: string;
  auditRemark: string;
  fieldChanges: string;
  timestamp: string;
}

export interface BatchResult {
  id: number;
  batchNo: string;
  operatorId: number;
  operatorName: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  actionType: string;
  createdAt: string;
}

export interface BatchDetail {
  id: number;
  batchId: number;
  orderId: number;
  orderNo: string;
  success: boolean;
  failureReason: string;
  createdAt: string;
}

export interface BatchDetailResponse {
  batch: BatchResult;
  details: BatchDetail[];
}

export interface Statistics {
  total: number;
  draftCount: number;
  pendingCount: number;
  archivedCount: number;
  todayNew: number;
}

export interface PageResult<T> {
  total: number;
  page: number;
  pageSize: number;
  list: T[];
}
