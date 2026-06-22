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
