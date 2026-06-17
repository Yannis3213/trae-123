export type UserRole = 'customer_manager' | 'operations_supervisor' | 'branch_manager'

export type Stage = 'complaint_acceptance' | 'liability_determination' | 'return_visit_closure'

export type ComplaintStatus = 'pending_submit' | 'submitted' | 'returned' | 'resubmitted' | 'completed'

export type ImportRowStatus = 'success' | 'failed' | 'duplicate' | 'diff' | 'imported'

export interface User {
  id: string
  username: string
  passwordHash: string
  name: string
  role: UserRole
  branch: string
}

export interface Complaint {
  id: string
  complaintNo: string
  customerName: string
  customerPhone: string
  complaintContent: string
  stage: Stage
  status: ComplaintStatus
  currentHandlerId: string
  overdue: boolean
  version: number
  exceptionReason: string | null
  responsiblePerson: string | null
  responsibilityResult: string | null
  rectificationPlan: string | null
  visitResult: string | null
  visitSatisfaction: string | null
  auditRemark: string | null
  createdAt: string
  updatedAt: string
}

export interface ComplaintDetail extends Complaint {
  currentHandlerName: string
  currentHandlerRole: UserRole
  attachments: Attachment[]
  processRecords: ProcessRecord[]
  auditNotes: AuditNote[]
}

export interface Attachment {
  id: string
  complaintId: string
  fileName: string
  fileSize: number
  fileType: string
  filePath: string
  uploadedBy: string
  uploadedAt: string
}

export interface ProcessRecord {
  id: string
  complaintId: string
  operatorId: string
  operatorName: string
  operatorRole: UserRole
  action: string
  fromStage: string | null
  toStage: string | null
  fromStatus: string | null
  toStatus: string | null
  comment: string | null
  createdAt: string
}

export interface AuditNote {
  id: string
  complaintId: string
  authorId: string
  authorName: string
  authorRole: UserRole
  content: string
  createdAt: string
}

export interface Batch {
  id: string
  batchNo: string
  source: string
  totalRows: number
  successCount: number
  failCount: number
  duplicateCount: number
  diffCount: number
  importedAt: string
}

export interface ImportRow {
  id: string
  batchId: string
  complaintNo: string
  complaintId: string | null
  rawData: string
  status: ImportRowStatus
  errorMessage: string | null
  diffDetail: string | null
  isDuplicate: boolean
  customerName: string | null
  rawBatch: string | null
  interceptTime: string | null
  reason: string | null
}

export interface ComplaintFilters {
  status?: ComplaintStatus
  stage?: Stage
  overdue?: boolean
  currentHandlerId?: string
  keyword?: string
  startDate?: string
  endDate?: string
}

export interface CreateComplaintData {
  customerName: string
  customerPhone: string
  complaintContent: string
}

export interface UpdateStatusData {
  action: string
  stage?: Stage
  status?: ComplaintStatus
  comment?: string
}

export interface UpdateLiabilityDeterminationData {
  responsiblePerson: string
  responsibilityResult: string
  rectificationPlan: string
}

export interface UpdateReturnVisitData {
  visitResult: string
  visitSatisfaction: string
}

export interface CreateAuditNoteData {
  content: string
}

export interface CreateAuditNoteRecordData {
  complaintId: string
  authorId: string
  content: string
}

export interface CreateAttachmentData {
  complaintId: string
  fileName: string
  fileSize: number
  fileType: string
  filePath: string
  uploadedBy: string
}

export interface CreateProcessRecordData {
  complaintId: string
  operatorId: string
  action: string
  fromStage?: string | null
  toStage?: string | null
  fromStatus?: string | null
  toStatus?: string | null
  comment?: string | null
}

export interface CreateBatchData {
  batchNo: string
  source: string
  totalRows: number
  successCount: number
  failCount: number
  duplicateCount: number
  diffCount: number
}

export interface CreateImportRowData {
  batchId: string
  complaintNo: string
  rawData: string
  status: ImportRowStatus
  errorMessage?: string | null
  diffDetail?: string | null
  isDuplicate?: boolean
  customerName?: string | null
  rawBatch?: string | null
  interceptTime?: string | null
  reason?: string | null
  complaintId?: string | null
}

export interface UpdateImportRowData {
  status?: ImportRowStatus
  errorMessage?: string | null
  diffDetail?: string | null
  isDuplicate?: boolean
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  user: Omit<User, 'passwordHash'>
}

export interface BatchOperationRequest {
  ids: string[]
  action: 'submit' | 'return' | 'correct'
  reason?: string
}
