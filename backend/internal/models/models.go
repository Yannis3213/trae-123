package models

import "time"

const (
	StatusPending   = "pending"
	StatusApproved  = "approved"
	StatusSynced    = "synced"
	StatusReturned  = "returned"

	RolePersonnel = "personnel"
	RoleCompensation = "compensation"
	RoleHRBP = "hrbp"

	PriorityHigh   = "high"
	PriorityNormal = "normal"
	PriorityLow    = "low"

	TransferTypePromotion = "promotion"
	TransferTypeTransfer  = "transfer"
	TransferTypeSalary    = "salary"
	TransferTypeDemotion  = "demotion"
)

type Transfer struct {
	ID                   string    `json:"id"`
	BatchID              string    `json:"batchId,omitempty"`
	EmployeeID           string    `json:"employeeId"`
	EmployeeName         string    `json:"employeeName"`
	Department           string    `json:"department"`
	TransferType         string    `json:"transferType"`
	OldPosition          string    `json:"oldPosition,omitempty"`
	NewPosition          string    `json:"newPosition,omitempty"`
	OldSalary            float64   `json:"oldSalary,omitempty"`
	NewSalary            float64   `json:"newSalary,omitempty"`
	EffectiveDate        string    `json:"effectiveDate"`
	Deadline             string    `json:"deadline,omitempty"`
	Status               string    `json:"status"`
	Priority             string    `json:"priority"`
	ResponsiblePerson    string    `json:"responsiblePerson,omitempty"`
	CurrentHandler       string    `json:"currentHandler,omitempty"`
	ReturnReason         string    `json:"returnReason,omitempty"`
	CorrectionReason     string    `json:"correctionReason,omitempty"`
	PreviousHandlerResult string   `json:"previousHandlerResult,omitempty"`
	BudgetCheckResult    string    `json:"budgetCheckResult,omitempty"`
	SalaryAdjustmentRemark string   `json:"salaryAdjustmentRemark,omitempty"`
	ConfirmationRemark   string    `json:"confirmationRemark,omitempty"`
	Version              int       `json:"version"`
	CreatedAt            time.Time `json:"createdAt"`
	UpdatedAt            time.Time `json:"updatedAt"`
	Source               string    `json:"source,omitempty"`
	SourceBatchNo        string    `json:"sourceBatchNo,omitempty"`
	LedgerBatchNo        string    `json:"ledgerBatchNo,omitempty"`
	IsOverdue            bool      `json:"isOverdue"`
	IsMissingMaterials   bool      `json:"isMissingMaterials"`
	ExceptionTags        string    `json:"exceptionTags,omitempty"`

	Attachments         []Attachment       `json:"attachments,omitempty"`
	ProcessingRecords   []ProcessingRecord `json:"processingRecords,omitempty"`
	AuditNotes          []AuditNote        `json:"auditNotes,omitempty"`
	ExceptionReasons    []ExceptionReason  `json:"exceptionReasons,omitempty"`
}

type Attachment struct {
	ID           string    `json:"id"`
	TransferID   string    `json:"transferId"`
	FileName     string    `json:"fileName"`
	FileType     string    `json:"fileType,omitempty"`
	FileSize     int64     `json:"fileSize,omitempty"`
	FilePath     string    `json:"filePath,omitempty"`
	UploadedBy   string    `json:"uploadedBy,omitempty"`
	UploadedAt   time.Time `json:"uploadedAt"`
	EvidenceType string    `json:"evidenceType,omitempty"`
}

type ProcessingRecord struct {
	ID          string    `json:"id"`
	TransferID  string    `json:"transferId"`
	Action      string    `json:"action"`
	FromStatus  string    `json:"fromStatus,omitempty"`
	ToStatus    string    `json:"toStatus,omitempty"`
	HandlerID   string    `json:"handlerId"`
	HandlerName string    `json:"handlerName"`
	HandlerRole string    `json:"handlerRole"`
	Result      string    `json:"result,omitempty"`
	Remark      string    `json:"remark,omitempty"`
	CreatedAt   time.Time `json:"createdAt"`
	Version     int       `json:"version,omitempty"`
}

type AuditNote struct {
	ID         string    `json:"id"`
	TransferID string    `json:"transferId"`
	NoteType   string    `json:"noteType,omitempty"`
	Content    string    `json:"content"`
	CreatedBy  string    `json:"createdBy,omitempty"`
	CreatedAt  time.Time `json:"createdAt"`
}

