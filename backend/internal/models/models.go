package models

import "time"

type UserRole string

const (
	RoleWindowClerk   UserRole = "window_clerk"
	RoleApprovalClerk UserRole = "approval_clerk"
	RoleHallLeader    UserRole = "hall_leader"
)

type ComplaintStatus string

const (
	StatusPendingConfirm ComplaintStatus = "待确认"
	StatusException      ComplaintStatus = "异常"
	StatusRechecked      ComplaintStatus = "已复查"
	StatusProcessing     ComplaintStatus = "办理中"
	StatusTransferred    ComplaintStatus = "已转办"
	StatusReplied        ComplaintStatus = "已回复"
	StatusClosed         ComplaintStatus = "已销项"
)

type BusinessLine string

const (
	LinePublicComplaint  BusinessLine = "群众投诉"
	LineDeptTransfer     BusinessLine = "科室转办"
	LineReplySettlement  BusinessLine = "回复销项"
)

type ExceptionType string

const (
	ExceptionMissingEvidence ExceptionType = "缺证据"
	ExceptionOverdue         ExceptionType = "逾期"
	ExceptionReturnAmend     ExceptionType = "退回补正"
	ExceptionStatusConflict  ExceptionType = "状态冲突"
)

type User struct {
	ID       int64     `json:"id"`
	Username string    `json:"username"`
	Password string    `json:"-"`
	RealName string    `json:"real_name"`
	Role     UserRole  `json:"role"`
	RoleName string    `json:"role_name"`
	CreatedAt time.Time `json:"created_at"`
}

type ImportBatch struct {
	ID             int64     `json:"id"`
	BatchNo        string    `json:"batch_no"`
	Source         string    `json:"source"`
	ImportUser     string    `json:"import_user"`
	TotalCount     int       `json:"total_count"`
	SuccessCount   int       `json:"success_count"`
	DuplicateCount int       `json:"duplicate_count"`
	DiffCount      int       `json:"diff_count"`
	FailedCount    int       `json:"failed_count"`
	Remark         string    `json:"remark"`
	CreatedAt      time.Time `json:"created_at"`
}

type Complaint struct {
	ID                 int64           `json:"id"`
	ComplaintNo        string          `json:"complaint_no"`
	Title              string          `json:"title"`
	Content            string          `json:"content"`
	BusinessLine       BusinessLine    `json:"business_line"`
	Status             ComplaintStatus `json:"status"`
	ComplainantName    string          `json:"complainant_name"`
	ComplainantPhone   string          `json:"complainant_phone"`
	ComplainantAddress string          `json:"complainant_address"`
	Source             string          `json:"source"`
	BatchID            int64           `json:"batch_id,omitempty"`
	BatchNo            string          `json:"batch_no,omitempty"`
	Department         string          `json:"department"`
	Assignee           string          `json:"assignee"`
	ReplyContent       string          `json:"reply_content,omitempty"`
	Deadline           time.Time       `json:"deadline"`
	IsOverdue          bool            `json:"is_overdue"`
	IsDuplicate        bool            `json:"is_duplicate"`
	ParentComplaintNo  string          `json:"parent_complaint_no,omitempty"`
	DiffInfo           string          `json:"diff_info,omitempty"`
	CurrentHandler     string          `json:"current_handler"`
	Remark             string          `json:"remark,omitempty"`
	CreatedAt          time.Time       `json:"created_at"`
	UpdatedAt          time.Time       `json:"updated_at"`
}

type Attachment struct {
	ID           int64     `json:"id"`
	ComplaintID  int64     `json:"complaint_id"`
	FileName     string    `json:"file_name"`
	FileType     string    `json:"file_type"`
	FileSize     int64     `json:"file_size"`
	UploadedBy   string    `json:"uploaded_by"`
	CreatedAt    time.Time `json:"created_at"`
}

