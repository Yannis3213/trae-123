export enum UserRole {
  RENTAL_CLERK = '租务专员',
  MAINTENANCE_COORDINATOR = '维修协调员',
  STORE_MANAGER = '门店经理',
  ADMIN = '系统管理员',
}

export enum LeaseStatus {
  PENDING = '待审核',
  APPROVED = '审核通过',
  SYNCED = '已同步',
}

export enum ProcessStage {
  TENANT_SIGNING = '租客签约',
  ROOM_STATUS_CONFIRM = '房态确认',
  CHECKIN_HANDOVER = '入住交接',
}

export enum ExceptionType {
  MATERIAL = '材料问题',
  PERMISSION = '权限问题',
  TIMELIMIT = '时限问题',
  STATUS = '状态问题',
}

export interface User {
  id: string;
  username: string;
  realName: string;
  role: UserRole;
  storeName: string;
  createdAt?: string;
}

export interface Attachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ProcessTrace {
  id: string;
  leaseApplicationId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: UserRole;
  action: string;
  fromStatus: string;
  toStatus: string;
  stage: ProcessStage;
  remark?: string;
  failureReason?: string;
  exceptionType?: ExceptionType;
  createdAt: string;
}

export interface Room {
  id: string;
  roomNo: string;
  building: string;
  floor: string;
  roomType: string;
  monthlyRent: number;
  status: '空房' | '已租' | '维修中';
}

export interface LeaseFilter {
  keyword?: string;
  status?: LeaseStatus;
  currentStage?: ProcessStage;
  createdBy?: string;
  startDateFrom?: string;
  startDateTo?: string;
  isOverdue?: boolean;
  page?: number;
  pageSize?: number;
}

export interface LeaseApplication {
  id: string;
  leaseNo: string;
  tenantName: string;
  idCardNo: string;
  phone: string;
  roomNo: string;
  roomType: string;
  monthlyRent: number;
  leaseMonths: number;
  startDate: string;
  endDate: string;
  status: LeaseStatus;
  currentStage: ProcessStage;
  createdBy?: User;
  assignedTo?: User;
  reviewedBy?: User;
  createdAt: string;
  updatedAt?: string;
  isOverdue: boolean;
  overdueHours: number;
  rejectionReason?: string;
  hasMissingDocs: boolean;
  missingDocList?: string;
  version: number;
  traces?: ProcessTrace[];
  attachments?: Attachment[];
}

export interface LoginResponse {
  token: string;
  userInfo: User;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  exceptionType?: ExceptionType;
  data: T;
}

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface BatchProcessItem {
  leaseId: string;
  leaseNo: string;
  exceptionType?: ExceptionType;
  reason?: string;
}

export interface BatchProcessResult {
  success: Array<{ leaseId: string; leaseNo: string; status: LeaseStatus }>;
  failed: BatchProcessItem[];
}
