package models

type User struct {
	ID        int    `json:"id"`
	Username  string `json:"username"`
	RealName  string `json:"real_name"`
	Role      string `json:"role"`
	CreatedAt string `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type SentimentClue struct {
	ID             int    `json:"id"`
	ClueNo         string `json:"clue_no"`
	Title          string `json:"title"`
	SourcePlatform string `json:"source_platform"`
	SourceURL      string `json:"source_url"`
	Summary        string `json:"summary"`
	ClueStatus     string `json:"clue_status"`
	ReportedBy     int    `json:"reported_by"`
	ReportedByName string `json:"reported_by_name"`
	ReportedAt     string `json:"reported_at"`
	CreatedAt      string `json:"created_at"`
}

type CreateClueRequest struct {
	Title          string `json:"title" binding:"required"`
	SourcePlatform string `json:"source_platform" binding:"required"`
	SourceURL      string `json:"source_url"`
	Summary        string `json:"summary" binding:"required"`
}

type RiskJudgment struct {
	ID                 int    `json:"id"`
	JudgmentNo         string `json:"judgment_no"`
	ClueID             int    `json:"clue_id"`
	ClueTitle          string `json:"clue_title"`
	RiskLevel          string `json:"risk_level"`
	InvolvedDepartment string `json:"involved_department"`
	ImpactScope        string `json:"impact_scope"`
	JudgmentOpinion    string `json:"judgment_opinion"`
	JudgmentStatus     string `json:"judgment_status"`
	JudgedBy           int    `json:"judged_by"`
	JudgedByName       string `json:"judged_by_name"`
	JudgedAt           string `json:"judged_at"`
	CreatedAt          string `json:"created_at"`
}

type CreateJudgmentRequest struct {
	ClueID             int    `json:"clue_id" binding:"required"`
	RiskLevel          string `json:"risk_level" binding:"required"`
	InvolvedDepartment string `json:"involved_department"`
	ImpactScope        string `json:"impact_scope" binding:"required"`
	JudgmentOpinion    string `json:"judgment_opinion" binding:"required"`
}

type DisposalForm struct {
	ID                int    `json:"id"`
	FormNo            string `json:"form_no"`
	ClueID            int    `json:"clue_id"`
	ClueTitle         string `json:"clue_title"`
	JudgmentID        int    `json:"judgment_id"`
	Title             string `json:"title"`
	RiskLevel         string `json:"risk_level"`
	ResponsiblePerson string `json:"responsible_person"`
	Deadline          string `json:"deadline"`
	DisposalStatus    string `json:"disposal_status"`
	DisposalPlan      string `json:"disposal_plan"`
	DisposalResult    string `json:"disposal_result"`
	EvidenceLinks     string `json:"evidence_links"`
	AbnormalReason    string `json:"abnormal_reason"`
	IsMonthEndQueue   int    `json:"is_month_end_queue"`
	RegisteredBy      int    `json:"registered_by"`
	RegisteredByName  string `json:"registered_by_name"`
	RegisteredAt      string `json:"registered_at"`
	ProcessedBy       int    `json:"processed_by"`
	ProcessedByName   string `json:"processed_by_name"`
	ProcessedAt       string `json:"processed_at"`
	ReviewedBy        int    `json:"reviewed_by"`
	ReviewedByName    string `json:"reviewed_by_name"`
	ReviewedAt        string `json:"reviewed_at"`
	ArchivedAt        string `json:"archived_at"`
	CreatedAt         string `json:"created_at"`
}

type CreateDisposalRequest struct {
	ClueID            int    `json:"clue_id"`
	JudgmentID        int    `json:"judgment_id"`
	Title             string `json:"title" binding:"required"`
	RiskLevel         string `json:"risk_level" binding:"required"`
	ResponsiblePerson string `json:"responsible_person" binding:"required"`
	Deadline          string `json:"deadline" binding:"required"`
	DisposalPlan      string `json:"disposal_plan" binding:"required"`
	IsMonthEndQueue   int    `json:"is_month_end_queue"`
}

type ProcessDisposalRequest struct {
	FormID         int    `json:"form_id" binding:"required"`
	Action         string `json:"action" binding:"required"`
	DisposalResult string `json:"disposal_result"`
	EvidenceLinks  string `json:"evidence_links"`
	Remark         string `json:"remark"`
	AbnormalReason string `json:"abnormal_reason"`
	ReasonType     string `json:"reason_type"`
	ReasonDetail   string `json:"reason_detail"`
	SourcePage     string `json:"source_page"`
}

type BatchOperationRequest struct {
	FormIDs    []int  `json:"form_ids" binding:"required"`
	Action     string `json:"action" binding:"required"`
	Remark     string `json:"remark"`
	SourcePage string `json:"source_page"`
}

type AuditTrail struct {
	ID           int    `json:"id"`
	FormID       int    `json:"form_id"`
	RelatedType  string `json:"related_type"`
	RelatedID    int    `json:"related_id"`
	Operation    string `json:"operation"`
	OldValue     string `json:"old_value"`
	NewValue     string `json:"new_value"`
	StatusFrom   string `json:"status_from"`
	StatusTo     string `json:"status_to"`
	OperatorID   int    `json:"operator_id"`
	OperatorName string `json:"operator_name"`
	OperatorRole string `json:"operator_role"`
	Remark       string `json:"remark"`
	SourcePage   string `json:"source_page"`
	CreatedAt    string `json:"created_at"`
}

type ProcessingRecord struct {
	ID              int    `json:"id"`
	FormID          int    `json:"form_id"`
	Action          string `json:"action"`
	ActionDetail    string `json:"action_detail"`
	ProcessedBy     int    `json:"processed_by"`
	ProcessedByName string `json:"processed_by_name"`
	ProcessedAt     string `json:"processed_at"`
	FromStatus      string `json:"from_status"`
	ToStatus        string `json:"to_status"`
}

type AbnormalReasonRecord struct {
	ID             int    `json:"id"`
	FormID         int    `json:"form_id"`
	ReasonType     string `json:"reason_type"`
	ReasonDetail   string `json:"reason_detail"`
	ReportedBy     int    `json:"reported_by"`
	ReportedByName string `json:"reported_by_name"`
	ReportedAt     string `json:"reported_at"`
	Resolution     string `json:"resolution"`
	ResolvedAt     string `json:"resolved_at"`
}

type AuditRemark struct {
	ID             int    `json:"id"`
	FormID         int    `json:"form_id"`
	Remark         string `json:"remark"`
	RemarkedBy     int    `json:"remarked_by"`
	RemarkedByName string `json:"remarked_by_name"`
	RemarkedAt     string `json:"remarked_at"`
}

type Attachment struct {
	ID             int    `json:"id"`
	FormID         int    `json:"form_id"`
	RelatedType    string `json:"related_type"`
	RelatedID      int    `json:"related_id"`
	FileName       string `json:"file_name"`
	FilePath       string `json:"file_path"`
	FileSize       int64  `json:"file_size"`
	FileType       string `json:"file_type"`
	UploadedBy     int    `json:"uploaded_by"`
	UploadedByName string `json:"uploaded_by_name"`
	CreatedAt      string `json:"created_at"`
}

type StatsResponse struct {
	TotalForms         int `json:"total_forms"`
	DraftCount         int `json:"draft_count"`
	SubmittedCount     int `json:"submitted_count"`
	ProcessingCount    int `json:"processing_count"`
	CompletedCount     int `json:"completed_count"`
	ArchivedCount      int `json:"archived_count"`
	AbnormalCount      int `json:"abnormal_count"`
	HighRiskCount      int `json:"high_risk_count"`
	CriticalRiskCount  int `json:"critical_risk_count"`
	MonthEndQueueCount int `json:"month_end_queue_count"`
	OverdueCount       int `json:"overdue_count"`
}

type MonthEndQueueItem struct {
	FormID            int    `json:"form_id"`
	FormNo            string `json:"form_no"`
	Title             string `json:"title"`
	RiskLevel         string `json:"risk_level"`
	ResponsiblePerson string `json:"responsible_person"`
	Deadline          string `json:"deadline"`
	DisposalStatus    string `json:"disposal_status"`
	IsOverdue         bool   `json:"is_overdue"`
	DaysRemaining     int    `json:"days_remaining"`
}
