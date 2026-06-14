package models

import (
	"time"

	"first-inspection-system/config"
)

type User struct {
	ID       string      `json:"id"`
	Username string      `json:"username"`
	Password string      `json:"-"`
	RealName string      `json:"real_name"`
	Role     config.Role `json:"role"`
	CreateAt time.Time   `json:"create_at"`
}

type Attachment struct {
	ID           string    `json:"id"`
	InspectionID string    `json:"inspection_id"`
	FileName     string    `json:"file_name"`
	FileType     string    `json:"file_type"`
	FileSize     int64     `json:"file_size"`
	FileURL      string    `json:"file_url"`
	UploadedBy   string    `json:"uploaded_by"`
	UploadedAt   time.Time `json:"uploaded_at"`
	EvidenceType string    `json:"evidence_type"`
}

type ExceptionReason struct {
	ID           string    `json:"id"`
	InspectionID string    `json:"inspection_id"`
	ReasonCode   string    `json:"reason_code"`
	ReasonDesc   string    `json:"reason_desc"`
	Category     string    `json:"category"`
	ReportedBy   string    `json:"reported_by"`
	ReportedAt   time.Time `json:"reported_at"`
	Resolved     bool      `json:"resolved"`
	ResolvedBy   string    `json:"resolved_by,omitempty"`
	ResolvedAt   time.Time `json:"resolved_at,omitempty"`
}

type AuditRemark struct {
	ID           string    `json:"id"`
	InspectionID string    `json:"inspection_id"`
	Remark       string    `json:"remark"`
	OperatorID   string    `json:"operator_id"`
	OperatorName string    `json:"operator_name"`
	CreateAt     time.Time `json:"create_at"`
}

type ProcessRecord struct {
	ID             string                  `json:"id"`
	InspectionID   string                  `json:"inspection_id"`
	Action         string                  `json:"action"`
	FromStatus     config.InspectionStatus `json:"from_status"`
	ToStatus       config.InspectionStatus `json:"to_status"`
	OperatorID     string                  `json:"operator_id"`
	OperatorName   string                  `json:"operator_name"`
	OperatorRole   config.Role             `json:"operator_role"`
	ProcessOpinion string                  `json:"process_opinion"`
	Deadline       *time.Time              `json:"deadline,omitempty"`
	HandlerID      string                  `json:"handler_id,omitempty"`
	HandlerName    string                  `json:"handler_name,omitempty"`
	CreateAt       time.Time               `json:"create_at"`
	ExceptionFlag  bool                    `json:"exception_flag"`
	ExceptionDesc  string                  `json:"exception_desc,omitempty"`
}

type FirstInspection struct {
	ID                string                  `json:"id"`
	InspectionNo      string                  `json:"inspection_no"`
	MaterialCode      string                  `json:"material_code"`
	MaterialName      string                  `json:"material_name"`
	Spec              string                  `json:"spec"`
	BatchNo           string                  `json:"batch_no"`
	Quantity          int                     `json:"quantity"`
	ProductionLine    string                  `json:"production_line"`
	WorkOrderNo       string                  `json:"work_order_no"`
	Status            config.InspectionStatus `json:"status"`
	CurrentHandlerID  string                  `json:"current_handler_id,omitempty"`
	CurrentHandler    string                  `json:"current_handler,omitempty"`
	InitiatorID       string                  `json:"initiator_id"`
	InitiatorName     string                  `json:"initiator_name"`
	InitiateTime      time.Time               `json:"initiate_time"`
	Deadline          time.Time               `json:"deadline"`
	WarningLevel      config.WarningLevel     `json:"warning_level"`
	Version           int                     `json:"version"`
	InspectionResult  string                  `json:"inspection_result,omitempty"`
	DefectDescription string                  `json:"defect_description,omitempty"`
	IsArchived        bool                    `json:"is_archived"`
	ArchivedAt        *time.Time              `json:"archived_at,omitempty"`
	CreateAt          time.Time               `json:"create_at"`
	UpdateAt          time.Time               `json:"update_at"`

	Attachments    []Attachment      `json:"attachments,omitempty"`
	Exceptions     []ExceptionReason `json:"exceptions,omitempty"`
	AuditRemarks   []AuditRemark     `json:"audit_remarks,omitempty"`
	ProcessRecords []ProcessRecord   `json:"process_records,omitempty"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type ApiResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

type PaginationResult struct {
	Total int64       `json:"total"`
	List  interface{} `json:"list"`
	Page  int         `json:"page"`
	Size  int         `json:"size"`
}

type ProcessRequest struct {
	InspectionID   string   `json:"inspection_id"`
	Action         string   `json:"action"`
	ProcessOpinion string   `json:"process_opinion"`
	AuditRemark    string   `json:"audit_remark"`
	HandlerID      string   `json:"handler_id,omitempty"`
	Deadline       string   `json:"deadline,omitempty"`
	ExceptionDesc  string   `json:"exception_desc,omitempty"`
	ExceptionCodes []string `json:"exception_codes,omitempty"`
	EvidenceIDs    []string `json:"evidence_ids,omitempty"`
	Version        int      `json:"version"`
}

type BatchProcessRequest struct {
	Items             []ProcessRequest `json:"items"`
	Action            string           `json:"action"`
	CommonOp          string           `json:"common_opinion,omitempty"`
	CommonAuditRemark string           `json:"common_audit_remark,omitempty"`
}

type BatchProcessResultItem struct {
	InspectionID   string                  `json:"inspection_id"`
	InspectionNo   string                  `json:"inspection_no"`
	Success        bool                    `json:"success"`
	Message        string                  `json:"message"`
	ErrorCode      string                  `json:"error_code,omitempty"`
	ErrorCategory  string                  `json:"error_category,omitempty"`
	Status         config.InspectionStatus `json:"status,omitempty"`
	CurrentHandler string                  `json:"current_handler,omitempty"`
	Version        int                     `json:"version,omitempty"`
}

type BatchProcessResult struct {
	SuccessCount int                      `json:"success_count"`
	FailCount    int                      `json:"fail_count"`
	Items        []BatchProcessResultItem `json:"items"`
}

type InspectionListQuery struct {
	Status         string `json:"status" url:"status"`
	Keyword        string `json:"keyword" url:"keyword"`
	WarningLevel   string `json:"warning_level" url:"warning_level"`
	MaterialCode   string `json:"material_code" url:"material_code"`
	ProductionLine string `json:"production_line" url:"production_line"`
	InitiatorID    string `json:"initiator_id" url:"initiator_id"`
	HandlerID      string `json:"handler_id" url:"handler_id"`
	StartDate      string `json:"start_date" url:"start_date"`
	EndDate        string `json:"end_date" url:"end_date"`
	Scope          string `json:"scope" url:"scope"`
	Page           int    `json:"page" url:"page"`
	Size           int    `json:"size" url:"size"`
}
