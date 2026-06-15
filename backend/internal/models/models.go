package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type UserRole string

const (
	RoleSampler             UserRole = "sampler"
	RoleInspectionSupervisor UserRole = "inspection_supervisor"
	RoleProjectManager      UserRole = "project_manager"
	RoleAdmin               UserRole = "admin"
)

type OrderStatus string

const (
	StatusPendingAssignment OrderStatus = "pending_assignment"
	StatusInProgress        OrderStatus = "in_progress"
	StatusUnderReview       OrderStatus = "under_review"
	StatusClosed            OrderStatus = "closed"
	StatusReturned          OrderStatus = "returned"
)

type MaintenancePhase string

const (
	PhaseInstrumentMaintenance MaintenancePhase = "instrument_maintenance"
	PhaseCalibrationVerify     MaintenancePhase = "calibration_verify"
	PhaseDecommissionRelease   MaintenancePhase = "decommission_release"
)

type OrderPriority string

const (
	PriorityLow    OrderPriority = "low"
	PriorityMedium OrderPriority = "medium"
	PriorityHigh   OrderPriority = "high"
	PriorityUrgent OrderPriority = "urgent"
)

type OrderSource string

const (
	SourceManual      OrderSource = "manual"
	SourceImport      OrderSource = "import"
	SourceOfflineLedger OrderSource = "offline_ledger"
)

