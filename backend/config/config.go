package config

const (
	BackendPort      = ":8102"
	FrontendOrigin   = "http://localhost:3102"
	JWTSecret        = "insurance-task-jwt-secret-2024-very-secure-key-for-prod-change"
	TokenExpireHours = 72
)

const (
	RoleManager     = "manager"
	RoleUnderwriter = "underwriter"
	RoleAuditor     = "auditor"
)

const (
	StatusDraft         = "draft"
	StatusPendingVerify = "pending_verify"
	StatusVerifying     = "verifying"
	StatusToCorrect     = "to_correct"
	StatusPendingArchive = "pending_archive"
	StatusArchived      = "archived"
	StatusRejected      = "rejected"
)

const (
	PriorityHigh   = "high"
	PriorityMedium = "medium"
	PriorityLow    = "low"
)

const (
	EvidSubmit   = "submit"
	EvidVerify   = "verify"
	EvidCorrect  = "correct"
	EvidArchive  = "archive"
	EvidResubmit = "resubmit"
	EvidCreate   = "create"
)

const (
	ExcMissingEvidence = "missing_evidence"
	ExcOverdue         = "overdue"
	ExcConflict        = "conflict"
	ExcPermission      = "permission"
	ExcDuplicate       = "duplicate"
	ExcReject          = "reject"
)
