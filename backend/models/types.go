package models

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Role     string `json:"role"`
	Name     string `json:"name"`
	Store    string `json:"store,omitempty"`
	Region   string `json:"region,omitempty"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	User  User   `json:"user"`
	Token string `json:"token"`
}

type ColdchainForm struct {
	ID             string  `json:"id"`
	BatchNo        string  `json:"batch_no,omitempty"`
	FormNo         string  `json:"form_no"`
	Store          string  `json:"store"`
	InspectionDate string  `json:"inspection_date"`
	DrugName       string  `json:"drug_name"`
	DrugBatch      string  `json:"drug_batch"`
	Temperature    float64 `json:"temperature"`
	Humidity       float64 `json:"humidity,omitempty"`
	Status         string  `json:"status"`
	CurrentHandler string  `json:"current_handler"`
	NextHandler    string  `json:"next_handler,omitempty"`
	CurrentHandlerName string `json:"current_handler_name,omitempty"`
	NextHandlerName    string `json:"next_handler_name,omitempty"`
	IsOverdue      int     `json:"is_overdue"`
	IsAbnormal     int     `json:"is_abnormal"`
	AbnormalReason string  `json:"abnormal_reason,omitempty"`
	ExceptionNote  string  `json:"exception_note,omitempty"`
	ImportBatchID  string  `json:"import_batch_id,omitempty"`
	CreatedAt      string  `json:"created_at"`
	UpdatedAt      string  `json:"updated_at"`
	DeadlineAt     string  `json:"deadline_at,omitempty"`
}

type FormDetail struct {
	ColdchainForm
	Attachments    []Attachment     `json:"attachments"`
	ProcessRecords []ProcessRecord  `json:"process_records"`
	AuditNotes     []AuditNote      `json:"audit_notes"`
	Exceptions     []ExceptionReason `json:"exceptions"`
}

type Attachment struct {
	ID         string `json:"id"`
	FormID     string `json:"form_id"`
	FileName   string `json:"file_name"`
	FileType   string `json:"file_type"`
	FilePath   string `json:"file_path"`
	Category   string `json:"category"`
	UploadedBy string `json:"uploaded_by"`
	UploadedAt string `json:"uploaded_at"`
}

type ProcessRecord struct {
	ID           string `json:"id"`
	FormID       string `json:"form_id"`
	Action       string `json:"action"`
	FromStatus   string `json:"from_status"`
	ToStatus     string `json:"to_status"`
	Operator     string `json:"operator"`
	OperatorRole string `json:"operator_role"`
	OperatorName string `json:"operator_name,omitempty"`
	Remark       string `json:"remark,omitempty"`
	CreatedAt    string `json:"created_at"`
}

type AuditNote struct {
	ID         string `json:"id"`
	FormID     string `json:"form_id"`
	Note       string `json:"note"`
	Author     string `json:"author"`
	AuthorRole string `json:"author_role"`
	AuthorName string `json:"author_name,omitempty"`
	CreatedAt  string `json:"created_at"`
}

type ExceptionReason struct {
	ID          string `json:"id"`
	FormID      string `json:"form_id"`
	ReasonType  string `json:"reason_type"`
	Description string `json:"description"`
	ReportedBy  string `json:"reported_by"`
	Resolved    int    `json:"resolved"`
	CreatedAt   string `json:"created_at"`
}

type ImportBatch struct {
	ID           string `json:"id"`
	FileName     string `json:"file_name"`
	TotalCount   int    `json:"total_count"`
	SuccessCount int    `json:"success_count"`
	FailCount    int    `json:"fail_count"`
	ImportedBy   string `json:"imported_by"`
	CreatedAt    string `json:"created_at"`
}

type ImportError struct {
	ID          string `json:"id"`
	BatchID     string `json:"batch_id"`
	RowNo       int    `json:"row_no"`
	FormNo      string `json:"form_no,omitempty"`
	ErrorReason string `json:"error_reason"`
}

type ActionRequest struct {
	Action      string `json:"action"`
	Remark      string `json:"remark,omitempty"`
	NextHandler string `json:"next_handler,omitempty"`
}

type ApiError struct {
	Type    string `json:"type"`
	Message string `json:"message"`
}
