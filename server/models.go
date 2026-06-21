package main

import "time"

type User struct {
	ID          int    `json:"id"`
	Username    string `json:"username"`
	Password    string `json:"-"`
	Role        string `json:"role"`
	DisplayName string `json:"display_name"`
}

type ConfirmationForm struct {
	ID             int       `json:"id"`
	FormNo         string    `json:"form_no"`
	Title          string    `json:"title"`
	Version        int       `json:"version"`
	Status         string    `json:"status"`
	ConflictType   string    `json:"conflict_type"`
	ConflictReason string    `json:"conflict_reason"`
	CreatedBy      string    `json:"created_by"`
	CurrentHandler string    `json:"current_handler"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type FormEvidence struct {
	ID         int       `json:"id"`
	FormID     int       `json:"form_id"`
	FileName   string    `json:"file_name"`
	FilePath   string    `json:"file_path"`
	UploadedBy string    `json:"uploaded_by"`
	UploadedAt time.Time `json:"uploaded_at"`
}

type AuditTrail struct {
	ID              int       `json:"id"`
	FormID          int       `json:"form_id"`
	FormNo          string    `json:"form_no"`
	Action          string    `json:"action"`
	Operator        string    `json:"operator"`
	OperatorRole    string    `json:"operator_role"`
	FromStatus      string    `json:"from_status"`
	ToStatus        string    `json:"to_status"`
	EvidenceIDs     string    `json:"evidence_ids"`
	ExceptionReason string    `json:"exception_reason"`
	CreatedAt       time.Time `json:"created_at"`
}

type BatchImport struct {
	ID           int       `json:"id"`
	BatchNo      string    `json:"batch_no"`
	Total        int       `json:"total"`
	SuccessCount int       `json:"success_count"`
	FailCount    int       `json:"fail_count"`
	Status       string    `json:"status"`
	CreatedAt    time.Time `json:"created_at"`
}

type BatchImportItem struct {
	ID         int    `json:"id"`
	BatchID    int    `json:"batch_id"`
	FormNo     string `json:"form_no"`
	Title      string `json:"title"`
	Result     string `json:"result"`
	FailReason string `json:"fail_reason"`
	FailDetail string `json:"fail_detail"`
}

type LoginRequest struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

type LoginResponse struct {
	Token    string `json:"token"`
	Role     string `json:"role"`
	Username string `json:"username"`
}

type CreateFormRequest struct {
	FormNo string `json:"form_no" binding:"required"`
	Title  string `json:"title" binding:"required"`
}

type RectifyRequest struct {
	ExceptionReason string `json:"exception_reason"`
	EvidenceIDs     string `json:"evidence_ids"`
}

type ProcessRequest struct {
	ExceptionReason string `json:"exception_reason"`
	EvidenceIDs     string `json:"evidence_ids"`
	Reject          bool   `json:"reject"`
}

type ReviewRequest struct {
	ExceptionReason string `json:"exception_reason"`
	EvidenceIDs     string `json:"evidence_ids"`
	Reject          bool   `json:"reject"`
}

type BatchImportRequest struct {
	Items []BatchImportItemInput `json:"items" binding:"required"`
}

type BatchImportItemInput struct {
	FormNo string `json:"form_no" binding:"required"`
	Title  string `json:"title" binding:"required"`
}

type BatchAdvanceRequest struct {
	TargetStatus string `json:"target_status" binding:"required"`
}

type BatchAdvanceItem struct {
	FormNo        string `json:"form_no" binding:"required"`
	TargetStatus  string `json:"target_status" binding:"required"`
	EvidenceIDs   string `json:"evidence_ids"`
	ClientVersion string `json:"client_version"`
}

type BatchAdvanceRequestV2 struct {
	Items []BatchAdvanceItem `json:"items" binding:"required"`
}

type EvidenceUploadRequest struct {
	FileName string `json:"file_name" binding:"required"`
	FilePath string `json:"file_path" binding:"required"`
}

type StatsResponse struct {
	Draft           int `json:"draft"`
	PendingRectify  int `json:"pending_rectify"`
	Rectifying      int `json:"rectifying"`
	PendingProcess  int `json:"pending_process"`
	Processing      int `json:"processing"`
	PendingReview   int `json:"pending_review"`
	Reviewing       int `json:"reviewing"`
	Archived        int `json:"archived"`
	Rejected        int `json:"rejected"`
	Total           int `json:"total"`
}
