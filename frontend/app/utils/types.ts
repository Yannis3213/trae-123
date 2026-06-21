export type FormStatus = 'pending_sign' | 'inspecting' | 'anomaly_reported' | 'fault_confirmed' | 'repair_submitted' | 'repair_accepted' | 'normal_complete' | 'returned' | 'correcting';

export type UserRole = 'admin' | 'inspector' | 'reviewer';

export type BatchErrorType = 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict';

export interface User {
  id: number;
  username: string;
  role: UserRole;
  displayName: string;
  createdAt: string;
}

export interface InspectionForm {
  id: number;
  formNo: string;
  stationName: string;
  pileId: string;
  pileType: string;
  inspectorId: number;
  status: FormStatus;
  priority: string;
  version: number;
  previousHandlerResult: string | null;
  reviewConclusion: string | null;
  anomalyStopReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InspectionItem {
  id: number;
  formId: number;
  itemName: string;
  itemCategory: string;
  checkResult: string | null;
  checkValue: string | null;
  standardValue: string | null;
  isAbnormal: boolean;
  remark: string | null;
  originalItemId: number | null;
  isSupplement: boolean;
  createdAt: string;
}

export interface SupplementRecord {
  id: number;
  formId: number;
  itemId: number | null;
  supplementType: 'correction' | 'supplement' | 'review';
  originalValue: string | null;
  supplementValue: string | null;
  supplementReason: string;
  operatorId: number;
  createdAt: string;
}

export interface StatusLog {
  id: number;
  formId: number;
  fromStatus: FormStatus;
  toStatus: FormStatus;
  operatorId: number;
  operatorName: string;
  actionType: string;
  actionRemark: string | null;
  createdAt: string;
}

export interface AnomalyRecord {
  id: number;
  formId: number;
  anomalyType: string;
  anomalyReason: string;
  handlerId: number;
  handlerResult: string | null;
  createdAt: string;
}

export interface ItemGroup {
  original: InspectionItem;
  supplements: InspectionItem[];
}

export interface InspectionDetail {
  form: InspectionForm;
  items: ItemGroup[];
  supplements: SupplementRecord[];
  statusHistory: StatusLog[];
  anomalyRecords: AnomalyRecord[];
}

export interface BatchResult {
  id: number;
  success: boolean;
  error: BatchErrorType | null;
}

export interface Notification {
  id: number;
  formId: number;
  userId: number;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface StatisticsResponse {
  byStatus: Record<string, number>;
  byStation: Record<string, number>;
  recentAnomalies: AnomalyRecord[];
}
