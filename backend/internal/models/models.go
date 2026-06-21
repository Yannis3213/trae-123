package models

import (
	"time"
)

const (
	RoleClientExec  = "client_exec"
	RoleCreativeDir = "creative_director"
	RoleAccountDir  = "account_director"

	StatusPendingDispatch = "待派发"
	StatusProcessing      = "处理中"
	StatusClosed          = "已关闭"

	OutcomeNormal         = "顺利"
	OutcomeMissingProof   = "缺证据"
	OutcomeOverdue        = "逾期"
	OutcomeReturnedFix    = "退回补正"
	OutcomeStatusConflict = "状态冲突"

	RejectSourceNone           = ""
	RejectSourceCreativeReturn = "creative_return"
	RejectSourceDirectorReject = "director_reject"
)

type User struct {
	ID       string `json:"id"`
	Username string `json:"username"`
	Password string `json:"-"`
	Name     string `json:"name"`
	Role     string `json:"role"`
}

type MediaPlan struct {
	ID             string     `json:"id"`
	Title          string     `json:"title"`
	ClientName     string     `json:"client_name"`
	Description    string     `json:"description"`
	Status         string     `json:"status"`
	Outcome        string     `json:"outcome"`
	TotalBudget    float64    `json:"total_budget"`
	Deadline       time.Time  `json:"deadline"`
	CreatedBy      string     `json:"created_by"`
	Assignee       string     `json:"assignee"`
	Reviewer       string     `json:"reviewer"`
	IsOverdue      bool       `json:"is_overdue"`
	NeedCorrection bool       `json:"need_correction"`
	LastCorrection string     `json:"last_correction"`
	RejectSource   string     `json:"reject_source"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
	ClosedAt       *time.Time `json:"closed_at,omitempty"`
}

type MediaSchedule struct {
	ID          string    `json:"id"`
	MediaPlanID string    `json:"media_plan_id"`
	Platform    string    `json:"platform"`
	StartDate   time.Time `json:"start_date"`
	EndDate     time.Time `json:"end_date"`
	AdSlots     int       `json:"ad_slots"`
	Summary     string    `json:"summary"`
}

type BudgetCheck struct {
	ID            string  `json:"id"`
	MediaPlanID   string  `json:"media_plan_id"`
	PlannedBudget float64 `json:"planned_budget"`
	ActualBudget  float64 `json:"actual_budget"`
	Variance      float64 `json:"variance"`
	Summary       string  `json:"summary"`
}

type EffectReview struct {
	ID             string  `json:"id"`
	MediaPlanID    string  `json:"media_plan_id"`
	Impressions    int64   `json:"impressions"`
	ClickRate      float64 `json:"click_rate"`
	ConversionRate float64 `json:"conversion_rate"`
	Summary        string  `json:"summary"`
}

type Attachment struct {
	ID          string    `json:"id"`
	MediaPlanID string    `json:"media_plan_id"`
	FileName    string    `json:"file_name"`
	FileType    string    `json:"file_type"`
	FileSize    int64     `json:"file_size"`
	UploadedBy  string    `json:"uploaded_by"`
	UploadedAt  time.Time `json:"uploaded_at"`
}

type ProcessingTrack struct {
	ID           string    `json:"id"`
	MediaPlanID  string    `json:"media_plan_id"`
	OperatorID   string    `json:"operator_id"`
	OperatorName string    `json:"operator_name"`
	Action       string    `json:"action"`
	Remark       string    `json:"remark"`
	FromStatus   string    `json:"from_status"`
	ToStatus     string    `json:"to_status"`
	CreatedAt    time.Time `json:"created_at"`
}

type CorrectionRecord struct {
	ID           string    `json:"id"`
	MediaPlanID  string    `json:"media_plan_id"`
	OperatorID   string    `json:"operator_id"`
	OperatorName string    `json:"operator_name"`
	Reason       string    `json:"reason"`
	Content      string    `json:"content"`
	RejectSource string    `json:"reject_source"`
	IsFinal      bool      `json:"is_final"`
	CreatedAt    time.Time `json:"created_at"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type LoginResponse struct {
	Token string `json:"token"`
	User  *User  `json:"user"`
}

type CreateMediaPlanRequest struct {
	Title       string  `json:"title"`
	ClientName  string  `json:"client_name"`
	Description string  `json:"description"`
	TotalBudget float64 `json:"total_budget"`
	Deadline    string  `json:"deadline"`
}

type ProcessPlanRequest struct {
	Action  string `json:"action"`
	Remark  string `json:"remark"`
	Outcome string `json:"outcome"`
}

type CorrectionRequest struct {
	Reason  string `json:"reason"`
	Content string `json:"content"`
}

type BatchActionRequest struct {
	IDs    []string `json:"ids"`
	Action string   `json:"action"`
	Remark string   `json:"remark"`
}

type StatsSummary struct {
	TotalCount      int `json:"total_count"`
	PendingDispatch int `json:"pending_dispatch"`
	ProcessingCount int `json:"processing_count"`
	ClosedCount     int `json:"closed_count"`
	OverdueCount    int `json:"overdue_count"`
	NeedCorrection  int `json:"need_correction"`
}
