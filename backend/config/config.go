package config

const (
	ServerPort     = ":8009"
	FrontendOrigin = "http://localhost:3009"
	JWTSecret      = "first-inspection-secret-key-2024"
	DBPath         = "./first_inspection.db"
)

type Role string

const (
	RoleMaterialStaff   Role = "material_staff"
	RoleQualityEngineer Role = "quality_engineer"
	RoleProductionMgr   Role = "production_manager"
)

type InspectionStatus string

const (
	StatusPendingVerify   InspectionStatus = "pending_verify"
	StatusVerifyFailed    InspectionStatus = "verify_failed"
	StatusVerifyCompleted InspectionStatus = "verify_completed"
	StatusArchived        InspectionStatus = "archived"
)

type WarningLevel string

const (
	WarningNormal   WarningLevel = "normal"
	WarningApproach WarningLevel = "approaching"
	WarningOverdue  WarningLevel = "overdue"
)
