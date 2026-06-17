package models

import "time"

type User struct {
	ID           int    `json:"id"`
	Username     string `json:"username"`
	PasswordHash string `json:"-"`
	Role         string `json:"role"`
	Name         string `json:"name"`
	StationID    int    `json:"station_id"`
}

type Station struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
	Code string `json:"code"`
}

type SparePartRequisition struct {
	ID            int       `json:"id"`
	RequisitionNo string    `json:"requisition_no"`
	StationID     int       `json:"station_id"`
	ApplicantID   int       `json:"applicant_id"`
	Status        string    `json:"status"`
	SparePartName string    `json:"spare_part_name"`
	SparePartCode string    `json:"spare_part_code"`
	Quantity      int       `json:"quantity"`
	Purpose       string    `json:"purpose"`
	Urgency       string    `json:"urgency"`
	Scenario      string    `json:"scenario"`
	Remark        string    `json:"remark,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
	CanAction     []string  `json:"can_action,omitempty"`
	ApplicantName string    `json:"applicant,omitempty"`
	StationName   string    `json:"station,omitempty"`
}

type RequisitionAttachment struct {
	ID            int       `json:"id"`
	RequisitionID int       `json:"requisition_id"`
	Filename      string    `json:"filename"`
	FilePath      string    `json:"file_path"`
	UploadedBy    int       `json:"uploaded_by"`
	UploadedAt    time.Time `json:"uploaded_at"`
}

type RequisitionTrack struct {
	ID            int       `json:"id"`
	RequisitionID int       `json:"requisition_id"`
	Action        string    `json:"action"`
	ActorID       int       `json:"actor_id"`
	ActorRole     string    `json:"actor_role"`
	Remark        string    `json:"remark"`
	CreatedAt     time.Time `json:"created_at"`
	ActorName     string    `json:"operator,omitempty"`
}

type ImportRecord struct {
	ID           int       `json:"id"`
	BatchNo      string    `json:"batch_no"`
	Mode         string    `json:"mode"`
	TotalCount   int       `json:"total"`
	SuccessCount int       `json:"success"`
	FailCount    int       `json:"fail"`
	SkipCount    int       `json:"skip"`
	Status       string    `json:"status"`
	CreatedAt    time.Time `json:"created_at"`
}

type ImportRetryRecord struct {
	ID             int        `json:"id"`
	ImportRecordID int        `json:"import_id"`
	RowData        string     `json:"data"`
	ErrorMessage   string     `json:"error"`
	RetryCount     int        `json:"retry_count"`
	LastRetryAt    *time.Time `json:"last_retry_at"`
	Status         string     `json:"status"`
	Retried        bool       `json:"retried"`
}

type ImportAuditLog struct {
	ID             int       `json:"id"`
	ImportRecordID int       `json:"import_id"`
	RequisitionID  int       `json:"requisition_id"`
	RequisitionNo  string    `json:"requisition_no"`
	Action         string    `json:"action"`
	Detail         string    `json:"detail"`
	ActorID        int       `json:"actor_id"`
	CreatedAt      time.Time `json:"created_at"`
}

type SparePartApplication struct {
	ID             int       `json:"id"`
	StationID      int       `json:"station_id"`
	RequisitionNo  string    `json:"requisition_no"`
	PartName       string    `json:"part_name"`
	Quantity       int       `json:"quantity"`
	Status         string    `json:"status"`
	CreatedAt      time.Time `json:"created_at"`
}

type MaintenanceUsage struct {
	ID             int       `json:"id"`
	StationID      int       `json:"station_id"`
	RequisitionNo  string    `json:"requisition_no"`
	PartName       string    `json:"part_name"`
	Quantity       int       `json:"quantity"`
	Equipment      string    `json:"equipment"`
	CreatedAt      time.Time `json:"created_at"`
}

type InventoryWriteback struct {
	ID              int       `json:"id"`
	StationID       int       `json:"station_id"`
	RequisitionNo   string    `json:"requisition_no"`
	PartName        string    `json:"part_name"`
	QuantityChange  int       `json:"quantity_change"`
	Reason          string    `json:"reason"`
	CreatedAt       time.Time `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type ActionRequest struct {
	Action string `json:"action"`
	Remark string `json:"remark"`
}

type CorrectionRequest struct {
	SparePartName string `json:"spare_part_name"`
	SparePartCode string `json:"spare_part_code"`
	Quantity      int    `json:"quantity"`
	Purpose       string `json:"purpose"`
	Urgency       string `json:"urgency"`
	Scenario      string `json:"scenario"`
	Remark        string `json:"remark"`
}

type BatchImportRequest struct {
	Mode  string                     `json:"mode"`
	Items []SparePartRequisitionInput `json:"items"`
}

type SparePartRequisitionInput struct {
	RequisitionNo string `json:"requisition_no"`
	StationID     int    `json:"station_id"`
	ApplicantID   int    `json:"applicant_id"`
	SparePartName string `json:"spare_part_name"`
	SparePartCode string `json:"spare_part_code"`
	Quantity      int    `json:"quantity"`
	Purpose       string `json:"purpose"`
	Urgency       string `json:"urgency"`
	Scenario      string `json:"scenario"`
}

type BatchImportResult struct {
	BatchNo      string `json:"batch_no"`
	TotalCount   int    `json:"total"`
	SuccessCount int    `json:"success"`
	FailCount    int    `json:"fail"`
	SkipCount    int    `json:"skip"`
}

type StatsResponse struct {
	Total             int `json:"total"`
	PendingCorrection int `json:"pending_correction"`
	UnderReview       int `json:"under_review"`
	Completed         int `json:"completed"`
	Rejected          int `json:"rejected"`
	Normal            int `json:"normal"`
	OutOfStock        int `json:"out_of_stock"`
	Timeout           int `json:"timeout"`
	Returned          int `json:"returned"`
	Conflict          int `json:"conflict"`
}

type StatsBreakdown struct {
	Station  string `json:"station"`
	Normal   int    `json:"normal"`
	Urgent   int    `json:"urgent"`
	Critical int    `json:"critical"`
	Total    int    `json:"total"`
}

func ComputeCanAction(status string, role string) []string {
	var actions []string
	switch role {
	case "site_duty_officer":
		if status == "pending_correction" {
			actions = append(actions, "submit", "correct")
		}
	case "ops_engineer":
		if status == "under_review" {
			actions = append(actions, "process", "reject", "request_correction")
		}
	case "ops_manager":
		if status == "completed" {
			actions = append(actions, "review", "reject")
		}
	}
	return actions
}