type ExceptionReason struct {
	ID             string    `json:"id"`
	TransferID     string    `json:"transferId"`
	ExceptionType  string    `json:"exceptionType"`
	Reason         string    `json:"reason"`
	DetectedBy     string    `json:"detectedBy,omitempty"`
	DetectedAt     time.Time `json:"detectedAt"`
	Resolved       bool      `json:"resolved"`
	ResolvedAt     time.Time `json:"resolvedAt,omitempty"`
}

type BatchImport struct {
	ID             string       `json:"id"`
	BatchNo        string       `json:"batchNo"`
	Source         string       `json:"source"`
	SourceFileName string       `json:"sourceFileName,omitempty"`
	TotalCount     int          `json:"totalCount"`
	SuccessCount   int          `json:"successCount"`
	FailCount      int          `json:"failCount"`
	ImportedBy     string       `json:"importedBy,omitempty"`
	ImportedAt     time.Time    `json:"importedAt"`
	LedgerDiff     string       `json:"ledgerDiff,omitempty"`
	Status         string       `json:"status"`
	Items          []BatchItem  `json:"items,omitempty"`
}

type BatchItem struct {
	ID            string `json:"id"`
	BatchID       string `json:"batchId"`
	TransferID    string `json:"transferId,omitempty"`
	RowIndex      int    `json:"rowIndex"`
	RowData       string `json:"rowData"`
	Status        string `json:"status"`
	ErrorReason   string `json:"errorReason,omitempty"`
	SuccessReason string `json:"successReason,omitempty"`
	RetryCount    int    `json:"retryCount"`
}

type ProcessRequest struct {
	TransferID          string `json:"transferId"`
	Result              string `json:"result"`
	Remark              string `json:"remark,omitempty"`
	CorrectionReason    string `json:"correctionReason,omitempty"`
	PreviousHandlerResult string `json:"previousHandlerResult,omitempty"`
	BudgetCheckResult   string `json:"budgetCheckResult,omitempty"`
	SalaryAdjustmentRemark string `json:"salaryAdjustmentRemark,omitempty"`
	ConfirmationRemark  string `json:"confirmationRemark,omitempty"`
	Version             int    `json:"version"`
}

type ReturnRequest struct {
	TransferID       string `json:"transferId"`
	ReturnReason     string `json:"returnReason"`
	CorrectionReason string `json:"correctionReason"`
	Version          int    `json:"version"`
}

type BatchImportRequest struct {
	BatchNo        string                 `json:"batchNo"`
	Source         string                 `json:"source"`
	SourceFileName string                 `json:"sourceFileName,omitempty"`
	LedgerBatchNo  string                 `json:"ledgerBatchNo,omitempty"`
	Remark         string                 `json:"remark,omitempty"`
	Items          []map[string]interface{} `json:"items"`
}

type BatchProcessRequest struct {
	BatchID                string   `json:"batchId"`
	TransferIDs            []string `json:"transferIds"`
	Action                 string   `json:"action"`
	Result                 string   `json:"result,omitempty"`
	Remark                 string   `json:"remark,omitempty"`
	BudgetCheckResult      string   `json:"budgetCheckResult,omitempty"`
	SalaryAdjustmentRemark string   `json:"salaryAdjustmentRemark,omitempty"`
	ConfirmationRemark     string   `json:"confirmationRemark,omitempty"`
}

type BatchRetryRequest struct {
	BatchID  string   `json:"batchId"`
	ItemIDs  []string `json:"itemIds,omitempty"`
}

type LedgerCheckRequest struct {
	LedgerBatchNo string   `json:"ledgerBatchNo"`
	Source        string   `json:"source"`
	EmployeeIDs   []string `json:"employeeIds"`
}

type Statistics struct {
	PendingCount    int64 `json:"pendingCount"`
	ApprovedCount   int64 `json:"approvedCount"`
	SyncedCount     int64 `json:"syncedCount"`
	ReturnedCount   int64 `json:"returnedCount"`
	OverdueCount    int64 `json:"overdueCount"`
	MissingCount    int64 `json:"missingCount"`
	TodayProcessed  int64 `json:"todayProcessed"`
	TotalTransfers  int64 `json:"totalTransfers"`
}

type ApiResponse struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

type ListResponse struct {
	Items      interface{} `json:"items"`
	Total      int64       `json:"total"`
	Page       int         `json:"page"`
	PageSize   int         `json:"pageSize"`
}
