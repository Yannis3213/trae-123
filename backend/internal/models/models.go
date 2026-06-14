package models

import "time"

type User struct {
	ID           int       `json:"id"`
	Username     string    `json:"username"`
	PasswordHash string    `json:"-"`
	RealName     string    `json:"real_name"`
	Role         string    `json:"role"`
	Department   string    `json:"department"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type InspectionOrder struct {
	ID                         int       `json:"id"`
	OrderNo                    string    `json:"order_no"`
	LineName                   string    `json:"line_name"`
	InspectionDate             string    `json:"inspection_date"`
	Inspector                  string    `json:"inspector"`
	Status                     string    `json:"status"`
	CurrentHandler             string    `json:"current_handler"`
	DueDate                    string    `json:"due_date"`
	Version                    int       `json:"version"`
	CreatedBy                  string    `json:"created_by"`
	CreatedAt                  time.Time `json:"created_at"`
	UpdatedAt                  time.Time `json:"updated_at"`
	InspectionMaterialCount    int       `json:"inspection_material_count"`
	ExceptionCount             int       `json:"exception_count"`
	RectificationEvidenceCount int       `json:"rectification_evidence_count"`
	ExceptionDeadline          *string   `json:"exception_deadline,omitempty"`
	RectificationDeadline      *string   `json:"rectification_deadline,omitempty"`
}

type InspectionRecord struct {
	ID                  int        `json:"id"`
	OrderID             int        `json:"order_id"`
	RecordType          string     `json:"record_type"`
	Content             string     `json:"content"`
	Location            *string    `json:"location,omitempty"`
	AbnormalType        *string    `json:"abnormal_type,omitempty"`
	AbnormalLevel       *string    `json:"abnormal_level,omitempty"`
	ReportedAt          *time.Time `json:"reported_at,omitempty"`
	RectificationResult *string    `json:"rectification_result,omitempty"`
	RectifiedAt         *time.Time `json:"rectified_at,omitempty"`
	Version             int        `json:"version"`
	CreatedBy           string     `json:"created_by"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type ExceptionCause struct {
	ID          int       `json:"id"`
	RecordID    int       `json:"record_id"`
	CauseType   string    `json:"cause_type"`
	Description string    `json:"description"`
	CreatedBy   string    `json:"created_by"`
	CreatedAt   time.Time `json:"created_at"`
}

type RectificationTracking struct {
	ID                int       `json:"id"`
	OrderID           int       `json:"order_id"`
	RecordID          int       `json:"record_id"`
	TrackingStep      string    `json:"tracking_step"`
	ActionDescription string    `json:"action_description"`
	Operator          string    `json:"operator"`
	OperateAt         time.Time `json:"operate_at"`
	EvidenceRequired  int       `json:"evidence_required"`
	EvidenceProvided  int       `json:"evidence_provided"`
	Status            string    `json:"status"`
	CreatedAt         time.Time `json:"created_at"`
}

type Attachment struct {
	ID           int       `json:"id"`
	OrderID      *int      `json:"order_id,omitempty"`
	RecordID     *int      `json:"record_id,omitempty"`
	TrackingID   *int      `json:"tracking_id,omitempty"`
	FileName     string    `json:"file_name"`
	FilePath     string    `json:"file_path"`
	FileType     string    `json:"file_type"`
	FileSize     int       `json:"file_size"`
	EvidenceType *string   `json:"evidence_type,omitempty"`
	UploadedBy   string    `json:"uploaded_by"`
	UploadedAt   time.Time `json:"uploaded_at"`
}

type ProcessingRecord struct {
	ID         int       `json:"id"`
	OrderID    int       `json:"order_id"`
	Action     string    `json:"action"`
	FromStatus *string   `json:"from_status,omitempty"`
	ToStatus   *string   `json:"to_status,omitempty"`
	Operator   string    `json:"operator"`
	OperateAt  time.Time `json:"operate_at"`
	Remark     *string   `json:"remark,omitempty"`
	Version    int       `json:"version"`
}

type AuditNote struct {
	ID       int       `json:"id"`
	OrderID  int       `json:"order_id"`
	NoteType string    `json:"note_type"`
	Content  string    `json:"content"`
	NotedBy  string    `json:"noted_by"`
	NotedAt  time.Time `json:"noted_at"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type ErrorResponse struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Details string `json:"details,omitempty"`
}

type OrderListQuery struct {
	Status   string `query:"status"`
	Handler  string `query:"handler"`
	Page     int    `query:"page"`
	PageSize int    `query:"page_size"`
}

type OrderListResponse struct {
	Total int64             `json:"total"`
	List  []InspectionOrder `json:"list"`
}

type OrderDetailResponse struct {
	Order             InspectionOrder         `json:"order"`
	Records           []InspectionRecord      `json:"records"`
	ExceptionCauses   []ExceptionCause        `json:"exception_causes"`
	Trackings         []RectificationTracking `json:"trackings"`
	Attachments       []Attachment            `json:"attachments"`
	ProcessingRecords []ProcessingRecord      `json:"processing_records"`
	AuditNotes        []AuditNote             `json:"audit_notes"`
}

type OrderCreateRequest struct {
	LineName       string `json:"line_name"`
	InspectionDate string `json:"inspection_date"`
	Inspector      string `json:"inspector"`
	DueDate        string `json:"due_date"`
}

type OrderUpdateRequest struct {
	ID             int    `json:"id"`
	Version        int    `json:"version"`
	LineName       string `json:"line_name"`
	InspectionDate string `json:"inspection_date"`
	Inspector      string `json:"inspector"`
	DueDate        string `json:"due_date"`
}

type OrderActionRequest struct {
	ID      int    `json:"id"`
	Version int    `json:"version"`
	Action  string `json:"action"`
	Remark  string `json:"remark,omitempty"`
}

type BatchActionItem struct {
	ID      int `json:"id"`
	Version int `json:"version"`
}

type BatchActionRequest struct {
	Items  []BatchActionItem `json:"items"`
	Action string            `json:"action"`
	Remark string            `json:"remark,omitempty"`
}

type BatchResultItem struct {
	ID      int    `json:"id"`
	Success bool   `json:"success"`
	Message string `json:"message,omitempty"`
	Code    string `json:"code,omitempty"`
}

type BatchActionResponse struct {
	Results      []BatchResultItem `json:"results"`
	SuccessCount int               `json:"success_count"`
	FailCount    int               `json:"fail_count"`
}

type RecordCreateRequest struct {
	OrderID       int    `json:"order_id"`
	RecordType    string `json:"record_type"`
	Content       string `json:"content"`
	Location      string `json:"location,omitempty"`
	AbnormalType  string `json:"abnormal_type,omitempty"`
	AbnormalLevel string `json:"abnormal_level,omitempty"`
}

type ExceptionCauseCreateRequest struct {
	OrderID     int    `json:"order_id"`
	RecordID    int    `json:"record_id"`
	CauseType   string `json:"cause_type"`
	Description string `json:"description"`
}

type RectificationTrackingCreateRequest struct {
	OrderID           int    `json:"order_id"`
	RecordID          int    `json:"record_id"`
	TrackingStep      string `json:"tracking_step"`
	ActionDescription string `json:"action_description"`
	EvidenceRequired  int    `json:"evidence_required"`
}

type AttachmentCreateRequest struct {
	OrderID      int    `json:"order_id"`
	RecordID     int    `json:"record_id,omitempty"`
	TrackingID   int    `json:"tracking_id,omitempty"`
	FileName     string `json:"file_name"`
	FilePath     string `json:"file_path"`
	FileType     string `json:"file_type"`
	FileSize     int    `json:"file_size"`
	EvidenceType string `json:"evidence_type,omitempty"`
}

type StatisticsResponse struct {
	ToConfirm int64 `json:"to_confirm"`
	Abnormal  int64 `json:"abnormal"`
	Rechecked int64 `json:"rechecked"`
	Normal    int64 `json:"normal"`
	NearDue   int64 `json:"near_due"`
	Overdue   int64 `json:"overdue"`
}

type DeadlineWarningItem struct {
	ID             int    `json:"id"`
	OrderNo        string `json:"order_no"`
	LineName       string `json:"line_name"`
	Status         string `json:"status"`
	DueDate        string `json:"due_date"`
	WarningLevel   string `json:"warning_level"`
	CurrentHandler string `json:"current_handler"`
	DaysRemaining  int    `json:"days_remaining"`
}