type User struct {
	ID        string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	Username  string    `gorm:"type:varchar(100);unique;not null" json:"username"`
	Name      string    `gorm:"type:varchar(100);not null" json:"name"`
	Role      UserRole  `gorm:"type:varchar(50);not null" json:"role"`
	Email     string    `gorm:"type:varchar(100)" json:"email"`
	Phone     string    `gorm:"type:varchar(20)" json:"phone"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (u *User) BeforeCreate(tx *gorm.DB) error {
	if u.ID == "" {
		u.ID = uuid.New().String()
	}
	return nil
}

type Instrument struct {
	ID             string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	InstrumentNo   string    `gorm:"type:varchar(50);unique;not null" json:"instrument_no"`
	Name           string    `gorm:"type:varchar(100);not null" json:"name"`
	Model          string    `gorm:"type:varchar(100)" json:"model"`
	Manufacturer   string    `gorm:"type:varchar(100)" json:"manufacturer"`
	Department     string    `gorm:"type:varchar(100)" json:"department"`
	Status         string    `gorm:"type:varchar(50);default:active" json:"status"`
	CalibrationDue *time.Time `json:"calibration_due"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

func (i *Instrument) BeforeCreate(tx *gorm.DB) error {
	if i.ID == "" {
		i.ID = uuid.New().String()
	}
	return nil
}

type MaintenanceOrder struct {
	ID              string           `gorm:"primaryKey;type:varchar(36)" json:"id"`
	OrderNo         string           `gorm:"type:varchar(50);unique;not null" json:"order_no"`
	InstrumentID    string           `gorm:"type:varchar(36);not null" json:"instrument_id"`
	Instrument      Instrument       `gorm:"foreignKey:InstrumentID" json:"instrument"`
	Title           string           `gorm:"type:varchar(200);not null" json:"title"`
	Description     string           `gorm:"type:text" json:"description"`
	Status          OrderStatus      `gorm:"type:varchar(50);not null;default:pending_assignment" json:"status"`
	CurrentPhase    MaintenancePhase `gorm:"type:varchar(50);not null;default:instrument_maintenance" json:"current_phase"`
	Priority        string           `gorm:"type:varchar(20);default:normal" json:"priority"`
	AssigneeID      *string          `gorm:"type:varchar(36)" json:"assignee_id"`
	Assignee        *User            `gorm:"foreignKey:AssigneeID" json:"assignee"`
	SamplerID       *string          `gorm:"type:varchar(36)" json:"sampler_id"`
	Sampler         *User            `gorm:"foreignKey:SamplerID" json:"sampler"`
	SupervisorID    *string          `gorm:"type:varchar(36)" json:"supervisor_id"`
	Supervisor      *User            `gorm:"foreignKey:SupervisorID" json:"supervisor"`
	ManagerID       *string          `gorm:"type:varchar(36)" json:"manager_id"`
	Manager         *User            `gorm:"foreignKey:ManagerID" json:"manager"`
	DueDate         *time.Time       `json:"due_date"`
	CompletedAt     *time.Time       `json:"completed_at"`
	BatchImportID   *string          `gorm:"type:varchar(36)" json:"batch_import_id"`
	BatchImport     *BatchImport     `gorm:"foreignKey:BatchImportID" json:"batch_import"`
	Source          string           `gorm:"type:varchar(50);default:manual" json:"source"`
	SourceRefNo     string           `gorm:"type:varchar(100)" json:"source_ref_no"`
	Version         int              `gorm:"default:1" json:"version"`
	IsDeleted       bool             `gorm:"default:false" json:"is_deleted"`
	ReturnReason    string           `gorm:"type:text" json:"return_reason"`
	ReturnedFrom    MaintenancePhase `gorm:"type:varchar(50)" json:"returned_from"`
	CreatedAt       time.Time        `json:"created_at"`
	UpdatedAt       time.Time        `json:"updated_at"`
}

func (mo *MaintenanceOrder) BeforeCreate(tx *gorm.DB) error {
	if mo.ID == "" {
		mo.ID = uuid.New().String()
	}
	if mo.Version == 0 {
		mo.Version = 1
	}
	return nil
}

type Attachment struct {
	ID         string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	OrderID    string    `gorm:"type:varchar(36);not null" json:"order_id"`
	FileName   string    `gorm:"type:varchar(255);not null" json:"file_name"`
	FileType   string    `gorm:"type:varchar(50)" json:"file_type"`
	FileSize   int64     `json:"file_size"`
	FileURL    string    `gorm:"type:varchar(500)" json:"file_url"`
	Phase      MaintenancePhase `gorm:"type:varchar(50)" json:"phase"`
	UploadedBy string    `gorm:"type:varchar(36)" json:"uploaded_by"`
	Uploader   *User     `gorm:"foreignKey:UploadedBy" json:"uploader"`
	CreatedAt  time.Time `json:"created_at"`
}

func (a *Attachment) BeforeCreate(tx *gorm.DB) error {
	if a.ID == "" {
		a.ID = uuid.New().String()
	}
	return nil
}

type ProcessingRecord struct {
	ID            string           `gorm:"primaryKey;type:varchar(36)" json:"id"`
	OrderID       string           `gorm:"type:varchar(36);not null" json:"order_id"`
	Phase         MaintenancePhase `gorm:"type:varchar(50);not null" json:"phase"`
	Action        string           `gorm:"type:varchar(50);not null" json:"action"`
	OperatorID    string           `gorm:"type:varchar(36);not null" json:"operator_id"`
	Operator      *User            `gorm:"foreignKey:OperatorID" json:"operator"`
	FromStatus    OrderStatus      `gorm:"type:varchar(50)" json:"from_status"`
	ToStatus      OrderStatus      `gorm:"type:varchar(50)" json:"to_status"`
	Remark        string           `gorm:"type:text" json:"remark"`
	CreatedAt     time.Time        `json:"created_at"`
}

func (pr *ProcessingRecord) BeforeCreate(tx *gorm.DB) error {
	if pr.ID == "" {
		pr.ID = uuid.New().String()
	}
	return nil
}

type AuditLog struct {
	ID            string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	OrderID       string    `gorm:"type:varchar(36)" json:"order_id"`
	UserID        string    `gorm:"type:varchar(36)" json:"user_id"`
	User          *User     `gorm:"foreignKey:UserID" json:"user"`
	Action        string    `gorm:"type:varchar(100);not null" json:"action"`
	IPAddress     string    `gorm:"type:varchar(50)" json:"ip_address"`
	Details       string    `gorm:"type:text" json:"details"`
	IsException   bool      `gorm:"default:false" json:"is_exception"`
	ExceptionType string    `gorm:"type:varchar(100)" json:"exception_type"`
	CreatedAt     time.Time  `json:"created_at"`
}

func (al *AuditLog) BeforeCreate(tx *gorm.DB) error {
	if al.ID == "" {
		al.ID = uuid.New().String()
	}
	return nil
}

type BatchImport struct {
	ID              string    `gorm:"primaryKey;type:varchar(36)" json:"id"`
	BatchNo         string    `gorm:"type:varchar(50);unique;not null" json:"batch_no"`
	FileName        string    `gorm:"type:varchar(255)" json:"file_name"`
	Source          string    `gorm:"type:varchar(50)" json:"source"`
	TotalCount      int       `gorm:"default:0" json:"total_count"`
	SuccessCount    int       `gorm:"default:0" json:"success_count"`
	FailedCount     int       `gorm:"default:0" json:"failed_count"`
	NewCount        int       `gorm:"default:0" json:"new_count"`
	OverwriteCount  int       `gorm:"default:0" json:"overwrite_count"`
	DuplicateCount  int       `gorm:"default:0" json:"duplicate_count"`
	ConflictCount   int       `gorm:"default:0" json:"conflict_count"`
	OverdueCount    int       `gorm:"default:0" json:"overdue_count"`
	ImportedBy      string    `gorm:"type:varchar(36)" json:"imported_by"`
	Importer        *User     `gorm:"foreignKey:ImportedBy" json:"importer"`
	Status          string    `gorm:"type:varchar(50);default:processing" json:"status"`
	Remark          string    `gorm:"type:text" json:"remark"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

func (bi *BatchImport) BeforeCreate(tx *gorm.DB) error {
	if bi.ID == "" {
		bi.ID = uuid.New().String()
	}
	return nil
}

type ImportItem struct {
	ID             string     `gorm:"primaryKey;type:varchar(36)" json:"id"`
	BatchImportID  string     `gorm:"type:varchar(36);not null" json:"batch_import_id"`
	RowIndex       int        `json:"row_index"`
	OrderNo        string     `gorm:"type:varchar(50)" json:"order_no"`
	InstrumentNo   string     `gorm:"type:varchar(50)" json:"instrument_no"`
	InstrumentID   *string    `gorm:"type:varchar(36)" json:"instrument_id"`
	Title          string     `gorm:"type:varchar(200)" json:"title"`
	Priority       string     `gorm:"type:varchar(20)" json:"priority"`
	DueDate        *time.Time `json:"due_date"`
	SourceRefNo    string     `gorm:"type:varchar(100)" json:"source_ref_no"`
	Status         string     `gorm:"type:varchar(50)" json:"status"`
	IsSuccess      bool       `gorm:"default:false" json:"is_success"`
	ErrorMessage   string     `gorm:"type:text" json:"error_message"`
	OrderID        *string    `gorm:"type:varchar(36)" json:"order_id"`
	IsNew          bool       `gorm:"default:false" json:"is_new"`
	IsOverwrite    bool       `gorm:"default:false" json:"is_overwrite"`
	IsDuplicate    bool       `gorm:"default:false" json:"is_duplicate"`
	IsConflict     bool       `gorm:"default:false" json:"is_conflict"`
	IsOverdue      bool       `gorm:"default:false" json:"is_overdue"`
	ConflictReason string     `gorm:"type:text" json:"conflict_reason"`
	DiffSummary    string     `gorm:"type:text" json:"diff_summary"`
	CreatedAt      time.Time  `json:"created_at"`
}

func (ii *ImportItem) BeforeCreate(tx *gorm.DB) error {
	if ii.ID == "" {
		ii.ID = uuid.New().String()
	}
	return nil
}
