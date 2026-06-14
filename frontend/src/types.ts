export type Role = 'production_clerk' | 'qc_supervisor' | 'production_manager'
export type RecordStatus = 'draft' | 'pending_review' | 'archived'
export type RecordStep = 'food_sample' | 'temperature' | 'anomaly'

export interface UserInfo {
  id: string
  username: string
  role: Role
  displayName: string
}

export interface FoodSampleData {
  id?: string
  sampleName: string
  sampleAmount: string
  sampleTime: string
  sampleMethod: string
  keeper: string
  storageLocation: string
}

export interface TemperatureData {
  id?: string
  tempValue: number
  unit: string
  recordedAt: string
  recorder: string
  equipment: string
  isNormal: boolean
}

export interface AnomalyData {
  id?: string
  hasAnomaly: boolean
  anomalyType: string
  anomalyDesc: string
  disposalMethod: string
  disposalResult: string
  handler: string
  handledAt: string
}

export interface ProcessLogItem {
  id: string
  action: string
  fromStatus: RecordStatus | null
  toStatus: RecordStatus | null
  operatorId: string
  operatorName: string
  operatorRole: Role
  remark: string
  createdAt: string
}

export interface AuditNoteItem {
  id: string
  note: string
  authorId: string
  authorName: string
  authorRole: Role
  createdAt: string
}

export interface RecordListItem {
  id: string
  batchNo: string
  source: string
  status: RecordStatus
  version: number
  currentStep: RecordStep
  assignedTo: string | null
  assignedRole: Role | null
  createdBy: string
  creatorName: string
  createdAt: string
  updatedAt: string
  foodSample: { sampleName: string; sampleAmount: string; sampleTime: string } | null
  temperature: { tempValue: number; unit: string; isNormal: boolean } | null
  hasAnomaly: boolean
}

export interface RecordDetail extends RecordListItem {
  foodSample: FoodSampleData | null
  temperature: TemperatureData | null
  anomaly: AnomalyData | null
  processLogs: ProcessLogItem[]
  auditNotes: AuditNoteItem[]
}

export interface BatchImportResult {
  batchId: string
  batchNo: string
  source: string
  totalCount: number
  successCount: number
  failCount: number
  details: { rowIndex: number; success: boolean; error?: string; recordId?: string }[]
  importedAt: string
}

export interface StatsData {
  totalRecords: number
  draftCount: number
  pendingCount: number
  archivedCount: number
  anomalyCount: number
  tempAbnormalCount: number
  importCount: number
  importedRecordCount: number
}
