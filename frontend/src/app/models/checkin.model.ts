export type CheckinStatus = 'pending' | 'completed' | 'missing';
export type BaggageStatus = 'pending' | 'verified' | 'missing' | 'excess';
export type OverallStatus = 
  | 'pending_correction'
  | 'pending_baggage_verify' 
  | 'pending_review'
  | 'reviewing'
  | 'completed'
  | 'returned_correction'
  | 'timeout'
  | 'status_conflict';

export type HandlerRole = 'checkin_staff' | 'baggage_supervisor' | 'station_manager';
export type ActionType = 'create' | 'correction' | 'process' | 'review' | 'return' | 'complete';

export interface CheckinRecord {
  id: number;
  recordNo: string;
  passengerName: string;
  idCardNo: string;
  flightNo: string;
  departure: string;
  destination: string;
  departureDate: string;
  seatNo?: string;
  gate?: string;
  boardingTime?: string;
  checkinStatus: CheckinStatus;
  baggageStatus: BaggageStatus;
  overallStatus: OverallStatus;
  currentHandlerRole: HandlerRole;
  lastHandler?: string;
  lastOpinion?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface BaggageItem {
  id: number;
  checkinRecordId: number;
  baggageTag: string;
  weight: number;
  type: string;
  isVerified: number;
  verifiedAt?: string;
  verifiedBy?: string;
  remark?: string;
  createdAt: string;
}

export interface ProcessingRecord {
  id: number;
  checkinRecordId: number;
  action: ActionType;
  fromStatus?: string;
  toStatus?: string;
  handler: string;
  handlerRole: HandlerRole;
  opinion?: string;
  evidence?: string;
  exceptionReason?: string;
  createdAt: string;
}

export interface Attachment {
  id: number;
  checkinRecordId: number;
  processingRecordId?: number;
  fileName: string;
  filePath: string;
  fileSize?: number;
  fileType?: string;
  uploadedBy?: string;
  uploadedAt: string;
}

export interface AuditNote {
  id: number;
  checkinRecordId: number;
  note: string;
  operator: string;
  operatorRole: HandlerRole;
  createdAt: string;
}

export interface User {
  id: number;
  username: string;
  realName: string;
  role: HandlerRole;
}

export const STATUS_OPTIONS = [
  { value: 'pending_correction', label: '待补正', color: '#f59e0b' },
  { value: 'pending_baggage_verify', label: '待行李核对', color: '#3b82f6' },
  { value: 'pending_review', label: '待复核', color: '#8b5cf6' },
  { value: 'reviewing', label: '复核中', color: '#8b5cf6' },
  { value: 'completed', label: '办结', color: '#10b981' },
  { value: 'returned_correction', label: '退回补正', color: '#ef4444' },
  { value: 'timeout', label: '超时', color: '#6b7280' },
  { value: 'status_conflict', label: '状态冲突', color: '#ef4444' },
];

export const ROLE_OPTIONS = [
  { value: 'checkin_staff', label: '值机员' },
  { value: 'baggage_supervisor', label: '行李主管' },
  { value: 'station_manager', label: '站点经理' },
];

export function getStatusLabel(status: string): { label: string; color: string } {
  const found = STATUS_OPTIONS.find(s => s.value === status);
  return found || { label: status, color: '#6b7280' };
}

export function getRoleLabel(role: string): string {
  const found = ROLE_OPTIONS.find(r => r.value === role);
  return found ? found.label : role;
}
