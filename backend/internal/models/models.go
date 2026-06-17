package models

import (
	"time"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Password string `json:"-"`
	Role     string `json:"role"`
	Name     string `json:"name"`
}

type EnterpriseApplication struct {
	ID                  string    `json:"id"`
	ApplicationNo       string    `json:"applicationNo"`
	EnterpriseName      string    `json:"enterpriseName"`
	UnifiedCreditCode   string    `json:"unifiedCreditCode"`
	LegalPerson         string    `json:"legalPerson"`
	ContactPerson       string    `json:"contactPerson"`
	ContactPhone        string    `json:"contactPhone"`
	IndustryCategory    string    `json:"industryCategory"`
	RegisteredCapital   string    `json:"registeredCapital"`
	IntendedParkArea    string    `json:"intendedParkArea"`
	LeaseArea           float64   `json:"leaseArea"`
	BusinessScope       string    `json:"businessScope"`
	Status              string    `json:"status"`
	SubStatus           string    `json:"subStatus"`
	CurrentNode         string    `json:"currentNode"`
	WarningStatus       string    `json:"warningStatus"`
	AssignedTo          string    `json:"assignedTo"`
	AssignedToName      string    `json:"assignedToName"`
	SubmittedBy         string    `json:"submittedBy"`
	SubmittedByName     string    `json:"submittedByName"`
	SubmittedAt         time.Time `json:"submittedAt"`
	ExpectedFinishDate  time.Time `json:"expectedFinishDate"`
	ActualFinishDate    *time.Time `json:"actualFinishDate"`
	NodeDeadline        time.Time `json:"nodeDeadline"`
	IsOverdue           bool      `json:"isOverdue"`
	OverdueDays         int       `json:"overdueDays"`
	RejectReason        string    `json:"rejectReason"`
	QualificationReview *QualificationReview `json:"qualificationReview,omitempty"`
	Registration        *EnterpriseRegistration `json:"registration,omitempty"`
	AuditTrails        []AuditTrail `json:"auditTrails,omitempty"`
	Attachments         []Attachment `json:"attachments,omitempty"`
	CreatedAt           time.Time `json:"createdAt"`
	UpdatedAt           time.Time `json:"updatedAt"`
}

type QualificationReview struct {
	ID                 string    `json:"id"`
	ApplicationID      string    `json:"applicationId"`
	BusinessLicense    string    `json:"businessLicense"`
	IdCard             string    `json:"idCard"`
	ProofOfCapital     string    `json:"proofOfCapital"`
	LeaseContract      string    `json:"leaseContract"`
	OtherMaterials     string    `json:"otherMaterials"`
	ReviewOpinion      string    `json:"reviewOpinion"`
	ReviewResult       string    `json:"reviewResult"`
	RejectReason       string    `json:"rejectReason"`
	ReviewedBy         string    `json:"reviewedBy"`
	ReviewedByName     string    `json:"reviewedByName"`
	ReviewedAt         *time.Time `json:"reviewedAt"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

type EnterpriseRegistration struct {
	ID                 string    `json:"id"`
	ApplicationID      string    `json:"applicationId"`
	RegistrationNo     string    `json:"registrationNo"`
	RegistrationDate   time.Time `json:"registrationDate"`
	ParkArea           string    `json:"parkArea"`
	Floor              string    `json:"floor"`
	RoomNumber         string    `json:"roomNumber"`
	ConfirmOpinion     string    `json:"confirmOpinion"`
	ConfirmedBy        string    `json:"confirmedBy"`
	ConfirmedByName    string    `json:"confirmedByName"`
	ConfirmedAt        *time.Time `json:"confirmedAt"`
	IsRegistered       bool      `json:"isRegistered"`
	Remarks            string    `json:"remarks"`
	CreatedAt          time.Time `json:"createdAt"`
	UpdatedAt          time.Time `json:"updatedAt"`
}

type AuditTrail struct {
	ID             string    `json:"id"`
	ApplicationID  string    `json:"applicationId"`
	Node           string    `json:"node"`
	Action         string    `json:"action"`
	FromStatus     string    `json:"fromStatus"`
	ToStatus       string    `json:"toStatus"`
	Operator       string    `json:"operator"`
	OperatorName   string    `json:"operatorName"`
	OperatorRole   string    `json:"operatorRole"`
	Remark         string    `json:"remark"`
	Evidence       string    `json:"evidence"`
	RejectReason   string    `json:"rejectReason"`
	CreatedAt      time.Time `json:"createdAt"`
}

type Attachment struct {
	ID             string    `json:"id"`
	ApplicationID  string    `json:"applicationId"`
	FileName       string    `json:"fileName"`
	FileType       string    `json:"fileType"`
	FileSize       int64     `json:"fileSize"`
	UploadedBy     string    `json:"uploadedBy"`
	UploadedByName string    `json:"uploadedByName"`
	UploadedAt     time.Time `json:"uploadedAt"`
}

type BatchOperationResult struct {
	ID            string `json:"id"`
	ApplicationID string `json:"applicationId"`
	ApplicationNo string `json:"applicationNo"`
	EnterpriseName string `json:"enterpriseName"`
	Success       bool   `json:"success"`
	Message       string `json:"message"`
}

type Statistics struct {
	TotalCount           int `json:"totalCount"`
	PendingCount         int `json:"pendingCount"`
	ReviewingCount       int `json:"reviewingCount"`
	RegisteringCount     int `json:"registeringCount"`
	CompletedCount       int `json:"completedCount"`
	RejectedCount        int `json:"rejectedCount"`
	NormalCount          int `json:"normalCount"`
	NearingDeadlineCount int `json:"nearingDeadlineCount"`
	OverdueCount         int `json:"overdueCount"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

type ApplicationQuery struct {
	Keyword        string `query:"keyword"`
	Status         string `query:"status"`
	WarningStatus  string `query:"warningStatus"`
	CurrentNode    string `query:"currentNode"`
	AssignedTo     string `query:"assignedTo"`
	StartDate      string `query:"startDate"`
	EndDate        string `query:"endDate"`
	Page           int    `query:"page"`
	PageSize       int    `query:"pageSize"`
}

type PaginatedResponse struct {
	Total    int64       `json:"total"`
	Page     int         `json:"page"`
	PageSize int         `json:"pageSize"`
	Data     interface{} `json:"data"`
}

const (
	NodeApply         = "apply"
	NodeReview        = "review"
	NodeRegister      = "register"
	NodeCompleted     = "completed"

	StatusPending     = "pending"
	StatusAssigned    = "assigned"
	StatusProcessing  = "processing"
	StatusReviewing   = "reviewing"
	StatusRejected    = "rejected"
	StatusRegistering = "registering"
	StatusCompleted   = "completed"

	SubStatusToAssign  = "to_assign"
	SubStatusAssigned  = "assigned"
	SubStatusTransferred = "transferred"
	SubStatusVisited   = "visited"
	SubStatusToReview  = "to_review"
	SubStatusReviewing = "reviewing"
	SubStatusRejected  = "rejected"
	SubStatusToConfirm = "to_confirm"
	SubStatusConfirmed = "confirmed"

	WarningNormal   = "normal"
	WarningNearing  = "nearing"
	WarningOverdue  = "overdue"

	RoleCommissioner = "commissioner"
	RoleSupervisor   = "supervisor"
	RoleDirector     = "director"
)
