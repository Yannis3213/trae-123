package models

type Role string

const (
	RoleWindowStaff      Role = "window_staff"
	RoleMeterSupervisor  Role = "meter_supervisor"
	RoleBusinessManager  Role = "business_manager"
)

type Status string

const (
	StatusPendingReview  Status = "pending_review"
	StatusReviewPassed   Status = "review_passed"
	StatusSynced         Status = "synced"
	StatusReturned       Status = "returned"
	StatusRejected       Status = "rejected"
)

type Module string

const (
	ModuleReport   Module = "report"
	ModuleDispatch Module = "dispatch"
	ModuleVisit    Module = "visit"
)

type ExceptionType string

const (
	ExceptionMissingMaterial  ExceptionType = "missing_material"
	ExceptionTimeout          ExceptionType = "timeout"
	ExceptionOverdue          ExceptionType = "overdue"
	ExceptionStatusConflict   ExceptionType = "status_conflict"
	ExceptionVersionConflict  ExceptionType = "version_conflict"
	ExceptionDuplicate        ExceptionType = "duplicate"
	ExceptionPermission       ExceptionType = "permission"
	ExceptionMissingEvidence  ExceptionType = "missing_evidence"
	ExceptionImportConflict   ExceptionType = "import_conflict"
	ExceptionOnlineOffline    ExceptionType = "online_offline_conflict"
)