type ProcessRecord struct {
	ID            int64           `json:"id"`
	ComplaintID   int64           `json:"complaint_id"`
	BusinessLine  BusinessLine    `json:"business_line"`
	Action        string          `json:"action"`
	FromStatus    ComplaintStatus `json:"from_status"`
	ToStatus      ComplaintStatus `json:"to_status"`
	Operator      string          `json:"operator"`
	OperatorRole  string          `json:"operator_role"`
	Remark        string          `json:"remark"`
	CreatedAt     time.Time       `json:"created_at"`
}

type AuditRemark struct {
	ID             int64           `json:"id"`
	ComplaintID    int64           `json:"complaint_id"`
	AuditStatus    ComplaintStatus `json:"audit_status"`
	AuditContent   string          `json:"audit_content"`
	Auditor        string          `json:"auditor"`
	AuditorRole    string          `json:"auditor_role"`
	IsKeyTrack     bool            `json:"is_key_track"`
	CreatedAt      time.Time       `json:"created_at"`
}

type ExceptionReason struct {
	ID             int64           `json:"id"`
	ComplaintID    int64           `json:"complaint_id"`
	ExceptionType  ExceptionType   `json:"exception_type"`
	Description    string          `json:"description"`
	DetectedBy     string          `json:"detected_by"`
	IsResolved     bool            `json:"is_resolved"`
	ResolutionNote string          `json:"resolution_note,omitempty"`
	ResolvedBy     string          `json:"resolved_by,omitempty"`
	ResolvedAt     *time.Time      `json:"resolved_at,omitempty"`
	CreatedAt      time.Time       `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  *User  `json:"user"`
}

type ComplaintListQuery struct {
	Page          int             `form:"page,default=1"`
	PageSize      int             `form:"page_size,default=20"`
	BusinessLine  BusinessLine    `form:"business_line"`
	Status        ComplaintStatus `form:"status"`
	Keyword       string          `form:"keyword"`
	Department    string          `form:"department"`
	IsException   *bool           `form:"is_exception"`
}

type ComplaintListResponse struct {
	Total int64        `json:"total"`
	List  []Complaint  `json:"list"`
}

type ImportRecord struct {
	LineNo             int    `json:"line_no"`
	ComplaintNo        string `json:"complaint_no"`
	Title              string `json:"title"`
	Content            string `json:"content"`
	BusinessLine       string `json:"business_line"`
	ComplainantName    string `json:"complainant_name"`
	ComplainantPhone   string `json:"complainant_phone"`
	ComplainantAddress string `json:"complainant_address"`
	Source             string `json:"source"`
	Department         string `json:"department"`
	DaysLimit          int    `json:"days_limit"`
}

type ImportResult struct {
	BatchNo        string         `json:"batch_no"`
	Source         string         `json:"source"`
	TotalCount     int            `json:"total_count"`
	SuccessCount   int            `json:"success_count"`
	DuplicateCount int            `json:"duplicate_count"`
	DiffCount      int            `json:"diff_count"`
	FailedCount    int            `json:"failed_count"`
	Details        []ImportDetail `json:"details"`
}

type ImportDetail struct {
	LineNo          int    `json:"line_no"`
	ComplaintNo     string `json:"complaint_no"`
	Status          string `json:"status"`
	Reason          string `json:"reason"`
	IsDuplicate     bool   `json:"is_duplicate"`
	HasDiff         bool   `json:"has_diff"`
	DiffDescription string `json:"diff_description,omitempty"`
}

type StatusUpdateRequest struct {
	FromStatus    ComplaintStatus `json:"from_status" binding:"required"`
	TargetStatus  ComplaintStatus `json:"target_status" binding:"required"`
	Action        string          `json:"action"`
	Remark        string          `json:"remark"`
	Operator      string          `json:"operator" binding:"required"`
	OperatorRole  string          `json:"operator_role" binding:"required"`
	ExceptionType ExceptionType   `json:"exception_type"`
	ExceptionDesc string          `json:"exception_desc"`
}
