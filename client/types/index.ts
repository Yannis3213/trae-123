export type ErrorType = 'validation_error' | 'auth_error' | 'permission_error' | 'state_conflict' | 'not_found' | 'internal_error' | 'business_error'

export interface ApiErrorResponse {
  code: number
  error: string
  type: ErrorType
  errors?: FieldError[]
  message?: string
}

export type DispatchStatus = 'pending_correction' | 'under_review' | 'completed'

export type ExpiryStatus = 'normal' | 'approaching' | 'overdue'

export type DispatchStage = 'dispatch' | 'confirmation' | 'evaluation'

export type UserRole = 'ops_specialist' | 'guide_supervisor' | 'ops_manager'

export interface User {
  id: number
  username: string
  display_name: string
  role: UserRole
}

export interface Attachment {
  id: number
  dispatch_id: number
  file_name: string
  file_path: string
  file_size: number
  uploaded_by: number
  uploaded_at: string
}

export interface AuditTrail {
  id: number
  dispatch_id: number
  operator: string
  operator_role: string
  action: string
  detail: string
  created_at: string
}

export interface GuideDispatch {
  id: number
  group_no: string
  guide_name: string
  guide_phone: string
  route_name: string
  departure_date: string
  return_date: string
  tourist_count: number
  due_date: string
  status: DispatchStatus
  current_stage: DispatchStage
  expiry_status: ExpiryStatus
  created_by: number
  created_by_name: string
  created_at: string
  updated_at: string
}

export interface FieldError {
  field: string
  message: string
}

export interface ValidationErrorResponse {
  error: string
  errors: FieldError[]
}

export interface DispatchInfo {
  id: number
  dispatch_id: number
  guide_id_card: string
  guide_license_no: string
  dispatch_date: string
  dispatch_remark: string
}

export interface ItineraryConfirmation {
  id: number
  dispatch_id: number
  confirmation_date: string
  confirmed_by: string
  confirmation_remark: string
  is_confirmed: boolean
}

export interface PostEvaluation {
  id: number
  dispatch_id: number
  evaluation_score: number
  evaluation_content: string
  evaluator: string
  evaluation_date: string
}

export interface DispatchDetailResponse {
  guide_dispatch: GuideDispatch
  dispatch_info: DispatchInfo | null
  itinerary_confirmation: ItineraryConfirmation | null
  post_evaluation: PostEvaluation | null
  attachments: Attachment[]
  audit_trails: AuditTrail[]
}

export interface BatchResult {
  id: number
  success: boolean
  reason: string
}

export interface DispatchListParams {
  page: number
  page_size: number
  status?: DispatchStatus
  expiry_status?: ExpiryStatus
  guide_name?: string
  group_no?: string
  date_from?: string
  date_to?: string
}

export interface DispatchListResponse {
  data: GuideDispatch[]
  total: number
  page: number
  page_size: number
}

export interface StatsData {
  total: number
  pending_correction: number
  under_review: number
  completed: number
  normal: number
  approaching: number
  overdue: number
}

export interface LoginForm {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  user: User
}