type User struct {
	ID            string `json:"id"`
	Username      string `json:"username"`
	Name          string `json:"name"`
	Role          Role   `json:"role"`
	RoleName      string `json:"roleName"`
	PasswordHash  string `json:"-"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type WorkOrderQuery struct {
	Status         string `json:"status"`
	CurrentHandler string `json:"currentHandler"`
	Role           string `json:"role"`
	IsOverdue      *bool  `json:"isOverdue"`
	IsTimeout      *bool  `json:"isTimeout"`
	Keyword        string `json:"keyword"`
	Page           int    `json:"page"`
	PageSize       int    `json:"pageSize"`
}

type WorkOrderStat struct {
	PendingReview  int64 `json:"pendingReview"`
	ReviewPassed   int64 `json:"reviewPassed"`
	Synced         int64 `json:"synced"`
	Returned       int64 `json:"returned"`
	Overdue        int64 `json:"overdue"`
	Timeout        int64 `json:"timeout"`
	Total          int64 `json:"total"`
}

type EvidenceItem struct {
	Name string `json:"name"`
	URL  string `json:"url"`
	Type string `json:"type"`
}

type WorkOrder struct {
	ID               string          `json:"id"`
	OrderNo          string          `json:"orderNo"`
	Status           Status          `json:"status"`
	StatusName       string          `json:"statusName"`
	Version          int             `json:"version"`
	IsOverdue        int             `json:"isOverdue"`
	IsTimeout        int             `json:"isTimeout"`
	DueDate          string          `json:"dueDate"`
	CustomerName     string          `json:"customerName"`
	CustomerPhone    string          `json:"customerPhone"`
	CustomerAddress  string          `json:"customerAddress"`
	ReportSource     string          `json:"reportSource"`
	ReportTime       string          `json:"reportTime"`
	ReportContent    string          `json:"reportContent"`
	ReportEvidence   []EvidenceItem  `json:"reportEvidence"`
	LeakType         string          `json:"leakType"`
	LeakLocation     string          `json:"leakLocation"`
	ReportBy         string          `json:"reportBy"`
	ReportByName     string          `json:"reportByName"`
	ReportVerified   int             `json:"reportVerified"`
	DispatchTime     string          `json:"dispatchTime"`
	DispatchPerson   string          `json:"dispatchPerson"`
	DispatchPersonName string        `json:"dispatchPersonName"`
	RepairTeam       string          `json:"repairTeam"`
	RepairContent    string          `json:"repairContent"`
	MaterialUsed     string          `json:"materialUsed"`
	RepairEvidence   []EvidenceItem  `json:"repairEvidence"`
	CostAmount       float64         `json:"costAmount"`
	DispatchVerified int             `json:"dispatchVerified"`
	VisitTime        string          `json:"visitTime"`
	VisitPerson      string          `json:"visitPerson"`
	VisitPersonName  string          `json:"visitPersonName"`
	VisitResult      string          `json:"visitResult"`
	CustomerSatisfaction int         `json:"customerSatisfaction"`
	VisitEvidence    []EvidenceItem  `json:"visitEvidence"`
	VisitVerified    int             `json:"visitVerified"`
	CurrentHandler   string          `json:"currentHandler"`
	CurrentHandlerName string        `json:"currentHandlerName"`
	BatchID          string          `json:"batchId"`
	BatchNo          string          `json:"batchNo"`
	LedgerID         string          `json:"ledgerId"`
	LedgerNo         string          `json:"ledgerNo"`
	Source           string          `json:"source"`
	ImportDiff       string          `json:"importDiff"`
	CreatedAt        string          `json:"createdAt"`
	UpdatedAt        string          `json:"updatedAt"`
	CanEdit          bool            `json:"canEdit"`
	CanApprove       bool            `json:"canApprove"`
	CanReturn        bool            `json:"canReturn"`
	HasAllMaterials  bool            `json:"hasAllMaterials"`
	MissingMaterials []string        `json:"missingMaterials"`
	Exceptions       []ExceptionReason `json:"exceptions"`
	Records          []ProcessingRecord `json:"records"`
	AuditNotes       []AuditNote     `json:"auditNotes"`
	Attachments      []Attachment    `json:"attachments"`
}

type WorkOrderCreate struct {
	CustomerName    string         `json:"customerName"`
	CustomerPhone   string         `json:"customerPhone"`
	CustomerAddress string         `json:"customerAddress"`
	ReportSource    string         `json:"reportSource"`
	ReportContent   string         `json:"reportContent"`
	LeakType        string         `json:"leakType"`
	LeakLocation    string         `json:"leakLocation"`
	ReportEvidence  []EvidenceItem `json:"reportEvidence"`
	DueDate         string         `json:"dueDate"`
}

type ReportUpdate struct {
	ReportSource    string         `json:"reportSource"`
	ReportContent   string         `json:"reportContent"`
	LeakType        string         `json:"leakType"`
	LeakLocation    string         `json:"leakLocation"`
	ReportEvidence  []EvidenceItem `json:"reportEvidence"`
}

type DispatchUpdate struct {
	RepairTeam     string         `json:"repairTeam"`
	RepairContent  string         `json:"repairContent"`
	MaterialUsed   string         `json:"materialUsed"`
	RepairEvidence []EvidenceItem `json:"repairEvidence"`
	CostAmount     float64        `json:"costAmount"`
}

type VisitUpdate struct {
	VisitResult         string         `json:"visitResult"`
	CustomerSatisfaction int            `json:"customerSatisfaction"`
	VisitEvidence       []EvidenceItem `json:"visitEvidence"`
}

type StatusUpdateRequest struct {
	WorkOrderID    string   `json:"workOrderId"`
	TargetStatus   Status   `json:"targetStatus"`
	Version        int      `json:"version"`
	Reason         string   `json:"reason"`
	AuditNote      string   `json:"auditNote"`
	RequiredEvidence []string `json:"requiredEvidence"`
}

type BatchStatusRequest struct {
	WorkOrderIDs    []string `json:"workOrderIds"`
	TargetStatus    Status   `json:"targetStatus"`
	Reason          string   `json:"reason"`
}

type BatchResultItem struct {
	ID         string `json:"id"`
	OrderNo    string `json:"orderNo"`
	Success    bool   `json:"success"`
	Message    string `json:"message"`
	ExceptionCode string `json:"exceptionCode,omitempty"`
}

type BatchResult struct {
	Total      int              `json:"total"`
	Success    int              `json:"success"`
	Fail       int              `json:"fail"`
	Items      []BatchResultItem `json:"items"`
	BatchID    string           `json:"batchId"`
}

type ImportRequest struct {
	Source  string                   `json:"source"`
	Remarks string                   `json:"remarks"`
	Items   []WorkOrderImportItem    `json:"items"`
}

type BatchDetail struct {
	ID             string              `json:"id"`
	BatchNo        string              `json:"batchNo"`
	Source         string              `json:"source"`
	TotalCount     int                 `json:"totalCount"`
	SuccessCount   int                 `json:"successCount"`
	FailCount      int                 `json:"failCount"`
	ImportedAt     string              `json:"importedAt"`
	Remarks        string              `json:"remarks"`
	ImportedBy     string              `json:"importedBy"`
	ImportedByName string              `json:"importedByName"`
	Ledgers        []LedgerDetail      `json:"ledgers"`
	Exceptions     []ExceptionReason   `json:"exceptions"`
	AuditNotes     []AuditNote         `json:"auditNotes"`
	FailedItems    []ImportFailedItem  `json:"failedItems"`
}

type ImportFailedItem struct {
	ID           string `json:"id"`
	BatchID      string `json:"batchId"`
	LedgerNo     string `json:"ledgerNo"`
	OrderNo      string `json:"orderNo"`
	SourceSystem string `json:"sourceSystem"`
	OriginalData string `json:"originalData"`
	ErrorCode    string `json:"errorCode"`
	Reason       string `json:"reason"`
	RetryStatus  string `json:"retryStatus"`
	RetryStatusName string `json:"retryStatusName"`
	RetryCount   int    `json:"retryCount"`
	LastRetryAt  string `json:"lastRetryAt"`
	CreatedAt    string `json:"createdAt"`
}

type RetryRequest struct {
	BatchID   string   `json:"batchId"`
	ItemIDs   []string `json:"itemIds"`
	ErrorCodes []string `json:"errorCodes"`
	Force     bool     `json:"force"`
}

type RetryResult struct {
	Total   int               `json:"total"`
	Success int               `json:"success"`
	Fail    int               `json:"fail"`
	Items   []BatchResultItem `json:"items"`
}

type LedgerDetail struct {
	ID           string `json:"id"`
	LedgerNo     string `json:"ledgerNo"`
	OrderNo      string `json:"orderNo"`
	SourceSystem string `json:"sourceSystem"`
	ImportDiff   string `json:"importDiff"`
	WorkOrderID  string `json:"workOrderId"`
	Status       string `json:"status"`
	StatusName   string `json:"statusName"`
	CreatedAt    string `json:"createdAt"`
	Success      bool   `json:"success"`
}

type WorkOrderImportItem struct {
	LedgerNo       string `json:"ledgerNo"`
	OrderNo        string `json:"orderNo"`
	CustomerName   string `json:"customerName"`
	CustomerPhone  string `json:"customerPhone"`
	CustomerAddress string `json:"customerAddress"`
	ReportSource   string `json:"reportSource"`
	ReportContent  string `json:"reportContent"`
	LeakType       string `json:"leakType"`
	LeakLocation   string `json:"leakLocation"`
	DueDate        string `json:"dueDate"`
	SourceSystem   string `json:"sourceSystem"`
	OriginalData   string `json:"originalData"`
}

type ProcessingRecord struct {
	ID            string       `json:"id"`
	WorkOrderID   string       `json:"workOrderId"`
	Action        string       `json:"action"`
	Module        string       `json:"module"`
	FromStatus    string       `json:"fromStatus"`
	ToStatus      string       `json:"toStatus"`
	Operator      string       `json:"operator"`
	OperatorName  string       `json:"operatorName"`
	OperatorRole  string       `json:"operatorRole"`
	OperatorRoleName string    `json:"operatorRoleName"`
	Remarks       string       `json:"remarks"`
	CreatedAt     string       `json:"createdAt"`
}

type AuditNote struct {
	ID            string `json:"id"`
	WorkOrderID   string `json:"workOrderId"`
	BatchID       string `json:"batchId"`
	Note          string `json:"note"`
	Operator      string `json:"operator"`
	OperatorName  string `json:"operatorName"`
	OperatorRole  string `json:"operatorRole"`
	OperatorRoleName string `json:"operatorRoleName"`
	CreatedAt     string `json:"createdAt"`
}

type ExceptionReason struct {
	ID            string        `json:"id"`
	WorkOrderID   string        `json:"workOrderId"`
	BatchID       string        `json:"batchId"`
	ExceptionType ExceptionType `json:"exceptionType"`
	ExceptionCode string        `json:"exceptionCode"`
	Reason        string        `json:"reason"`
	Module        string        `json:"module"`
	Handler       string        `json:"handler"`
	HandlerName   string        `json:"handlerName"`
	HandlerRole   string        `json:"handlerRole"`
	IsResolved    int           `json:"isResolved"`
	ResolvedAt    string        `json:"resolvedAt"`
	CreatedAt     string        `json:"createdAt"`
}

type Attachment struct {
	ID           string `json:"id"`
	WorkOrderID  string `json:"workOrderId"`
	Module       string `json:"module"`
	FileName     string `json:"fileName"`
	FilePath     string `json:"filePath"`
	FileType     string `json:"fileType"`
	FileSize     int    `json:"fileSize"`
	UploadedBy   string `json:"uploadedBy"`
	UploadedByName string `json:"uploadedByName"`
	UploadedAt   string `json:"createdAt"`
}

func (r Role) Name() string {
	switch r {
	case RoleWindowStaff:
		return "窗口人员"
	case RoleMeterSupervisor:
		return "抄表主管"
	case RoleBusinessManager:
		return "营业经理"
	default:
		return string(r)
	}
}

func (s Status) Name() string {
	switch s {
	case StatusPendingReview:
		return "待审核"
	case StatusReviewPassed:
		return "审核通过"
	case StatusSynced:
		return "已同步"
	case StatusReturned:
		return "退回补正"
	case StatusRejected:
		return "已驳回"
	default:
		return string(s)
	}
}

func (m Module) Name() string {
	switch m {
	case ModuleReport:
		return "报漏报修"
	case ModuleDispatch:
		return "抢修派单"
	case ModuleVisit:
		return "用户回访"
	default:
		return string(m)
	}
}
