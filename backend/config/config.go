package config

const (
	Port        = "8006"
	SQLitePath  = "./data/adjustment.db"
	TokenSecret = "adjustment-system-secret-key-2024"
	TokenExpire = 86400
)

const (
	StatusDraft       = "draft"
	StatusSubmitted = "submitted"
	StatusReviewing = "reviewing"
	StatusReturned  = "returned"
	StatusResubmitted = "resubmitted"
	StatusRechecking = "rechecking"
	StatusArchived  = "archived"
)

const (
	RoleWarehouseKeeper    = "warehouse_keeper"
	RoleWarehouseSupervisor = "warehouse_supervisor"
	RoleOperationManager   = "operation_manager"
)

var ValidStatuses = []string{
	StatusDraft,
	StatusSubmitted,
	StatusReviewing,
	StatusReturned,
	StatusResubmitted,
	StatusRechecking,
	StatusArchived,
}

var ValidRoles = []string{
	RoleWarehouseKeeper,
	RoleWarehouseSupervisor,
	RoleOperationManager,
}

var StatusFlow = map[string][]string{
	StatusDraft:       {StatusSubmitted},
	StatusSubmitted:   {StatusReviewing, StatusReturned},
	StatusReviewing:   {StatusReturned, StatusRechecking},
	StatusReturned:    {StatusResubmitted},
	StatusResubmitted: {StatusReviewing},
	StatusRechecking: {StatusArchived, StatusReturned},
}
